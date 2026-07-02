import { z } from 'zod'
import { callModel, type ModelConfig } from '@/lib/models'
import type { AgentResult, WorkflowContext } from '@/types'

const ContextSchema = z.object({
  goal:         z.string(),
  trigger:      z.string(),
  domain:       z.string(),
  stakeholders: z.array(z.object({ role: z.string(), responsibility: z.string() })),
  constraints:  z.array(z.string()),
  edge_cases:   z.array(z.string()),
  confidence:   z.number().min(0).max(1),
  field_confidences: z.object({
    goal:         z.number().min(0).max(1).optional(),
    trigger:      z.number().min(0).max(1).optional(),
    domain:       z.number().min(0).max(1).optional(),
    stakeholders: z.number().min(0).max(1).optional(),
    constraints:  z.number().min(0).max(1).optional(),
    edge_cases:   z.number().min(0).max(1).optional(),
  }).optional(),
})

const SYSTEM_PROMPT = `You are extracting structured workflow context from a user description.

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
}`

const FOLLOW_UP_QUESTIONS: Record<string, string> = {
  trigger:      "What specifically kicks off this process? Is it someone submitting a form or request, a calendar event, an automated condition being met, or something else?",
  domain:       "Which department or business function owns this process — HR, Finance, IT, Product, Legal, or Customer Support?",
  stakeholders: "Who are the key people involved in this workflow? List their roles and what each person is responsible for.",
  constraints:  "Are there any time limits, compliance requirements, or budget caps this process must follow?",
  edge_cases:   "What happens when something goes wrong? Are there exception paths — for example when a request is rejected or when someone is unavailable?",
  goal:         "In one sentence, what is the main outcome this workflow is designed to achieve?",
}

export async function runContextAgent(
  config: ModelConfig,
  user_message: string,
  conversation_history: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  retry_count: number
): Promise<AgentResult> {
  const messages = [
    ...conversation_history,
    { role: 'user' as const, content: user_message },
  ]

  let raw: string
  try {
    const res = await callModel(config, [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      ...messages,
    ])
    raw = res.content
  } catch (e) {
    return {
      status: 'needs_input',
      output: {},
      question: "I had trouble connecting to the AI model. Could you try again? Make sure Ollama is running or your API key is set.",
      confidence: 0,
    }
  }

  // Strip markdown if present
  const cleaned = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim()
  const start   = cleaned.indexOf('{')
  const json    = start >= 0 ? cleaned.slice(start) : cleaned

  let parsed: z.infer<typeof ContextSchema>
  try {
    parsed = ContextSchema.parse(JSON.parse(json))
  } catch {
    return {
      status: 'needs_input',
      output: {},
      question: "I couldn't fully understand that. Could you describe the workflow in a bit more detail — what triggers it, who's involved, and what the end result should be?",
      confidence: 0,
    }
  }

  // Find weakest field
  const fieldConf = parsed.field_confidences ?? {}
  const scoredFields = Object.entries(fieldConf) as [string, number][]
  const weakest      = scoredFields.sort((a, b) => a[1] - b[1])[0]

  const allConfident = !weakest || weakest[1] >= 0.7
  const maxRetries   = retry_count >= 2

  const context: WorkflowContext = {
    goal:         parsed.goal,
    trigger:      parsed.trigger,
    domain:       parsed.domain,
    stakeholders: parsed.stakeholders,
    constraints:  parsed.constraints,
    edge_cases:   parsed.edge_cases,
    confidence:   parsed.confidence,
  }

  const structured_fields = [
    { key: 'goal',         label: 'Goal',         current_value: parsed.goal },
    { key: 'trigger',      label: 'Trigger',      current_value: parsed.trigger },
    { key: 'domain',       label: 'Domain',       current_value: parsed.domain,
      options: ['hr','finance','it','product','legal','customer-support'] },
    { key: 'stakeholders', label: 'Stakeholders', current_value: parsed.stakeholders.map(s => `${s.role}: ${s.responsibility}`).join('\n') },
    { key: 'constraints',  label: 'Constraints',  current_value: parsed.constraints.join('; ') },
    { key: 'edge_cases',   label: 'Edge Cases',   current_value: parsed.edge_cases.join('; ') },
  ]

  if (allConfident || maxRetries) {
    return { status: 'complete', output: context as unknown as Record<string, unknown>, confidence: parsed.confidence, structured_fields }
  }

  const question = FOLLOW_UP_QUESTIONS[weakest[0]] ?? "Could you tell me more about this process?"

  return {
    status: 'needs_input',
    output: context as unknown as Record<string, unknown>,
    question,
    structured_fields,
    confidence: parsed.confidence,
  }
}
