import json
import os
from pathlib import Path
from langsmith import traceable
from ..models import call_llm

PROMPT = (Path(__file__).parent.parent / "prompts" / "context.md").read_text()

FOLLOW_UP = {
    "trigger":      "What specifically kicks off this process? Is it someone submitting a form, a calendar event, an automated condition, or something else?",
    "domain":       "Which department owns this process — HR, Finance, IT, Product, Legal, or Customer Support?",
    "stakeholders": "Who are the key people involved? List their roles and what each person is responsible for.",
    "constraints":  "Are there any time limits, compliance requirements, or budget caps this process must follow?",
    "edge_cases":   "What happens when something goes wrong — rejected requests, unavailable approvers, or exceptions?",
    "goal":         "In one sentence, what is the main outcome this workflow is designed to achieve?",
}


@traceable(name="context_agent")
async def run_context_agent(
    provider: str,
    model: str,
    api_key: str,
    user_message: str,
    conversation: list[dict],
    retry_count: int,
) -> dict:
    messages_text = ""
    for m in conversation:
        messages_text += f"\n{m['role'].upper()}: {m['content']}"
    messages_text += f"\nUSER: {user_message}"

    raw = await call_llm(provider, model, api_key, PROMPT, messages_text.strip())

    cleaned = raw.replace("```json", "").replace("```", "").strip()
    start   = cleaned.find("{")
    try:
        parsed = json.loads(cleaned[start:] if start >= 0 else cleaned)
    except Exception:
        return {
            "status": "needs_input",
            "output": {},
            "question": "I couldn't fully understand that. Could you describe the workflow in more detail — what triggers it, who's involved, and what the end result should be?",
            "confidence": 0.0,
        }

    field_conf  = parsed.get("field_confidences", {})
    scored      = sorted(field_conf.items(), key=lambda x: x[1]) if field_conf else []
    weakest     = scored[0] if scored else None
    all_confident = not weakest or weakest[1] >= 0.7
    max_retries   = retry_count >= 2

    context = {
        "goal":         parsed.get("goal", ""),
        "trigger":      parsed.get("trigger", ""),
        "domain":       parsed.get("domain", ""),
        "stakeholders": parsed.get("stakeholders", []),
        "constraints":  parsed.get("constraints", []),
        "edge_cases":   parsed.get("edge_cases", []),
        "confidence":   parsed.get("confidence", 0.5),
    }

    if all_confident or max_retries:
        return {"status": "complete", "output": context, "confidence": context["confidence"]}

    question = FOLLOW_UP.get(weakest[0], "Could you tell me more about this process?")
    return {"status": "needs_input", "output": context, "question": question, "confidence": context["confidence"]}
