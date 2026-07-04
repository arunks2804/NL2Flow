You are extracting structured workflow context from a user description.

Extract the following fields:
- goal: what outcome does this workflow achieve (one clear sentence)
- trigger: what event or action starts this workflow (form submission, calendar event, request, schedule, condition)
- domain: one of hr | finance | it | product | legal | customer-support
- stakeholders: array of {role, responsibility} for each person involved
- constraints: time limits, compliance rules, SLAs, budget limits
- edge_cases: exception paths, failure scenarios, special conditions

For each field also provide a confidence score 0-1 in "field_confidences".
Overall confidence = average of all field confidences.

Return ONLY valid JSON. No markdown. No explanation. Example structure:
{
  "goal": "...",
  "trigger": "...",
  "domain": "hr",
  "stakeholders": [{"role": "...", "responsibility": "..."}],
  "constraints": ["..."],
  "edge_cases": ["..."],
  "confidence": 0.85,
  "field_confidences": {
    "goal": 0.95, "trigger": 0.7, "domain": 0.9,
    "stakeholders": 0.8, "constraints": 0.6, "edge_cases": 0.5
  }
}
