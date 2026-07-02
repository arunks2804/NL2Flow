export interface ModelConfig {
  provider: 'ollama' | 'claude' | 'openai'
  model: string
  temperature?: number
  api_key?: string
}

export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export async function callModel(
  config: ModelConfig,
  messages: Message[]
): Promise<{ content: string }> {
  const temperature = config.temperature ?? 0.2

  if (config.provider === 'ollama') {
    const res = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        stream: false,
        format: 'json',
        options: { temperature },
        messages,
      }),
    })
    if (!res.ok) throw new Error(`Ollama error: ${res.statusText}`)
    const data = await res.json()
    return { content: data.message.content }
  }

  if (config.provider === 'claude') {
    const apiKey = config.api_key ?? process.env.ANTHROPIC_API_KEY
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set')
    const system = messages.find(m => m.role === 'system')?.content ?? ''
    const rest   = messages.filter(m => m.role !== 'system')
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 4096,
        temperature,
        system,
        messages: rest,
      }),
    })
    if (!res.ok) throw new Error(`Claude error: ${res.statusText}`)
    const data = await res.json()
    return { content: data.content[0].text }
  }

  if (config.provider === 'openai') {
    const apiKey = config.api_key ?? process.env.OPENAI_API_KEY
    if (!apiKey) throw new Error('OPENAI_API_KEY not set')
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        temperature,
        response_format: { type: 'json_object' },
        messages,
      }),
    })
    if (!res.ok) throw new Error(`OpenAI error: ${res.statusText}`)
    const data = await res.json()
    return { content: data.choices[0].message.content }
  }

  throw new Error(`Unknown provider: ${config.provider}`)
}
