import { NextRequest, NextResponse } from 'next/server'
import { getCheckpoint, updateCheckpoint } from '@/db/client'
import { runOrchestrator } from '@/agents/orchestrator'
import { ensureInit } from '@/lib/db-init'

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string; agent: string } }
) {
  ensureInit()
  const { id, agent } = params
  const body = await req.json() as { chosen_template_id?: string; model_config: { provider: string; model: string; api_key?: string } }

  const cp = getCheckpoint(id, agent)
  if (!cp) return NextResponse.json({ error: 'Checkpoint not found' }, { status: 404 })

  // If knowledge agent, allow choosing a specific template
  if (agent === 'knowledge' && body.chosen_template_id) {
    const output = cp.output ? JSON.parse(cp.output) : {}
    const matches = output.matches ?? []
    const chosen  = matches.find((m: { template_id: string }) => m.template_id === body.chosen_template_id)
    if (chosen) {
      output.recommended_id = body.chosen_template_id
      updateCheckpoint(cp.id, { output: JSON.stringify(output) })
    }
  }

  updateCheckpoint(cp.id, { status: 'approved' })

  const { next_checkpoint, result, done } = await runOrchestrator(
    body.model_config as import('@/lib/models').ModelConfig,
    id
  )

  return NextResponse.json({ checkpoint: result, next_checkpoint, done })
}
