import json
import uuid
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from langgraph.types import Command

from .database import (
    init_db, get_instance, update_instance,
    get_checkpoints, get_checkpoint, update_checkpoint, create_checkpoint,
    now_iso,
)
from .seeds    import run_seeds
from .pipeline import pipeline, WorkflowState

app = FastAPI(title="NL2Flow API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    init_db()
    run_seeds()


# ── Request models ─────────────────────────────────────────────────────────────

class ModelConfig(BaseModel):
    provider: str
    model:    str
    api_key:  str = ""

class StartRequest(BaseModel):
    message:      str
    model_config: ModelConfig  # type: ignore[override]

class RespondRequest(BaseModel):
    text:         str
    model_config: ModelConfig

class ApproveRequest(BaseModel):
    model_config:         ModelConfig
    chosen_template_id:   str = ""

class ModifyRequest(BaseModel):
    edits: dict

class NodeEditRequest(BaseModel):
    label:       str | None = None
    owner_role:  str | None = None
    description: str | None = None
    duration:    str | None = None


# ── Helper ─────────────────────────────────────────────────────────────────────

def _thread(instance_id: str) -> dict:
    return {"configurable": {"thread_id": instance_id}}


# ── Workflow routes ────────────────────────────────────────────────────────────

@app.post("/api/workflow/start")
async def start_workflow(body: StartRequest):
    instance_id = str(uuid.uuid4())
    from .database import create_instance
    create_instance(instance_id, body.message)

    mc = body.model_config
    initial: WorkflowState = {
        "instance_id":             instance_id,
        "provider":                mc.provider,
        "model":                   mc.model,
        "api_key":                 mc.api_key,
        "user_input":              body.message,
        "conversation":            [],
        "context":                 None,
        "template_matches":        [],
        "recommended_template_id": "",
        "workflow_graph":          None,
        "retry_count":             0,
    }
    await pipeline.ainvoke(initial, _thread(instance_id))
    return {"instance_id": instance_id}


@app.get("/api/workflow/{instance_id}/state")
def get_state(instance_id: str):
    instance = get_instance(instance_id)
    if not instance:
        raise HTTPException(status_code=404, detail="Not found")

    checkpoints = []
    for cp in get_checkpoints(instance_id):
        checkpoints.append({
            **cp,
            "output":       json.loads(cp["output"])       if cp.get("output")       else {},
            "conversation": json.loads(cp["conversation"]) if cp.get("conversation") else [],
        })

    return {
        "instance": {
            **instance,
            "context": json.loads(instance["context"]) if instance.get("context") else None,
            "graph":   json.loads(instance["graph"])   if instance.get("graph")   else None,
        },
        "checkpoints": checkpoints,
    }


@app.post("/api/workflow/{instance_id}/respond")
async def respond(instance_id: str, body: RespondRequest):
    instance = get_instance(instance_id)
    if not instance:
        raise HTTPException(status_code=404, detail="Not found")
    await pipeline.ainvoke(Command(resume=body.text), _thread(instance_id))
    return {"ok": True}


@app.post("/api/workflow/{instance_id}/checkpoint/{agent}/approve")
async def approve(instance_id: str, agent: str, body: ApproveRequest):
    cp = get_checkpoint(instance_id, agent)
    if not cp:
        raise HTTPException(status_code=404, detail="Checkpoint not found")

    # If knowledge agent, store chosen template before resuming
    if agent == "knowledge" and body.chosen_template_id:
        output = json.loads(cp["output"]) if cp.get("output") else {}
        output["recommended_id"] = body.chosen_template_id
        update_checkpoint(cp["id"], {"output": json.dumps(output)})

    resume_value = body.chosen_template_id if (agent == "knowledge" and body.chosen_template_id) else "approved"
    await pipeline.ainvoke(Command(resume=resume_value), _thread(instance_id))
    return {"ok": True}


@app.post("/api/workflow/{instance_id}/checkpoint/{agent}/modify")
async def modify(instance_id: str, agent: str, body: ModifyRequest):
    cp = get_checkpoint(instance_id, agent)
    if not cp:
        raise HTTPException(status_code=404, detail="Checkpoint not found")
    existing = json.loads(cp["output"]) if cp.get("output") else {}
    merged   = {**existing, **body.edits}
    update_checkpoint(cp["id"], {"output": json.dumps(merged)})
    return {"ok": True}


@app.patch("/api/workflow/{instance_id}/graph/node/{node_id}")
def update_node(instance_id: str, node_id: str, body: NodeEditRequest):
    instance = get_instance(instance_id)
    if not instance or not instance.get("graph"):
        raise HTTPException(status_code=404, detail="Not found or graph not ready")

    graph = json.loads(instance["graph"])
    idx   = next((i for i, n in enumerate(graph["nodes"]) if n["id"] == node_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Node not found")

    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    graph["nodes"][idx] = {**graph["nodes"][idx], **updates}
    update_instance(instance_id, {"graph": json.dumps(graph)})
    return {"graph": graph}


@app.get("/api/workflow/{instance_id}/export")
async def export_workflow(instance_id: str, format: str = "json", provider: str = "ollama", model: str = "mistral", api_key: str = ""):
    instance = get_instance(instance_id)
    if not instance or not instance.get("graph"):
        raise HTTPException(status_code=404, detail="Not found or graph not ready")

    graph = json.loads(instance["graph"])

    if format == "json":
        from fastapi.responses import Response
        content = json.dumps(graph, indent=2)
        return Response(
            content=content,
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="workflow-{instance_id[:8]}.json"'},
        )

    # Markdown SOP via LLM
    context = json.loads(instance["context"]) if instance.get("context") else {}
    sop_prompt = Path(__file__).parent / "prompts" / "sop.md"
    system = sop_prompt.read_text() if sop_prompt.exists() else (
        "You are a process documentation writer. Given a workflow graph and context, "
        "write a professional Standard Operating Procedure in Markdown. Include: "
        "title, purpose, scope, trigger, numbered procedure steps with owner roles, "
        "decision rules, estimated total duration, version & review section."
    )

    from .models import call_llm
    from fastapi.responses import Response
    user_content = json.dumps({"graph": graph, "context": context}, indent=2)
    md = await call_llm(provider, model, api_key, system, user_content)

    name = (context.get("goal") or "workflow")[:40].replace(" ", "-")
    return Response(
        content=md,
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{name}.md"'},
    )
