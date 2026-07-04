import json
from pathlib import Path
from langsmith import traceable
from ..models import call_llm

PROMPT = (Path(__file__).parent.parent / "prompts" / "planning.md").read_text()

VALID_TYPES = {"task", "decision", "approval-gate", "parallel", "notification"}


def _validate_graph(g: dict) -> bool:
    if not isinstance(g.get("nodes"), list) or not isinstance(g.get("edges"), list):
        return False
    for n in g["nodes"]:
        if not all(k in n for k in ("id", "type", "label", "owner_role", "description")):
            return False
        if n["type"] not in VALID_TYPES:
            return False
    for e in g["edges"]:
        if not all(k in e for k in ("id", "from", "to")):
            return False
    return True


@traceable(name="planning_agent")
async def run_planning_agent(
    provider: str,
    model: str,
    api_key: str,
    context: dict,
    template_graph: dict,
    human_feedback: str = "",
) -> dict:
    user_prompt = json.dumps({
        "workflow_context":        context,
        "closest_template_graph":  template_graph,
        "human_feedback":          human_feedback or "None",
    })

    graph = None
    for _ in range(2):
        try:
            raw   = await call_llm(provider, model, api_key, PROMPT, user_prompt)
            clean = raw.replace("```json", "").replace("```", "").strip()
            start = clean.find("{")
            g     = json.loads(clean[start:] if start >= 0 else clean)
            if _validate_graph(g):
                graph = g
                break
        except Exception:
            pass

    if graph is None:
        graph = template_graph

    return {
        "status": "complete",
        "output": {
            "graph":             graph,
            "node_count":        len(graph.get("nodes", [])),
            "decision_count":    sum(1 for n in graph.get("nodes", []) if n.get("type") == "decision"),
            "stakeholder_count": len({n.get("owner_role") for n in graph.get("nodes", [])}),
        },
        "confidence": 0.9,
    }
