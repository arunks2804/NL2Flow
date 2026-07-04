"""
LangGraph pipeline — Context → Knowledge → Planning

Each node writes UI state to SQLite so the frontend can poll.
LangGraph MemorySaver persists execution state so interrupt/resume works
across HTTP requests within the same process.
"""

import json
import uuid
from typing import TypedDict, Optional

from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import interrupt

from .database import (
    get_instance, update_instance,
    get_checkpoint, create_checkpoint, update_checkpoint,
    now_iso,
)
from .agents.context_agent  import run_context_agent
from .agents.knowledge_agent import run_knowledge_agent
from .agents.planning_agent  import run_planning_agent


# ── State ──────────────────────────────────────────────────────────────────────

class WorkflowState(TypedDict):
    instance_id:            str
    provider:               str
    model:                  str
    api_key:                str
    user_input:             str
    conversation:           list[dict]
    context:                Optional[dict]
    template_matches:       list[dict]
    recommended_template_id: str
    workflow_graph:         Optional[dict]
    retry_count:            int


# ── Helpers ────────────────────────────────────────────────────────────────────

def _save_checkpoint(instance_id: str, agent: str, status: str, result: dict, conversation: list, feedback: str = ""):
    existing = get_checkpoint(instance_id, agent)
    retry    = (existing["retry_count"] if existing else -1) + 1
    data = {
        "status":         status,
        "output":         json.dumps(result.get("output", {})),
        "conversation":   json.dumps(conversation),
        "human_feedback": feedback or None,
        "retry_count":    retry,
    }
    if existing:
        update_checkpoint(existing["id"], data)
    else:
        create_checkpoint({
            "id":           str(uuid.uuid4()),
            "instance_id":  instance_id,
            "agent":        agent,
            "input":        json.dumps({"user_input": ""}),
            "created_at":   now_iso(),
            **data,
        })


# ── Nodes ──────────────────────────────────────────────────────────────────────

async def context_node(state: WorkflowState) -> dict:
    iid      = state["instance_id"]
    conv     = list(state["conversation"])
    existing = get_checkpoint(iid, "context")
    retry    = (existing["retry_count"] if existing else -1) + 1

    result = await run_context_agent(
        state["provider"], state["model"], state["api_key"],
        state["user_input"], conv, retry,
    )

    if result["status"] == "needs_input":
        _save_checkpoint(iid, "context", "awaiting_human", result, conv)
        update_instance(iid, {"status": "awaiting_human"})

        # Suspend — resume with user's answer
        answer = interrupt({"type": "question", "question": result["question"], "agent": "context"})

        new_conv = conv + [
            {"role": "user",      "content": state["user_input"]},
            {"role": "assistant", "content": result["question"]},
        ]
        result = await run_context_agent(
            state["provider"], state["model"], state["api_key"],
            answer, new_conv, retry + 1,
        )
        conv = new_conv

    # Context extracted — wait for human approval
    _save_checkpoint(iid, "context", "pending", result, conv)
    update_instance(iid, {"status": "awaiting_human", "context": json.dumps(result["output"])})

    interrupt({"type": "approval", "agent": "context"})

    _save_checkpoint(iid, "context", "approved", result, conv)
    update_instance(iid, {"status": "knowledge", "context": json.dumps(result["output"])})

    return {
        "context":      result["output"],
        "conversation": conv + [{"role": "user", "content": state["user_input"]}],
    }


async def knowledge_node(state: WorkflowState) -> dict:
    iid      = state["instance_id"]
    existing = get_checkpoint(iid, "knowledge")
    retry    = (existing["retry_count"] if existing else -1) + 1

    result = await run_knowledge_agent(
        state["provider"], state["model"], state["api_key"],
        state["context"], retry,
    )

    if result["status"] == "needs_input":
        _save_checkpoint(iid, "knowledge", "awaiting_human", result, [])
        update_instance(iid, {"status": "awaiting_human"})

        answer = interrupt({"type": "question", "question": result["question"], "agent": "knowledge"})

        result = await run_knowledge_agent(
            state["provider"], state["model"], state["api_key"],
            {**state["context"], "_extra": answer}, retry + 1,
        )

    _save_checkpoint(iid, "knowledge", "pending", result, [])
    update_instance(iid, {"status": "awaiting_human"})

    # Wait for approval — optionally with chosen template id
    chosen = interrupt({"type": "approval", "agent": "knowledge"})

    output = result["output"]
    if isinstance(chosen, str) and chosen not in ("approved", ""):
        output = {**output, "recommended_id": chosen}

    _save_checkpoint(iid, "knowledge", "approved", {**result, "output": output}, [])
    update_instance(iid, {"status": "planning"})

    return {
        "template_matches":       output.get("matches", []),
        "recommended_template_id": output.get("recommended_id", ""),
    }


async def planning_node(state: WorkflowState) -> dict:
    iid = state["instance_id"]

    matches    = state["template_matches"]
    chosen_id  = state["recommended_template_id"]
    match      = next((m for m in matches if m["template_id"] == chosen_id), matches[0] if matches else None)
    tpl_graph  = match["graph"] if match else {"nodes": [], "edges": []}

    result = await run_planning_agent(
        state["provider"], state["model"], state["api_key"],
        state["context"], tpl_graph,
    )

    _save_checkpoint(iid, "planning", "pending", result, [])
    update_instance(iid, {"status": "awaiting_human", "graph": json.dumps(result["output"]["graph"])})

    # Wait for approval
    interrupt({"type": "approval", "agent": "planning"})

    _save_checkpoint(iid, "planning", "approved", result, [])
    update_instance(iid, {"status": "complete", "graph": json.dumps(result["output"]["graph"])})

    return {"workflow_graph": result["output"]["graph"]}


# ── Graph ──────────────────────────────────────────────────────────────────────

def build_pipeline():
    builder = StateGraph(WorkflowState)
    builder.add_node("context",   context_node)
    builder.add_node("knowledge", knowledge_node)
    builder.add_node("planning",  planning_node)
    builder.add_edge(START,       "context")
    builder.add_edge("context",   "knowledge")
    builder.add_edge("knowledge", "planning")
    builder.add_edge("planning",  END)
    return builder.compile(checkpointer=MemorySaver())


# Singleton — persists across FastAPI requests in the same process
pipeline = build_pipeline()
