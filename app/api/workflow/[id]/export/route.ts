import { NextRequest, NextResponse } from 'next/server'
import { getInstance, getCheckpoint } from '@/db/client'
import { callModel } from '@/lib/models'
import { ensureInit } from '@/lib/db-init'
import type { WorkflowContext, WorkflowGraph } from '@/types'

const SOP_PROMPT = `You are a process documentation writer. Given a workflow graph and its context, write a professional Standard Operating Procedure (SOP) document in Markdown.

Include these sections:
# [Workflow Title]
## Purpose
## Scope
## Trigger
## Procedure (numbered steps with owner_role and description per step)
## Decision Rules (for any decision nodes, describe the branch conditions)
## Estimated Total Duration
## Version & Review

Be specific and professional. Use the actual role names and descriptions from the graph.`

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  ensureInit()
  const format = req.nextUrl.searchParams.get('format') ?? 'json'
  const { id }  = params

  const instance = getInstance(id)
  if (!instance || !instance.graph) {
    return NextResponse.json({ error: 'Not found or graph not ready' }, { status: 404 })
  }

  const graph: WorkflowGraph = JSON.parse(instance.graph)

  if (format === 'json') {
    const content = JSON.stringify(graph, null, 2)
    return new NextResponse(content, {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="workflow-${id.slice(0, 8)}.json"`,
      },
    })
  }

  // Markdown — call model to write SOP
  const context: WorkflowContext | null = instance.context ? JSON.parse(instance.context) : null
  const provider = req.nextUrl.searchParams.get('provider') ?? 'ollama'
  const model    = req.nextUrl.searchParams.get('model')    ?? 'mistral'
  const apiKey   = req.nextUrl.searchParams.get('api_key')  ?? undefined

  const userPrompt = JSON.stringify({ graph, context }, null, 2)

  try {
    const res = await callModel(
      { provider: provider as 'ollama' | 'claude' | 'openai', model, api_key: apiKey },
      [
        { role: 'system', content: SOP_PROMPT },
        { role: 'user',   content: userPrompt },
      ]
    )

    // Strip any JSON wrapper if model returned JSON anyway
    let md = res.content
    if (md.trim().startsWith('{')) {
      try { md = (JSON.parse(md) as { content?: string }).content ?? md } catch { /* keep */ }
    }

    const name = context?.goal?.slice(0, 40).replace(/[^a-z0-9 ]/gi, '') ?? 'workflow'
    return new NextResponse(md, {
      headers: {
        'Content-Type': 'text/markdown',
        'Content-Disposition': `attachment; filename="${name.replace(/ /g, '-')}.md"`,
      },
    })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
