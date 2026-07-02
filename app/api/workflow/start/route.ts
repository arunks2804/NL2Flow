import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuid } from 'uuid'
import { createInstance } from '@/db/client'
import { runOrchestrator } from '@/agents/orchestrator'
import { ensureInit } from '@/lib/db-init'
import type { ModelConfig } from '@/lib/models'

export async function POST(req: NextRequest) {
  ensureInit()
  const body = await req.json() as { message: string; model_config: ModelConfig }
  const instance_id = uuid()
  const now = new Date().toISOString()

  createInstance({
    id: instance_id,
    status: 'context',
    context: body.message,
    template_id: null,
    graph: null,
    created_at: now,
    updated_at: now,
  })

  const { next_checkpoint, result, done } = await runOrchestrator(
    body.model_config,
    instance_id,
    body.message
  )

  return NextResponse.json({ instance_id, checkpoint: result, next_checkpoint, done })
}
