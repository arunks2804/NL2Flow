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
  const body = await req.json() as { edits: Record<string, unknown>; model_config: { provider: string; model: string } }

  const cp = getCheckpoint(id, agent)
  if (!cp) return NextResponse.json({ error: 'Checkpoint not found' }, { status: 404 })

  const existingOutput = cp.output ? JSON.parse(cp.output) : {}
  const merged = { ...existingOutput, ...body.edits }
  updateCheckpoint(cp.id, { output: JSON.stringify(merged), status: 'pending' })

  const { next_checkpoint, result, done } = await runOrchestrator(
    body.model_config as never,
    id,
    JSON.stringify(body.edits)
  )

  return NextResponse.json({ checkpoint: result, next_checkpoint, done })
}
