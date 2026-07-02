import { NextRequest, NextResponse } from 'next/server'
import { getInstance } from '@/db/client'
import { runOrchestrator } from '@/agents/orchestrator'
import { ensureInit } from '@/lib/db-init'

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  ensureInit()
  const { id } = params
  const body   = await req.json() as { input: string; model_config: { provider: string; model: string; api_key?: string } }

  const instance = getInstance(id)
  if (!instance) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { next_checkpoint, result, done } = await runOrchestrator(
    body.model_config as never,
    id,
    body.input
  )

  return NextResponse.json({ checkpoint: result, next_checkpoint, done })
}
