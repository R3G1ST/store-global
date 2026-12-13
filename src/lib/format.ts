export type Lang = 'ru' | 'en'

const UNITS: Record<Lang, { gb: string; mb: string; kb: string }> = {
  ru: { gb: 'ГБ', mb: 'МБ', kb: 'КБ' },
  en: { gb: 'GB', mb: 'MB', kb: 'KB' },
}

export function formatCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value >= 1_000_000) {
    const millions = value / 1_000_000
    return `${millions >= 10 ? Math.round(millions) : millions.toFixed(1).replace('.0', '')}M`
  }
  if (value >= 1_000) {
    const thousands = value / 1_000
    return `${thousands >= 10 ? Math.round(thousands) : thousands.toFixed(1).replace('.0', '')}k`
  }
  return String(Math.round(value))
}

export function formatSize(bytes: number, lang: Lang): string {
  if (!bytes) return '—'
  const u = UNITS[lang]
  const kb = bytes / 1024
  if (kb >= 1024 * 1024) return `${(kb / 1024 / 1024).toFixed(2)} ${u.gb}`
  if (kb >= 1024) {
    const mb = kb / 1024
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} ${u.mb}`
  }
  return `${Math.max(1, Math.round(kb))} ${u.kb}`
}

const DAY = 86_400_000

export function timeAgo(iso: string, lang: Lang): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  const days = Math.floor(diff / DAY)

  if (days <= 0) return lang === 'ru' ? 'сегодня' : 'today'
  if (days === 1) return lang === 'ru' ? 'вчера' : 'yesterday'
  if (days < 7) return lang === 'ru' ? `${days} дн. назад` : `${days} days ago`
  if (days < 30) {
    const weeks = Math.round(days / 7)
    if (lang === 'ru') return `${weeks} нед. назад`
    return weeks === 1 ? 'a week ago' : `${weeks} weeks ago`
  }
  if (days < 365) {
    const months = Math.round(days / 30)
    if (lang === 'ru') return `${months} мес. назад`
    return months === 1 ? 'a month ago' : `${months} months ago`
  }
  const years = Math.round(days / 365)
  if (lang === 'ru') return `${years} г. назад`
  return years === 1 ? 'a year ago' : `${years} years ago`
}

export function formatDate(iso: string, lang: Lang): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${path.replace(/^\/+/, '')}`
}
