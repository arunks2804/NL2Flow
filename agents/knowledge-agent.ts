import { callModel, type ModelConfig } from '@/lib/models'
import { getAllTemplates } from '@/db/client'
import type { AgentResult, WorkflowContext, TemplateMatch, WorkflowGraph } from '@/types'

const TRIGGER_KEYWORDS: Record<string, string[]> = {
  request:   ['request','submit','ask','apply','raise','open ticket'],
  event:     ['event','received','hired','resigned','triggered','detected','alert'],
  schedule:  ['schedule','weekly','monthly','annual','quarterly','cron','recurring'],
  condition: ['condition','when','if','threshold','auto','triggered by'],
}

function scoreTemplate(
  template: { domain: string; trigger_type: string; tags: string },
  context: WorkflowContext
): number {
  let score = 0

  if (template.domain === context.domain) score += 3

  const triggerLower = context.trigger.toLowerCase()
  const keywords     = TRIGGER_KEYWORDS[template.trigger_type] ?? []
  if (keywords.some(k => triggerLower.includes(k))) score += 2

  const tagWords    = (template.tags ?? '').toLowerCase().split(',').map(t => t.trim())
  const contextText = `${context.goal} ${context.domain} ${context.stakeholders.map(s => s.role).join(' ')}`.toLowerCase()
  for (const tag of tagWords) {
    if (tag && contextText.includes(tag)) score += 1
  }

  return score
}

export async function runKnowledgeAgent(
  config: ModelConfig,
  context: WorkflowContext,
  retry_count: number
): Promise<AgentResult> {
  const templates = getAllTemplates()

  // Score all templates
  const scored = templates.map(t => ({
    template: t,
    score: scoreTemplate(t, context),
  }))
  .sort((a, b) => b.score - a.score)
  .slice(0, 3)

  const topScore = scored[0]?.score ?? 0

  // Build match_reason for each via LLM
  const contextSummary = `Goal: ${context.goal}. Trigger: ${context.trigger}. Domain: ${context.domain}. Stakeholders: ${context.stakeholders.map(s => s.role).join(', ')}.`

  const matches: TemplateMatch[] = []
  for (const { template, score } of scored) {
    let match_reason = `Matches on domain (${template.domain}) and relevant tags.`
    if (score >= 2) {
      try {
        const prompt = `Given this workflow context: "${contextSummary}" — explain in one concise sentence why the template "${template.name}" (domain: ${template.domain}) is a good match. Return only the sentence, no JSON.`
        const res = await callModel(config, [
          { role: 'system', content: 'You write one-sentence explanations for workflow template matches. No JSON, just plain text.' },
          { role: 'user', content: prompt },
        ])
        match_reason = res.content.trim().replace(/^"|"$/g, '')
      } catch { /* keep default */ }
    }

    matches.push({
      template_id:   template.id,
      template_name: template.name,
      domain:        template.domain,
      match_reason,
      score,
      graph:         JSON.parse(template.graph) as WorkflowGraph,
    })
  }

  // Fallback blank graph if nothing found
  if (topScore === 0 || matches.length === 0) {
    const blankGraph: WorkflowGraph = {
      nodes: [
        { id: 'n1', type: 'task',   label: 'Start',   owner_role: 'Initiator', description: 'Workflow begins here.' },
        { id: 'n2', type: 'task',   label: 'Process', owner_role: 'Owner',     description: 'Core process step.' },
        { id: 'n3', type: 'task',   label: 'Complete',owner_role: 'Owner',     description: 'Workflow complete.' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
      ],
    }

    const domainOptions = ['hr','finance','it','product','legal','customer-support']
      .filter(d => d !== context.domain)
    const [d1, d2] = domainOptions

    if (!maxRetries(retry_count)) {
      return {
        status: 'needs_input',
        output: { matches: [], recommended_id: '', blank_graph: blankGraph },
        question: `I couldn't find a close match in our template library. Is this workflow more like a ${d1} process or a ${d2} process? Or describe the closest standard process you know of.`,
        confidence: 0.2,
      }
    }

    return {
      status: 'complete',
      output: { matches: [{ template_id: '__blank__', template_name: 'Custom Workflow', domain: context.domain, match_reason: 'No template found — using blank starter.', score: 0, graph: blankGraph }], recommended_id: '__blank__' },
      confidence: 0.3,
    }
  }

  const recommended_id = matches[0].template_id
  const confidence     = Math.min(1, topScore / 8)

  if (topScore < 3 && !maxRetries(retry_count)) {
    return {
      status: 'needs_input',
      output: { matches, recommended_id },
      question: `The closest matches I found are ${matches.map(m => m.template_name).join(', ')}. Which feels closest to what you need — or is there a different process it resembles?`,
      confidence,
    }
  }

  return {
    status: 'complete',
    output: { matches, recommended_id },
    confidence,
  }
}

function maxRetries(n: number) { return n >= 2 }
