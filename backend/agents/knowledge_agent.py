import json
from pathlib import Path
from langsmith import traceable
from ..models import call_llm
from ..database import get_all_templates

PROMPT = (Path(__file__).parent.parent / "prompts" / "knowledge.md").read_text()

TRIGGER_KEYWORDS: dict[str, list[str]] = {
    "request":   ["request", "submit", "ask", "apply", "raise", "open ticket"],
    "event":     ["event", "received", "hired", "resigned", "triggered", "detected", "alert"],
    "schedule":  ["schedule", "weekly", "monthly", "annual", "quarterly", "cron", "recurring"],
    "condition": ["condition", "when", "if", "threshold", "auto", "triggered by"],
}


def _score(template: dict, context: dict) -> int:
    score = 0
    if template["domain"] == context.get("domain"):
        score += 3
    trigger_lower = context.get("trigger", "").lower()
    for kw in TRIGGER_KEYWORDS.get(template.get("trigger_type", ""), []):
        if kw in trigger_lower:
            score += 2
            break
    tags     = (template.get("tags") or "").lower().split(",")
    ctx_text = f"{context.get('goal','')} {context.get('domain','')} {' '.join(s.get('role','') for s in context.get('stakeholders',[]))}".lower()
    for tag in tags:
        if tag.strip() and tag.strip() in ctx_text:
            score += 1
    return score


@traceable(name="knowledge_agent")
async def run_knowledge_agent(
    provider: str,
    model: str,
    api_key: str,
    context: dict,
    retry_count: int,
) -> dict:
    templates = get_all_templates()
    scored = sorted(
        [{"template": t, "score": _score(t, context)} for t in templates],
        key=lambda x: x["score"],
        reverse=True,
    )[:3]

    top_score   = scored[0]["score"] if scored else 0
    ctx_summary = f"Goal: {context.get('goal')}. Trigger: {context.get('trigger')}. Domain: {context.get('domain')}. Stakeholders: {', '.join(s.get('role','') for s in context.get('stakeholders',[]))}."

    matches = []
    for item in scored:
        t     = item["template"]
        score = item["score"]
        reason = f"Matches on domain ({t['domain']}) and relevant tags."
        if score >= 2:
            try:
                prompt = f'Workflow context: "{ctx_summary}"\nTemplate: "{t["name"]}" (domain: {t["domain"]})\nWrite one sentence explaining why this template matches.'
                reason = (await call_llm(provider, model, api_key, PROMPT, prompt)).strip().strip('"')
            except Exception:
                pass
        matches.append({
            "template_id":   t["id"],
            "template_name": t["name"],
            "domain":        t["domain"],
            "match_reason":  reason,
            "score":         score,
            "graph":         json.loads(t["graph"]),
        })

    if top_score == 0 or not matches:
        blank = {"nodes": [
            {"id":"n1","type":"task","label":"Start","owner_role":"Initiator","description":"Workflow begins here."},
            {"id":"n2","type":"task","label":"Process","owner_role":"Owner","description":"Core process step."},
            {"id":"n3","type":"task","label":"Complete","owner_role":"Owner","description":"Workflow complete."},
        ], "edges": [
            {"id":"e1","from":"n1","to":"n2"},{"id":"e2","from":"n2","to":"n3"},
        ]}
        if retry_count < 2:
            return {
                "status": "needs_input",
                "output": {"matches": [], "recommended_id": "", "blank_graph": blank},
                "question": "I couldn't find a close match in our template library. Could you describe the closest standard process this resembles?",
                "confidence": 0.2,
            }
        return {
            "status": "complete",
            "output": {"matches": [{"template_id":"__blank__","template_name":"Custom Workflow","domain":context.get("domain",""),"match_reason":"No template found — using blank starter.","score":0,"graph":blank}], "recommended_id":"__blank__"},
            "confidence": 0.3,
        }

    confidence = min(1.0, top_score / 8)
    if top_score < 3 and retry_count < 2:
        names = ", ".join(m["template_name"] for m in matches)
        return {
            "status": "needs_input",
            "output": {"matches": matches, "recommended_id": matches[0]["template_id"]},
            "question": f"The closest matches I found are {names}. Which feels closest — or is there a different process it resembles?",
            "confidence": confidence,
        }

    return {
        "status": "complete",
        "output": {"matches": matches, "recommended_id": matches[0]["template_id"]},
        "confidence": confidence,
    }
