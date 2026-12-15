const API = (
  (import.meta.env.VITE_SEARCH_API as string | undefined) ||
  (import.meta.env.VITE_AUTH_API as string | undefined) ||
  ''
).replace(/\/+$/, '')

/** Перевод работает и напрямую через Google из браузера, и через Worker как запасной путь. */
export const translateConfigured = true
const memory = new Map<string, string>()

async function googleDirect(text: string, target: 'ru' | 'en'): Promise<string> {
  const query = encodeURIComponent(text)

  try {
    const response = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=at&sl=auto&tl=${target}&dt=t&q=${query}`,
    )
    if (response.ok) {
      const data = (await response.json()) as unknown[]
      const parts = (data?.[0] ?? []) as Array<[string, ...unknown[]]>
      const translated = parts.map((part) => part?.[0] ?? '').join('')
      if (translated) return translated
    }
  } catch {
    /* пробуем запасной эндпоинт */
  }

  try {
    const response = await fetch(
      `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${target}&q=${query}`,
    )
    if (response.ok) {
      const data = (await response.json()) as unknown[]
      const first = data?.[0]
      if (Array.isArray(first)) {
        const translated = Array.isArray(first[0])
          ? first.map((part) => (Array.isArray(part) ? (part[0] ?? '') : '')).join('')
          : String(first[0] ?? '')
        if (translated) return translated
      } else if (typeof first === 'string' && first) {
        return first
      }
    }
  } catch {
    /* ниже попробуем Worker */
  }

  return ''
}

export async function translateText(text: string, target: 'ru' | 'en'): Promise<string> {
  const value = String(text ?? '').slice(0, 4500)
  if (!value.trim()) return ''
  const key = `${target}:${value}`
  const cached = memory.get(key)
  if (cached) return cached

  const direct = await googleDirect(value, target)
  if (direct) {
    memory.set(key, direct)
    return direct
  }

  if (API) {
    const response = await fetch(`${API}/translate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ text: value, target }),
    })
    if (response.ok) {
      const data = (await response.json()) as { translated?: string }
      const translated = String(data.translated ?? '')
      if (translated) {
        memory.set(key, translated)
        return translated
      }
    }
  }

  throw new Error('translate-failed')
}

/** Длинные тексты (release notes) режем на куски и переводим параллельно. */
export async function translateLongText(text: string, target: 'ru' | 'en'): Promise<string> {
  const value = String(text ?? '')
  if (!value.trim()) return ''

  const chunks: string[] = []
  let current = ''

  for (const paragraph of value.split(/\n{2,}/)) {
    const pieces = paragraph.length > 1300 ? paragraph.match(/[\s\S]{1,1300}(?=\s|$)/g) ?? [paragraph] : [paragraph]
    for (const piece of pieces) {
      if (current && `${current}\n\n${piece}`.length > 1600) {
        chunks.push(current)
        current = piece
      } else {
        current = current ? `${current}\n\n${piece}` : piece
      }
    }
  }
  if (current) chunks.push(current)
  if (chunks.length === 0) return ''

  const translated = await Promise.all(chunks.map((chunk) => translateText(chunk, target)))
  return translated.join('\n\n')
}
