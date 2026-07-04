'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import CheckpointCard from '@/components/CheckpointCard'
import type { WorkflowGraph, WorkflowNode } from '@/types'

const WorkflowGraphComp = dynamic(() => import('@/components/WorkflowGraph'), { ssr: false })

// ── types mirrored from API ────────────────────────────────────────────────────
interface Checkpoint {
  agent:   'context' | 'knowledge' | 'planning'
  status:  'pending' | 'awaiting_human' | 'approved'
  output:  Record<string, unknown>
  question?: string
  structured_fields?: Array<{ key: string; label: string; current_value: string; options?: string[] }>
}

interface InstanceData {
  id:      string
  status:  'running' | 'awaiting_human' | 'complete' | 'error'
  context: { goal?: string } | null
  graph:   WorkflowGraph | null
  error?:  string
}

interface InstanceState {
  instance: InstanceData
  checkpoints: Checkpoint[]
}

const AGENT_ORDER: Array<'context' | 'knowledge' | 'planning'> = ['context', 'knowledge', 'planning']

const STATUS_LABELS: Record<string, string> = {
  running:        'Running',
  awaiting_human: 'Waiting for you',
  complete:       'Complete',
  error:          'Error',
}

const STATUS_COLORS: Record<string, string> = {
  running:        'bg-blue-500/20 text-blue-300',
  awaiting_human: 'bg-yellow-500/20 text-yellow-300',
  complete:       'bg-green-500/20 text-green-300',
  error:          'bg-red-500/20 text-red-300',
}

// ── progress indicator ─────────────────────────────────────────────────────────
function ProgressBar({ checkpoints }: { checkpoints: Checkpoint[] }) {
  const phases = [
    { key: 'context',      label: 'Context' },
    { key: 'knowledge',    label: 'Patterns' },
    { key: 'planning', label: 'Planning' },
  ] as const
  return (
    <div className="flex items-center gap-2">
      {phases.map((ph, i) => {
        const cp = checkpoints.find(c => c.agent === ph.key)
        const done    = cp?.status === 'approved'
        const waiting = cp?.status === 'awaiting_human'
        const active  = cp?.status === 'pending' || waiting
        return (
          <div key={ph.key} className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${done ? 'bg-green-500 text-white' : waiting ? 'bg-yellow-500 text-black animate-pulse' : active ? 'bg-blue-500 text-white' : 'bg-[#2e3450] text-slate-500'}`}>
                {done ? '✓' : i + 1}
              </div>
              <span className={`text-xs ${done ? 'text-green-400' : waiting ? 'text-yellow-400' : active ? 'text-blue-400' : 'text-slate-600'}`}>{ph.label}</span>
            </div>
            {i < phases.length - 1 && <div className={`w-8 h-px ${done ? 'bg-green-500/40' : 'bg-[#2e3450]'}`} />}
          </div>
        )
      })}
    </div>
  )
}

// ── main page ──────────────────────────────────────────────────────────────────
export default function WorkflowSessionPage() {
  const { id }  = useParams<{ id: string }>()
  const router  = useRouter()

  const [state,    setState]    = useState<InstanceState | null>(null)
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState('')
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // provider/model from localStorage for export SOP generation
  const [provider, setProvider] = useState('ollama')
  const [model,    setModel]    = useState('mistral')
  useEffect(() => {
    setProvider(localStorage.getItem('wb_provider') ?? 'ollama')
    setModel(localStorage.getItem('wb_model')    ?? 'mistral')
  }, [])

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/workflow/${id}/state`)
      if (!res.ok) return
      const data: InstanceState = await res.json()
      setState(data)
    } catch { /* network */ }
  }, [id])

  useEffect(() => {
    fetchState()
    intervalRef.current = setInterval(() => { fetchState() }, 2000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [fetchState])

  // stop polling when done
  useEffect(() => {
    if (state?.instance.status === 'complete' || state?.instance.status === 'error') {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [state?.instance.status])

  // ── API actions ──────────────────────────────────────────────────────────────
  async function handleApprove(agent: string, chosenTemplateId?: string) {
    setLoading(true); setError('')
    const apiKey = localStorage.getItem('wb_api_key') ?? ''
    try {
      const res = await fetch(`/api/workflow/${id}/checkpoint/${agent}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chosen_template_id: chosenTemplateId,
          model_config: { provider, model, api_key: apiKey },
        }),
      })
      if (!res.ok) throw new Error(await res.text())
      await fetchState()
    } catch (e) { setError(String(e)) } finally { setLoading(false) }
  }

  async function handleRespond(text: string) {
    setLoading(true); setError('')
    try {
      const res = await fetch(`/api/workflow/${id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_config: { provider, model, api_key: localStorage.getItem("wb_api_key") ?? "" } }),
      })
      if (!res.ok) throw new Error(await res.text())
      await fetchState()
    } catch (e) { setError(String(e)) } finally { setLoading(false) }
  }

  async function handleModify(agent: string, edits: Record<string, unknown>) {
    setLoading(true); setError('')
    try {
      const res = await fetch(`/api/workflow/${id}/checkpoint/${agent}/modify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edits }),
      })
      if (!res.ok) throw new Error(await res.text())
      await fetchState()
    } catch (e) { setError(String(e)) } finally { setLoading(false) }
  }

  async function handleNodeSave(nodeId: string, fields: Partial<WorkflowNode>) {
    try {
      const res = await fetch(`/api/workflow/${id}/graph/node/${nodeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      })
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      setState(prev => prev ? { ...prev, graph: data.graph } : prev)
    } catch (e) { setError(String(e)) }
  }

  function handleExport(format: 'json' | 'markdown') {
    const params = new URLSearchParams({ format })
    if (format === 'markdown') {
      params.set('provider', provider)
      params.set('model', model)
      const apiKey = localStorage.getItem('wb_api_key') ?? ''
      if (apiKey) params.set('api_key', apiKey)
    }
    window.open(`/api/workflow/${id}/export?${params}`, '_blank')
  }

  const isComplete = state?.instance.status === 'complete'
  const isRunning  = state?.instance.status === 'running'

  // ── render ───────────────────────────────────────────────────────────────────
  if (!state) {
    return (
      <div className="min-h-screen bg-[#0f1117] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="h-screen bg-[#0f1117] flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-[#2e3450] bg-[#0f1117] shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={() => router.push('/')} className="text-slate-500 hover:text-slate-300 text-sm">← Back</button>
          <span className="text-slate-600">|</span>
          <span className="text-sm text-slate-400 font-medium truncate max-w-xs">{state.instance.context?.goal ?? 'Workflow Session'}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[state.instance.status]}`}>{STATUS_LABELS[state.instance.status]}</span>
        </div>
        <div className="flex items-center gap-3">
          <ProgressBar checkpoints={state.checkpoints ?? []} />
          {isComplete && (
            <div className="flex items-center gap-2 ml-4">
              <button onClick={() => handleExport('json')}
                className="text-xs px-3 py-1.5 bg-[#1e2130] border border-[#2e3450] rounded-lg text-slate-400 hover:text-white hover:border-slate-400 transition-all">
                ↓ JSON
              </button>
              <button onClick={() => handleExport('markdown')}
                className="text-xs px-3 py-1.5 bg-[#1e2130] border border-[#2e3450] rounded-lg text-slate-400 hover:text-white hover:border-slate-400 transition-all">
                ↓ SOP
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Body — two-panel layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel — agent thread (38%) */}
        <div className="w-[38%] border-r border-[#2e3450] flex flex-col overflow-hidden bg-[#0c0f19]">
          <div className="px-4 py-3 border-b border-[#2e3450] shrink-0">
            <span className="text-xs uppercase tracking-widest text-slate-500">Agent Thread</span>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {AGENT_ORDER.map(agent => {
              const cp = (state.checkpoints ?? []).find(c => c.agent === agent)
              if (!cp) {
                return (
                  <div key={agent} className="rounded-xl border border-[#2e3450] bg-[#1e2130] p-4 opacity-40">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-slate-600" />
                      <span className="text-sm text-slate-500 capitalize">{agent} — queued</span>
                    </div>
                  </div>
                )
              }
              return (
                <CheckpointCard
                  key={agent}
                  agent={agent}
                  status={cp.status}
                  output={cp.output}
                  question={cp.question}
                  structured_fields={cp.structured_fields}
                  loading={loading}
                  on_approve={(tplId) => handleApprove(agent, tplId)}
                  on_respond={handleRespond}
                  on_modify={(edits) => handleModify(agent, edits)}
                />
              )
            })}

            {isRunning && (
              <div className="flex items-center gap-3 px-3 py-4 text-slate-500 text-sm">
                <div className="w-4 h-4 border-2 border-slate-500/30 border-t-slate-400 rounded-full animate-spin shrink-0" />
                <span>Processing…</span>
              </div>
            )}

            {state.instance.status === 'error' && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm">
                {state.instance.error ?? 'An error occurred. Please go back and try again.'}
              </div>
            )}

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-red-400 text-xs">{error}</div>
            )}
          </div>
        </div>

        {/* Right panel — workflow graph (62%) */}
        <div className="flex-1 relative">
          <WorkflowGraphComp
            graph={state.instance.graph ?? null}
            instanceId={id}
            onNodeSave={handleNodeSave}
          />
        </div>
      </div>
    </div>
  )
}
