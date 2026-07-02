import { NextRequest, NextResponse } from 'next/server'
import { getInstance, updateInstance } from '@/db/client'
import { ensureInit } from '@/lib/db-init'
import type { WorkflowGraph, WorkflowNode } from '@/types'

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string; node_id: string } }
) {
  ensureInit()
  const { id, node_id } = params
  const body = await req.json() as Partial<WorkflowNode>

  const instance = getInstance(id)
  if (!instance || !instance.graph) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const graph: WorkflowGraph = JSON.parse(instance.graph)
  const idx = graph.nodes.findIndex(n => n.id === node_id)
  if (idx === -1) return NextResponse.json({ error: 'Node not found' }, { status: 404 })

  graph.nodes[idx] = { ...graph.nodes[idx], ...body }
  updateInstance(id, { graph: JSON.stringify(graph) })

  return NextResponse.json({ graph })
}
