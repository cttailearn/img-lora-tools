function tryParseJsonArray(text: string): string[] | null {
  const first = text.indexOf('[')
  const last = text.lastIndexOf(']')
  if (first < 0 || last < 0 || last <= first) return null
  const slice = text.slice(first, last + 1)
  try {
    const v = JSON.parse(slice)
    if (!Array.isArray(v)) return null
    const tags = v
      .map((x) => (typeof x === 'string' ? x : typeof x?.name === 'string' ? x.name : ''))
      .map((x) => x.trim())
      .filter(Boolean)
    return tags
  } catch {
    return null
  }
}

function normalizeTag(t: string) {
  return t
    .trim()
    .replaceAll('\u200b', '')
    .replace(/^[#\-\*\u2022\s]+/g, '')
    .replace(/[，、;；]+$/g, '')
}

export function parseTagsFromModelText(text: string, triggerWord: string): string[] {
  const raw = text ?? ''
  const trimmed = raw.trim()
  if (!trimmed) return []

  const focus = (() => {
    if (!triggerWord) return trimmed
    if (!trimmed.includes(triggerWord)) return trimmed
    const parts = trimmed.split(triggerWord)
    return parts[parts.length - 1] ?? trimmed
  })()
  const json = tryParseJsonArray(focus)
  const base = json ?? focus

  const joined = (Array.isArray(base) ? base.join('\n') : String(base)).replaceAll('\r', '\n')
  const parts = joined
    .split(/[\n,，、;；|]+/g)
    .map((x: string) => normalizeTag(x))
    .filter(Boolean)

  const out: string[] = []
  const seen = new Set<string>()
  for (const p of parts) {
    const key = p.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out.slice(0, 64)
}
