'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

const PROVIDERS = ['ollama', 'claude', 'openai'] as const
type Provider = (typeof PROVIDERS)[number]
const DEFAULT_MODELS: Record<Provider, string> = {
  ollama: 'mistral',
  claude: 'claude-sonnet-4-6',
  openai: 'gpt-4o',
}
const EXAMPLES = [
  { label: 'Leave approval',    text: 'We need a process for approving employee leave requests. HR receives the request, the employee\'s manager approves it, then HR updates the system and notifies the employee.' },
  { label: 'Invoice approval',  text: 'Our invoice approval process: vendor sends invoice, AP team does a three-way match against the PO and goods receipt, finance manager approves anything over £5k, then we schedule payment.' },
  { label: 'IT access request', text: 'IT access request process where an employee requests access to a system, their manager approves it, security reviews it for least-privilege compliance, and IT provisions the access.' },
  { label: 'Feature request',   text: 'Feature request process: customer submits request, product manager triages and checks for duplicates, engineering does feasibility check, product lead decides whether to add to roadmap, notify the requester of the outcome.' },
]

export default function HomePage() {
  const router = useRouter()
  const [provider, setProvider] = useState<Provider>('ollama')
  const [model,    setModel]    = useState(DEFAULT_MODELS['ollama'])
  const [apiKey,   setApiKey]   = useState('')
  const [message,  setMessage]  = useState('')
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState('')

  useEffect(() => {
    const p = (localStorage.getItem('wb_provider') ?? 'ollama') as Provider
    const m =  localStorage.getItem('wb_model')    ?? DEFAULT_MODELS[p]
    const k =  localStorage.getItem('wb_api_key')  ?? ''
    setProvider(p); setModel(m); setApiKey(k)
  }, [])

  function pickProvider(p: Provider) {
    setProvider(p)
    setModel(DEFAULT_MODELS[p])
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!message.trim()) return
    setLoading(true); setError('')
    localStorage.setItem('wb_provider', provider)
    localStorage.setItem('wb_model', model)
    localStorage.setItem('wb_api_key', apiKey)
    try {
      const res = await fetch('/api/workflow/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, model_config: { provider, model, api_key: apiKey } }),
      })
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      router.push(`/workflow/${data.instance_id}`)
    } catch (e) {
      setError(String(e)); setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0f1117] text-slate-200 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-10">
          <div className="text-5xl mb-3">⚙️</div>
          <h1 className="text-3xl font-bold text-white mb-2">Workflow Builder</h1>
          <p className="text-slate-400">Describe any process — get a structured workflow in minutes</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="bg-[#1e2130] border border-[#2e3450] rounded-xl p-5">
            <p className="text-xs uppercase tracking-widest text-slate-500 mb-3">AI Provider</p>
            <div className="flex gap-2 mb-4">
              {PROVIDERS.map(p => (
                <button key={p} type="button" onClick={() => pickProvider(p)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-all ${provider === p ? 'bg-blue-500/20 border-blue-500 text-blue-300' : 'bg-[#252a3d] border-[#2e3450] text-slate-400 hover:border-slate-400'}`}>
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Model</label>
                <input type="text" value={model} onChange={e => setModel(e.target.value)}
                  className="w-full bg-[#252a3d] border border-[#2e3450] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500"
                  placeholder="mistral / claude-sonnet-4-6 / gpt-4o" />
              </div>
              {provider !== 'ollama' && (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">API Key</label>
                  <input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)}
                    className="w-full bg-[#252a3d] border border-[#2e3450] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500"
                    placeholder="sk-…" />
                </div>
              )}
            </div>
          </div>

          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={5}
            placeholder={"Describe the workflow you want to build…\ne.g. We need a process for approving employee leave requests. HR receives the request, their manager approves it, then HR updates the system."}
            className="w-full bg-[#1e2130] border border-[#2e3450] rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none" />

          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map(ex => (
              <button key={ex.label} type="button" onClick={() => setMessage(ex.text)}
                className="text-xs px-3 py-1.5 bg-[#1e2130] border border-[#2e3450] rounded-full text-slate-400 hover:border-blue-500 hover:text-blue-400 transition-all">
                {ex.label}
              </button>
            ))}
          </div>

          {error && <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">{error}</p>}

          <button type="submit" disabled={loading || !message.trim()}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2">
            {loading
              ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/><span>Building…</span></>
              : 'Build Workflow →'}
          </button>
        </form>
      </div>
    </main>
  )
}
