type OpenAIChatVisionConfig = {
  apiBase: string
  apiKey?: string
  model: string
  systemPrompt: string
  userPrompt: string
  imageDataUrl: string
  temperature?: number
  maxTokens?: number
}

function joinUrl(base: string, path: string) {
  const b = base.replace(/\/+$/g, '')
  const p = path.replace(/^\/+/g, '')
  return `${b}/${p}`
}

export async function callOpenAIChatVision(cfg: OpenAIChatVisionConfig): Promise<string> {
  const url = joinUrl(cfg.apiBase, '/v1/chat/completions')
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`

  const body = {
    model: cfg.model,
    temperature: cfg.temperature ?? 0.2,
    max_tokens: cfg.maxTokens ?? 512,
    messages: [
      { role: 'system', content: cfg.systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: cfg.userPrompt },
          { type: 'image_url', image_url: { url: cfg.imageDataUrl } },
        ],
      },
    ],
  }

  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
  const text = await res.text()
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const json = JSON.parse(text)
      msg = json?.error?.message ?? json?.message ?? msg
    } catch {
      if (text) msg = `${msg}: ${text.slice(0, 240)}`
    }
    throw new Error(`接口请求失败：${msg}`)
  }

  try {
    const json = JSON.parse(text)
    const content = json?.choices?.[0]?.message?.content
    if (typeof content === 'string') return content
    if (Array.isArray(content)) {
      const parts = content.map((x: any) => (typeof x?.text === 'string' ? x.text : '')).filter(Boolean)
      if (parts.length) return parts.join('\n')
    }
    throw new Error('未解析到返回内容')
  } catch (e) {
    throw new Error(`返回解析失败：${(e as Error)?.message ?? 'unknown'}`)
  }
}

