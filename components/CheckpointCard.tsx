'use client'
import { useState } from 'react'
import type { AgentResult, TemplateMatch } from '@/types'

interface Props {
  agent:    'context' | 'knowledge' | 'orchestrator'
  status:   'pending' | 'awaiting_human' | 'approved'
  output:   Record<string, unknown>
  question?: string
  structured_fields?: Array<{ key: string; label: string; current_value: string; options?: string[] }>
  on_approve: (chosenTemplateId?: string) => void
  on_respond: (input: string) => void
  on_modify:  (edits: Record<string, unknown>) => void
  loading?:   boolean
}

const AGENT_LABELS: Record<string, string> = {
  context:      'Context',
  knowledge:    'Pattern Matching',
  orchestrator: 'Planning',
}

const DOMAIN_COLORS: Record<string, string> = {
  hr:               'bg-purple-500/20 text-purple-300',
  finance:          'bg-green-500/20 text-green-300',
  it:               'bg-blue-500/20 text-blue-300',
  product:          'bg-orange-500/20 text-orange-300',
  legal:            'bg-yellow-500/20 text-yellow-300',
  'customer-support': 'bg-pink-500/20 text-pink-300',
}

export default function CheckpointCard({
  agent, status, output, question, structured_fields,
  on_approve, on_respond, on_modify, loading,
}: Props) {
  const [inputVal,       setInputVal]       = useState('')
  const [selectedTpl,    setSelectedTpl]    = useState<string | null>(null)
  const [editingField,   setEditingField]   = useState<string | null>(null)
  const [editVal,        setEditVal]        = useState('')

  const isDone    = status === 'approved'
  const isWaiting = status === 'awaiting_human'

  function submitInput() {
    if (!inputVal.trim()) return
    on_respond(inputVal)
    setInputVal('')
  }

  function handleFieldEdit(key: string, val: string) {
    setEditingField(key)
    setEditVal(val)
  }

  function saveFieldEdit(key: string) {
    on_modify({ [key]: editVal })
    setEditingField(null)
  }

  // ── Status badge ──────────────────────────────────────────────────────────
  const badge = isDone
    ? <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/20 text-green-400">✓ Done</span>
    : isWaiting
    ? <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-400 animate-pulse">Needs input</span>
    : <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400">Ready</span>

  // ── CONTEXT card ──────────────────────────────────────────────────────────
  if (agent === 'context') {
    const ctx = output as {
      goal?: string; trigger?: string; domain?: string
      stakeholders?: Array<{ role: string; responsibility: string }>
      constraints?: string[]; edge_cases?: string[]
    }
    return (
      <div className={`rounded-xl border p-4 transition-all ${isDone ? 'border-green-500/30 bg-green-500/5' : 'border-[#2e3450] bg-[#1e2130]'}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-200">📋 {AGENT_LABELS[agent]}</span>
            {badge}
          </div>
        </div>

        {ctx.goal && (
          <div className="space-y-2 mb-3">
            {[
              { key: 'goal',    label: 'Goal',    val: ctx.goal },
              { key: 'trigger', label: 'Trigger', val: ctx.trigger },
              { key: 'domain',  label: 'Domain',  val: ctx.domain },
            ].filter(f => f.val).map(f => (
              <div key={f.key} className="flex items-start gap-2 text-sm">
                <span className="text-slate-500 w-16 shrink-0">{f.label}</span>
                <span className="text-slate-300">{f.val}</span>
              </div>
            ))}
            {ctx.stakeholders && ctx.stakeholders.length > 0 && (
              <div className="flex items-start gap-2 text-sm">
                <span className="text-slate-500 w-16 shrink-0">Roles</span>
                <div className="flex flex-wrap gap-1">
                  {ctx.stakeholders.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-[#252a3d] border border-[#2e3450] rounded-full text-xs text-slate-300">{s.role}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {isWaiting && question && (
          <div className="mt-3 bg-[#252a3d] border border-[#2e3450] rounded-lg p-3 mb-3">
            <p className="text-sm text-blue-300 mb-3">{question}</p>
            <div className="flex gap-2">
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitInput()}
                className="flex-1 bg-[#0f1117] border border-[#2e3450] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500"
                placeholder="Your answer…" />
              <button onClick={submitInput} disabled={loading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm text-white font-medium disabled:opacity-40">
                {loading ? '…' : 'Send'}
              </button>
            </div>
          </div>
        )}

        {!isDone && !isWaiting && (
          <div className="mt-3 flex items-center gap-2">
            <div className="flex-1 flex gap-2">
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitInput()}
                className="flex-1 bg-[#0f1117] border border-[#2e3450] rounded-lg px-3 py-1.5 text-xs text-slate-400 focus:outline-none focus:border-blue-500"
                placeholder="Request a change…" />
              {inputVal && <button onClick={submitInput} className="text-xs text-blue-400 hover:text-blue-300">Send</button>}
            </div>
            <button onClick={() => on_approve()} disabled={loading}
              className="px-4 py-1.5 bg-green-600 hover:bg-green-500 rounded-lg text-xs text-white font-medium disabled:opacity-40">
              {loading ? '…' : 'Approve →'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── KNOWLEDGE card ────────────────────────────────────────────────────────
  if (agent === 'knowledge') {
    const matches = (output as { matches?: TemplateMatch[] }).matches ?? []
    return (
      <div className={`rounded-xl border p-4 transition-all ${isDone ? 'border-green-500/30 bg-green-500/5' : 'border-[#2e3450] bg-[#1e2130]'}`}>
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-slate-200">🔍 {AGENT_LABELS[agent]}</span>
          {badge}
        </div>

        {isWaiting && question ? (
          <div className="bg-[#252a3d] border border-[#2e3450] rounded-lg p-3 mb-3">
            <p className="text-sm text-blue-300 mb-3">{question}</p>
            <div className="flex gap-2">
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitInput()}
                className="flex-1 bg-[#0f1117] border border-[#2e3450] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500"
                placeholder="Your answer…" />
              <button onClick={submitInput} disabled={loading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm text-white font-medium disabled:opacity-40">
                {loading ? '…' : 'Send'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 mb-3">
            {matches.map((m, i) => (
              <button key={m.template_id} type="button"
                onClick={() => setSelectedTpl(m.template_id)}
                className={`w-full text-left p-3 rounded-lg border transition-all ${selectedTpl === m.template_id ? 'border-blue-500 bg-blue-500/10' : 'border-[#2e3450] bg-[#252a3d] hover:border-slate-500'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-slate-200">{m.template_name}</span>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${DOMAIN_COLORS[m.domain] ?? 'bg-slate-500/20 text-slate-300'}`}>{m.domain}</span>
                    <span className="text-xs text-slate-500">{m.score}/8</span>
                  </div>
                </div>
                <p className="text-xs text-slate-400">{m.match_reason}</p>
              </button>
            ))}
          </div>
        )}

        {!isDone && !isWaiting && (
          <div className="flex items-center gap-2 mt-2">
            <div className="flex-1 flex gap-2">
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitInput()}
                className="flex-1 bg-[#0f1117] border border-[#2e3450] rounded-lg px-3 py-1.5 text-xs text-slate-400 focus:outline-none focus:border-blue-500"
                placeholder="Suggest a different template…" />
              {inputVal && <button onClick={submitInput} className="text-xs text-blue-400">Send</button>}
            </div>
            <button onClick={() => on_approve(selectedTpl ?? undefined)} disabled={loading || matches.length === 0}
              className="px-4 py-1.5 bg-green-600 hover:bg-green-500 rounded-lg text-xs text-white font-medium disabled:opacity-40">
              {loading ? '…' : 'Use this pattern →'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── PLANNING card ─────────────────────────────────────────────────────────
  const planOutput = output as {
    node_count?: number; decision_count?: number; stakeholder_count?: number
  }
  return (
    <div className={`rounded-xl border p-4 transition-all ${isDone ? 'border-green-500/30 bg-green-500/5' : 'border-[#2e3450] bg-[#1e2130]'}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-semibold text-slate-200">🗺 {AGENT_LABELS[agent]}</span>
        {badge}
      </div>

      {planOutput.node_count != null && (
        <div className="flex gap-4 text-sm mb-3">
          <div className="text-center">
            <div className="text-lg font-bold text-blue-400">{planOutput.node_count}</div>
            <div className="text-xs text-slate-500">Steps</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-yellow-400">{planOutput.decision_count}</div>
            <div className="text-xs text-slate-500">Decisions</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-green-400">{planOutput.stakeholder_count}</div>
            <div className="text-xs text-slate-500">Stakeholders</div>
          </div>
        </div>
      )}

      {isDone
        ? <p className="text-sm text-green-400">✓ Workflow ready — see the diagram on the right</p>
        : (
          <div className="flex items-center gap-2 mt-2">
            <div className="flex-1 flex gap-2">
              <input type="text" value={inputVal} onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitInput()}
                className="flex-1 bg-[#0f1117] border border-[#2e3450] rounded-lg px-3 py-1.5 text-xs text-slate-400 focus:outline-none focus:border-blue-500"
                placeholder="Add a step, change an owner…" />
              {inputVal && <button onClick={submitInput} className="text-xs text-blue-400">Send</button>}
            </div>
            <button onClick={() => on_approve()} disabled={loading}
              className="px-4 py-1.5 bg-green-600 hover:bg-green-500 rounded-lg text-xs text-white font-medium disabled:opacity-40">
              {loading ? '…' : 'Looks good →'}
            </button>
          </div>
        )}
    </div>
  )
}
