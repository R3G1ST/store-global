const API = (
  (import.meta.env.VITE_SEARCH_API as string | undefined) ||
  (import.meta.env.VITE_AUTH_API as string | undefined) ||
  ''
).replace(/\/+$/, '')

export const translateConfigured = Boolean(API)
const memory = new Map<string, string>()

export async function translateText(text: string, target: 'ru' | 'en'): Promise<string> {
  const value = String(text ?? '').slice(0, 4500)
  if (!value.trim()) return ''
  const key = `${target}:${value}`
  const cached = memory.get(key)
  if (cached) return cached

  const response = await fetch(`${API}/translate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ text: value, target }),
  })
  if (!response.ok) throw new Error(`translate-${response.status}`)
  const data = (await response.json()) as { translated?: string }
  const translated = String(data.translated ?? '')
  if (!translated) throw new Error('translate-empty')
  memory.set(key, translated)
  return translated
}
