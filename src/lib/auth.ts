import type { GhRepo } from './github'
import { mapRepo } from './github'

const API = (
  (import.meta.env.VITE_AUTH_API as string | undefined) ||
  (import.meta.env.VITE_SEARCH_API as string | undefined) ||
  ''
).replace(/\/+$/, '')

const SESSION_KEY = 'r3-session'

export const authConfigured = Boolean(API)

export interface AuthUser {
  login: string
  name: string | null
  avatarUrl: string
  htmlUrl: string
  publicRepos: number
  followers: number
  bio: string | null
}

export function storedSession(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

export function persistSession(id: string | null) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id)
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}

/** Забирает #session=... после OAuth-редиректа и чистит адрес. */
export function consumeHashSession(): { session: string | null; error: boolean } {
  const hash = window.location.hash.replace(/^#/, '')
  if (!hash) return { session: null, error: false }
  const params = new URLSearchParams(hash)
  const session = params.get('session')
  const error = params.get('auth') === 'error'
  if (session || error) {
    const clean = `${window.location.pathname}${window.location.search}`
    window.history.replaceState(null, '', clean)
  }
  return { session, error }
}

export function loginUrl(): string {
  const redirect = `${window.location.origin}${import.meta.env.BASE_URL}`
  return `${API}/auth/login?redirect=${encodeURIComponent(redirect)}`
}

async function call(path: string, session: string, init: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${session}`,
      ...(init.headers || {}),
    },
  })
  return response
}

export async function fetchMe(session: string): Promise<AuthUser | null> {
  const response = await call('/auth/me', session)
  if (!response.ok) return null
  const payload = await response.json()
  const user = payload.user
  if (!user) return null
  return {
    login: user.login,
    name: user.name ?? null,
    avatarUrl: user.avatar_url,
    htmlUrl: user.html_url,
    publicRepos: user.public_repos ?? 0,
    followers: user.followers ?? 0,
    bio: user.bio ?? null,
  }
}

export async function logoutSession(session: string): Promise<void> {
  await call('/auth/logout', session, { method: 'POST' }).catch(() => undefined)
}

export async function fetchMyRepos(session: string): Promise<GhRepo[]> {
  const response = await call('/me/repos', session)
  if (!response.ok) throw new Error(`repos-${response.status}`)
  const payload = await response.json()
  return (payload.items ?? []).map((item: Parameters<typeof mapRepo>[0]) => mapRepo(item))
}

export async function fetchMyStars(session: string): Promise<GhRepo[]> {
  const response = await call('/me/stars', session)
  if (!response.ok) throw new Error(`stars-${response.status}`)
  const payload = await response.json()
  return (payload.items ?? []).map((item: Parameters<typeof mapRepo>[0]) => mapRepo(item))
}

export async function setStar(session: string, repo: string, on: boolean): Promise<boolean> {
  const response = await call('/star', session, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo, on }),
  }).catch(() => null)
  return Boolean(response?.ok)
}
