export interface GhRepo {
  full_name: string
  owner: string
  name: string
  stars: number
  description: string
  topics: string[]
  language: string | null
  html_url: string
  license: string | null
  updated_at: string
}

export interface GhAsset {
  name: string
  size: number
  downloads: number
  url: string
}

export interface GhRelease {
  tag: string
  publishedAt: string
  url: string
  assets: GhAsset[]
}

export interface GhRepoDetail {
  repo: GhRepo
  release: GhRelease | null
}

const API = (import.meta.env.VITE_SEARCH_API as string | undefined)?.replace(/\/+$/, '') || ''
const TTL = 10 * 60_000
const requestTimes: number[] = []

function canRequest(): boolean {
  const now = Date.now()
  while (requestTimes.length > 0 && now - requestTimes[0] > 60_000) requestTimes.shift()
  if (requestTimes.length >= 8) return false
  requestTimes.push(now)
  return true
}

function cacheGet<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(`r3-gh:${key}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at: number; value: T }
    if (Date.now() - parsed.at > TTL) return null
    return parsed.value
  } catch {
    return null
  }
}

function cacheSet<T>(key: string, value: T) {
  try {
    sessionStorage.setItem(`r3-gh:${key}`, JSON.stringify({ at: Date.now(), value }))
  } catch {
    /* переполнение — не критично */
  }
}

function headers(): HeadersInit {
  return {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
  }
}

interface RawRepo {
  full_name: string
  name: string
  owner: { login: string }
  stargazers_count: number
  description: string | null
  topics?: string[]
  language: string | null
  html_url: string
  license: { spdx_id: string | null } | null
  updated_at: string
}

export function mapRepo(item: RawRepo): GhRepo {
  return {
    full_name: item.full_name,
    owner: item.owner?.login ?? item.full_name.split('/')[0],
    name: item.name,
    stars: item.stargazers_count ?? 0,
    description: item.description ?? '',
    topics: item.topics ?? [],
    language: item.language ?? null,
    html_url: item.html_url,
    license: item.license?.spdx_id && item.license.spdx_id !== 'NOASSERTION'
      ? item.license.spdx_id
      : null,
    updated_at: item.updated_at,
  }
}

interface RawRelease {
  tag_name: string
  published_at: string
  html_url: string
  assets?: Array<{
    name: string
    size: number
    download_count: number
    browser_download_url: string
  }>
}

function mapRelease(release: RawRelease | null | undefined): GhRelease | null {
  if (!release) return null
  return {
    tag: release.tag_name,
    publishedAt: release.published_at,
    url: release.html_url,
    assets: (release.assets ?? []).map((asset) => ({
      name: asset.name,
      size: asset.size,
      downloads: asset.download_count ?? 0,
      url: asset.browser_download_url,
    })),
  }
}

export const githubSearchEnabled = true
export const hasSearchProxy = Boolean(API)

export async function searchRepos(query: string, signal?: AbortSignal): Promise<GhRepo[]> {
  const needle = query.trim()
  if (needle.length < 2) return []

  const cached = cacheGet<GhRepo[]>(`search:${needle.toLowerCase()}`)
  if (cached) return cached
  if (!API && !canRequest()) throw new Error('rate-limit')

  const url = API
    ? `${API}/search?q=${encodeURIComponent(needle)}`
    : `https://api.github.com/search/repositories?q=${encodeURIComponent(
        `${needle} in:name,description stars:>=5`,
      )}&sort=stars&order=desc&per_page=6`

  const response = await fetch(url, { signal, headers: headers() })
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new Error('rate-limit')
    }
    throw new Error(`github-${response.status}`)
  }

  const payload = await response.json()
  const items = (payload.items ?? payload.repositories ?? [])
    .map((item: RawRepo) => mapRepo(item))
    .slice(0, 6)
  for (const item of items) cacheSet(`meta:${item.full_name.toLowerCase()}`, item)
  cacheSet(`search:${needle.toLowerCase()}`, items)
  return items
}

export async function getRepoDetail(
  owner: string,
  name: string,
  signal?: AbortSignal,
): Promise<GhRepoDetail> {
  const key = `repo:${owner}/${name}`.toLowerCase()
  const cached = cacheGet<GhRepoDetail>(key)
  if (cached) return cached

  try {
    if (API) {
      const response = await fetch(`${API}/repo?full=${encodeURIComponent(`${owner}/${name}`)}`, {
        signal,
        headers: headers(),
      })
      if (!response.ok) {
        throw new Error(response.status === 403 || response.status === 429 ? 'rate-limit' : `github-${response.status}`)
      }
      const payload = (await response.json()) as {
        repo: RawRepo
        release: RawRelease | null
      }
      const detail = { repo: mapRepo(payload.repo), release: mapRelease(payload.release) }
      cacheSet(key, detail)
      return detail
    }

    const [repoResponse, releaseResponse] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${name}`, { signal, headers: headers() }),
      fetch(`https://api.github.com/repos/${owner}/${name}/releases/latest`, {
        signal,
        headers: headers(),
      }).catch(() => null),
    ])
    if (!repoResponse.ok) {
      throw new Error(
        repoResponse.status === 403 || repoResponse.status === 429
          ? 'rate-limit'
          : `github-${repoResponse.status}`,
      )
    }

    const repo = mapRepo((await repoResponse.json()) as RawRepo)
    let release: GhRelease | null = null
    if (releaseResponse?.ok) {
      release = mapRelease((await releaseResponse.json()) as RawRelease)
    }

    const detail = { repo, release }
    cacheSet(key, detail)
    return detail
  } catch (error) {
    if (signal?.aborted) throw error
    const meta = cacheGet<GhRepo>(`meta:${owner}/${name}`.toLowerCase())
    if (meta) return { repo: meta, release: null }
    throw error instanceof Error ? error : new Error('github')
  }
}

export function issueUrl(fullName: string): string {
  const title = `Add repo: ${fullName}`
  const body = `Repository: https://github.com/${fullName}\nWhy: good app for the index`
  return `https://github.com/R3G1ST/store-global/issues/new?title=${encodeURIComponent(
    title,
  )}&body=${encodeURIComponent(body)}&labels=add-repo`
}

/** Отправляет репозиторий в очередь. true — ушло в Worker, false — нужен Issue. */
export async function suggestRepo(fullName: string): Promise<boolean> {
  if (!API) return false
  const response = await fetch(`${API}/suggest`, {
    method: 'POST',
    headers: { ...headers(), 'content-type': 'application/json' },
    body: JSON.stringify({ repo: fullName }),
  })
  return response.ok
}
