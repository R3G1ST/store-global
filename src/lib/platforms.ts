import type { AppSlim, PlatformId } from '../types'

export interface PlatformMeta {
  label: string
  short: string
  tone: string
  color: string
}

export const PLATFORM_META: Record<PlatformId, PlatformMeta> = {
  macos: { label: 'macOS', short: 'MAC', tone: 'mac', color: '#c9c9d4' },
  windows: { label: 'Windows', short: 'WIN', tone: 'win', color: '#4aa3ff' },
  linux: { label: 'Linux', short: 'LNX', tone: 'linux', color: '#f5a623' },
  androidtv: { label: 'Android TV', short: 'TV', tone: 'android', color: '#3ddc84' },
  android: { label: 'Android', short: 'AND', tone: 'android', color: '#3ddc84' },
  ios: { label: 'iOS', short: 'IOS', tone: 'ios', color: '#e8e8f0' },
}

export const PLATFORM_ORDER: PlatformId[] = [
  'macos',
  'windows',
  'linux',
  'androidtv',
  'android',
  'ios',
]

export function platformLabel(id: string): string {
  return PLATFORM_META[id as PlatformId]?.label ?? id
}

export function appPlatforms(app: Pick<AppSlim, 'platforms'>): PlatformId[] {
  return PLATFORM_ORDER.filter((p) => app.platforms.includes(p))
}

export function primaryTone(app: Pick<AppSlim, 'platforms'>): string {
  const platforms = appPlatforms(app)
  if (platforms.length !== 1) return 'multi'
  return PLATFORM_META[platforms[0]].tone
}

export function detectOS(): PlatformId | null {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  if (/Android/i.test(ua)) return /TV|BRAVIA|AFT/i.test(ua) ? 'androidtv' : 'android'
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macos'
  if (/Windows/i.test(ua)) return 'windows'
  if (/Linux|X11/i.test(ua)) return 'linux'
  return null
}

export function preferredPlatform(
  app: Pick<AppSlim, 'platforms'>,
  os: PlatformId | null,
): PlatformId | null {
  const available = appPlatforms(app)
  if (available.length === 0) return null
  if (os && available.includes(os)) return os
  return available[0]
}

export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}
