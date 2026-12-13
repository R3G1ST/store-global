/**
 * R3 Index API — тонкий прокси к GitHub Search + очередь добавления репозиториев.
 *
 * Переменные и секреты:
 *   SITE_ORIGIN   — https://r3g1st.github.io
 *   GITHUB_REPO   — R3G1ST/store-global
 *   AUTO_INGEST   — "true" включает авто-добавление топ-2 результатов поиска
 *   GITHUB_TOKEN  — секрет; classic PAT со scope repo (repository_dispatch)
 *   CACHE         — KV namespace
 */

const API = 'https://api.github.com'
const DAY = 86_400_000

function cors(env) {
  return {
    'access-control-allow-origin': env.SITE_ORIGIN || '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, accept',
    'access-control-max-age': '86400',
  }
}

function json(data, status, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...cors(env) },
  })
}

async function github(path, env, init = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'user-agent': 'r3-index-api',
      ...(init.headers || {}),
    },
  })
}

async function rateLimit(env, ip) {
  const minute = Math.floor(Date.now() / 60_000)
  const key = `rl:${ip}:${minute}`
  const current = Number((await env.CACHE.get(key)) || 0)
  if (current >= 40) return false
  await env.CACHE.put(key, String(current + 1), { expirationTtl: 120 })
  return true
}

async function dispatch(repo, env) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return false

  const queued = await env.CACHE.get(`q:${repo.toLowerCase()}`)
  if (queued) return true

  const response = await github(`/repos/${env.GITHUB_REPO}/dispatches`, env, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event_type: 'add-repo', client_payload: { repo } }),
  })

  if (!response.ok) return false
  await env.CACHE.put(`q:${repo.toLowerCase()}`, new Date().toISOString(), {
    expirationTtl: 7 * DAY / 1000,
  })
  return true
}

async function autoIngest(items, env) {
  if (env.AUTO_INGEST !== 'true') return
  const day = new Date().toISOString().slice(0, 10)
  const key = `daily:${day}`
  let count = Number((await env.CACHE.get(key)) || 0)
  if (count >= 25) return

  for (const item of items.slice(0, 3)) {
    if (count >= 25) break
    if ((item.stargazers_count ?? 0) < 5) continue
    if (await dispatch(item.full_name, env)) count++
  }
  await env.CACHE.put(key, String(count), { expirationTtl: 2 * DAY / 1000 })
}

async function search(request, env) {
  const url = new URL(request.url)
  const q = (url.searchParams.get('q') || '').trim()
  if (q.length < 2) return json({ items: [] }, 200, env)

  const cacheKey = `s:${q.toLowerCase()}`
  const cached = await env.CACHE.get(cacheKey, 'json')
  if (cached) return json({ items: cached }, 200, env)

  const response = await github(
    `/search/repositories?q=${encodeURIComponent(`${q} in:name,description stars:>=5`)}&sort=stars&order=desc&per_page=6`,
    env,
  )
  if (!response.ok) {
    return json({ error: 'github', status: response.status }, response.status, env)
  }
  const payload = await response.json()
  const items = payload.items ?? []
  await env.CACHE.put(cacheKey, JSON.stringify(items), { expirationTtl: 600 })
  await autoIngest(items, env)
  return json({ items }, 200, env)
}

async function repoInfo(request, env) {
  const url = new URL(request.url)
  const full = (url.searchParams.get('full') || '').trim()
  if (!/^[\w.-]+\/[\w.-]+$/.test(full)) return json({ error: 'bad repo' }, 400, env)

  const [repoResponse, releaseResponse] = await Promise.all([
    github(`/repos/${full}`, env),
    github(`/repos/${full}/releases/latest`, env),
  ])
  if (!repoResponse.ok) return json({ error: 'not found' }, repoResponse.status, env)
  return json(
    {
      repo: await repoResponse.json(),
      release: releaseResponse.ok ? await releaseResponse.json() : null,
    },
    200,
    env,
  )
}

async function suggest(request, env) {
  let body
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad json' }, 400, env)
  }
  const repo = String(body?.repo ?? '').trim()
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return json({ error: 'bad repo' }, 400, env)

  const ok = await dispatch(repo, env)
  return json({ queued: ok }, ok ? 200 : 502, env)
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(env) })
    }

    const ip = request.headers.get('cf-connecting-ip') || 'anon'
    if (!(await rateLimit(env, ip))) {
      return json({ error: 'rate limit' }, 429, env)
    }

    const url = new URL(request.url)
    try {
      if (request.method === 'GET' && url.pathname === '/health') {
        return json({ ok: true }, 200, env)
      }
      if (request.method === 'GET' && url.pathname === '/search') {
        return await search(request, env)
      }
      if (request.method === 'GET' && url.pathname === '/repo') {
        return await repoInfo(request, env)
      }
      if (request.method === 'POST' && url.pathname === '/suggest') {
        return await suggest(request, env)
      }
    } catch (error) {
      return json({ error: String(error) }, 500, env)
    }

    return json({ error: 'not found' }, 404, env)
  },
}
