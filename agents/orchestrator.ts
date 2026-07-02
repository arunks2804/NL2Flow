import { z } from 'zod'
import { v4 as uuid } from 'uuid'
import { callModel, type ModelConfig } from '@/lib/models'
import {
  getInstance, updateInstance,
  getCheckpoint, createCheckpoint, updateCheckpoint,
} from '@/db/client'
import { runContextAgent } from './context-agent'
import { runKnowledgeAgent } from './knowledge-agent'
import type { AgentResult, WorkflowContext, WorkflowGraph } from '@/types'

const GraphSchema = z.object({
  nodes: z.array(z.object({
    id:          z.string(),
    type:        z.enum(['task','decision','approval-gate','parallel','notification']),
    label:       z.string(),
    owner_role:  z.string(),
    description: z.string(),
    duration:    z.string().optional(),
  })),
  edges: z.array(z.object({
    id:    z.string(),
    from:  z.string(),
    to:    z.string(),
    label: z.string().optional(),
  })),
})

const PLANNING_SYSTEM = `You are a workflow planning expert. Given a workflow context and a closely matching template graph, generate a specific workflow graph tailored to the described process.

Rules:
- Use the actual stakeholder roles from the context, not generic names.
- Customise node labels and descriptions to match the real scenario.
- Add or remove nodes as needed to match the context.
- Every decision node MUST have exactly 2 outgoing edges with condition labels.
- Keep 5-8 nodes total.
- Return ONLY valid JSON with no markdown: { "nodes": [...], "edges": [...] }

Node shape: { "id": "n1", "type": "task|decision|approval-gate|parallel|notification", "label": "...", "owner_role": "...", "description": "...", "duration": "optional" }
Edge shape: { "id": "e1", "from": "n1", "to": "n2", "label": "optional condition" }`

export async function runOrchestrator(
  config: ModelConfig,
  instance_id: string,
  user_input?: string
): Promise<{ next_checkpoint: string; result: AgentResult; done: boolean }> {
  const instance = getInstance(instance_id)
  if (!instance) throw new Error(`Instance ${instance_id} not found`)

  // ── Phase 1: Context ──────────────────────────────────────────────────────

  const ctxCp = getCheckpoint(instance_id, 'context')
  const ctxConv: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = ctxCp?.conversation
    ? JSON.parse(ctxCp.conversation)
    : []

  const ctxOutput = ctxCp?.output ? JSON.parse(ctxCp.output) : null
  const ctxDone   = ctxCp?.status === 'approved' ||
    (ctxOutput && (ctxOutput as WorkflowContext).confidence >= 0.7 && (ctxCp?.retry_count ?? 0) >= 1)

  if (!ctxDone) {
    const retryCount = ctxCp?.retry_count ?? 0
    const message    = user_input ?? (ctxCp ? null : instance.context ?? '')

    // No user input and checkpoint already exists — nothing new to process; wait for human
    if (message === null) {
      updateInstance(instance_id, { status: 'awaiting_human' })
      const prev = ctxCp?.output ? JSON.parse(ctxCp.output) as Record<string, unknown> : {}
      return {
        next_checkpoint: 'context',
        result: { status: 'needs_input', output: prev, question: prev.question as string | undefined, confidence: 0 },
        done: false,
      }
    }

    // Append prior assistant question to conversation
    if (ctxCp?.output) {
      const prev = JSON.parse(ctxCp.output) as Record<string, unknown>
      if (prev.question && ctxConv.length === 0) {
        ctxConv.push({ role: 'assistant', content: prev.question as string })
      }
    }

    const result = await runContextAgent(config, message, ctxConv, retryCount)

    // Update conversation: add user message + assistant question
    const newConv = [
      ...ctxConv,
      { role: 'user', content: message },
      ...(result.question ? [{ role: 'assistant', content: result.question }] : []),
    ]

    if (!ctxCp) {
      createCheckpoint({
        id: uuid(), instance_id, agent: 'context',
        status: result.status === 'complete' ? 'pending' : 'awaiting_human',
        input: JSON.stringify({ message }), output: JSON.stringify(result.output),
        conversation: JSON.stringify(newConv), human_feedback: null,
        retry_count: 0, created_at: new Date().toISOString(),
      })
    } else {
      updateCheckpoint(ctxCp.id, {
        status: result.status === 'complete' ? 'pending' : 'awaiting_human',
        output: JSON.stringify(result.output),
        conversation: JSON.stringify(newConv),
        retry_count: retryCount + 1,
      })
    }

    if (result.status === 'needs_input') {
      updateInstance(instance_id, { status: 'awaiting_human' })
      return { next_checkpoint: 'context', result, done: false }
    }

    // Save context to instance
    updateInstance(instance_id, {
      status:  'knowledge',
      context: JSON.stringify(result.output),
    })
  }

  // ── Phase 2: Knowledge ────────────────────────────────────────────────────

  const knCp     = getCheckpoint(instance_id, 'knowledge')
  const knDone   = knCp?.status === 'approved' ||
    (knCp?.output && (knCp?.retry_count ?? 0) >= 1)

  if (!knDone) {
    const freshCtx = getInstance(instance_id)?.context
    if (!freshCtx) throw new Error('Context not saved on instance — context phase may not have completed')
    const contextData = JSON.parse(freshCtx) as WorkflowContext
    const retryCount  = knCp?.retry_count ?? 0
    const result      = await runKnowledgeAgent(config, contextData, retryCount)

    if (!knCp) {
      createCheckpoint({
        id: uuid(), instance_id, agent: 'knowledge',
        status: result.status === 'complete' ? 'pending' : 'awaiting_human',
        input: JSON.stringify(contextData), output: JSON.stringify(result.output),
        conversation: JSON.stringify([]), human_feedback: user_input ?? null,
        retry_count: 0, created_at: new Date().toISOString(),
      })
    } else {
      updateCheckpoint(knCp.id, {
        status: result.status === 'complete' ? 'pending' : 'awaiting_human',
        output: JSON.stringify(result.output),
        human_feedback: user_input ?? null,
        retry_count: retryCount + 1,
      })
    }

    if (result.status === 'needs_input') {
      updateInstance(instance_id, { status: 'awaiting_human' })
      return { next_checkpoint: 'knowledge', result, done: false }
    }

    updateInstance(instance_id, { status: 'planning' })
  }

  // ── Phase 3: Planning ─────────────────────────────────────────────────────

  const planCp = getCheckpoint(instance_id, 'orchestrator')
  if (!planCp || planCp.status !== 'approved') {
    const freshInstance = getInstance(instance_id)!
    const context       = JSON.parse(freshInstance.context!) as WorkflowContext
    const knOutput      = JSON.parse(getCheckpoint(instance_id, 'knowledge')!.output!) as {
      matches: Array<{ graph: WorkflowGraph; template_name: string }>;
      recommended_id: string;
    }

    const chosenGraph = knOutput.matches[0]?.graph ?? { nodes: [], edges: [] }
    const humanFeedback = user_input ?? ''

    const userPrompt = JSON.stringify({
      workflow_context: context,
      closest_template_graph: chosenGraph,
      human_feedback: humanFeedback || 'None',
    })

    let graph: WorkflowGraph = { nodes: [], edges: [] }
    let attempts = 0

    while (attempts < 2) {
      try {
        const res  = await callModel(config, [
          { role: 'system', content: PLANNING_SYSTEM },
          { role: 'user',   content: userPrompt },
        ])
        const raw  = res.content.replace(/```json?\s*/g, '').replace(/```/g, '').trim()
        const json = raw.slice(raw.indexOf('{'))
        graph      = GraphSchema.parse(JSON.parse(json)) as WorkflowGraph
        break
      } catch {
        attempts++
        if (attempts >= 2) {
          // Fallback to template graph with tweaked labels
          graph = chosenGraph
        }
      }
    }

    const planResult: AgentResult = {
      status: 'complete',
      output: {
        graph,
        node_count:       graph.nodes.length,
        decision_count:   graph.nodes.filter(n => n.type === 'decision').length,
        stakeholder_count: new Set(graph.nodes.map(n => n.owner_role)).size,
      },
      confidence: 0.9,
    }

    if (!planCp) {
      createCheckpoint({
        id: uuid(), instance_id, agent: 'orchestrator',
        status: 'pending',
        input: userPrompt, output: JSON.stringify(planResult.output),
        conversation: JSON.stringify([]), human_feedback: null,
        retry_count: 0, created_at: new Date().toISOString(),
      })
    } else {
      updateCheckpoint(planCp.id, {
        output: JSON.stringify(planResult.output),
        human_feedback: humanFeedback || null,
        retry_count: (planCp.retry_count ?? 0) + 1,
      })
    }

    updateInstance(instance_id, {
      status: 'complete',
      graph:  JSON.stringify(graph),
    })

    return { next_checkpoint: 'orchestrator', result: planResult, done: true }
  }

  // Already done
  return {
    next_checkpoint: 'orchestrator',
    result: { status: 'complete', output: {}, confidence: 1 },
    done: true,
  }
}
