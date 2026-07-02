import { NextRequest, NextResponse } from 'next/server'
import { getInstance, getCheckpoints } from '@/db/client'
import { ensureInit } from '@/lib/db-init'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  ensureInit()
  const instance = getInstance(params.id)
  if (!instance) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const checkpoints = getCheckpoints(params.id).map(cp => ({
    ...cp,
    input:        cp.input        ? JSON.parse(cp.input)        : null,
    output:       cp.output       ? JSON.parse(cp.output)       : null,
    conversation: cp.conversation ? JSON.parse(cp.conversation) : [],
  }))

  return NextResponse.json({
    instance: {
      ...instance,
      context: instance.context ? JSON.parse(instance.context) : null,
      graph:   instance.graph   ? JSON.parse(instance.graph)   : null,
    },
    checkpoints,
  })
}
