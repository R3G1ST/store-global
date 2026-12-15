#!/usr/bin/env node
/**
 * R3 Index — сборка каталога приложений из публичных релизов GitHub.
 *
 *   поиск репозиториев по topics (с нарезкой по звёздам)
 *   → обогащение через GraphQL (релиз, ассеты, лицензия)
 *   → фильтр «это приложение» по расширениям файлов
 *   → public/data/index.json + public/data/app/<slug>.json + data/feed.xml
 *
 * Запуск: CATALOG_TOKEN=... node scripts/sync.mjs
 * Без токена используется GITHUB_TOKEN / GH_TOKEN / `gh auth token`.
 */
import { mkdir, writeFile, readFile, readdir, rm, appendFile, access } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'

const ROOT = process.cwd()
const CONFIG = JSON.parse(await readFile(path.join(ROOT, 'catalog.config.json'), 'utf8'))
const OUT_DIR = path.join(ROOT, 'public/data')
const APP_DIR = path.join(OUT_DIR, 'app')
const DETAIL_DIR = path.join(OUT_DIR, 'detail')
const ICON_DIR = path.join(OUT_DIR, 'icons')
const BLOCKLIST_FILE = path.join(ROOT, 'blocklist.json')
const CURATED_FILE = path.join(ROOT, 'curated.json')
const STATE_DIR = path.join(ROOT, '.cache')
const DISCOVERY_FILE = path.join(STATE_DIR, 'discovered.json')
const NODES_FILE = path.join(STATE_DIR, 'nodes.jsonl')
const COVERAGE_FILE = path.join(STATE_DIR, 'coverage.json')
const STATS_STATE_FILE = path.join(STATE_DIR, 'stats-state.json')
const API = 'https://api.github.com'

const SEARCH_DELAY = 2200 // 30 запросов в минуту
const GRAPHQL_BATCH = Number(process.env.GRAPHQL_BATCH || 25)
const GRAPHQL_CONCURRENCY = Number(process.env.GRAPHQL_CONCURRENCY || 4)
const DISCOVERY_TTL = 6 * 60 * 60 * 1000
const ICON_STARS_MIN = Number(process.env.ICON_STARS_MIN || 300)
const ICON_CONCURRENCY = 6
const MAX_SEARCH_PAGES = 10 // GitHub отдаёт максимум 1000 результатов на запрос

const BASE_TOPICS = (process.env.TOPICS || CONFIG.topics.join(','))
  .split(',')
  .map((topic) => topic.trim())
  .filter(Boolean)
const STARS_OVERRIDE = process.env.STARS_MIN ? Number(process.env.STARS_MIN) : null
const STARS_MIN = STARS_OVERRIDE ?? Number(CONFIG.starsMin ?? 0)

const LEVELS =
  Array.isArray(CONFIG.levels) && CONFIG.levels.length > 0
    ? CONFIG.levels
    : [{ baseStars: CONFIG.starsMin ?? 0, extraScale: 1, extraMin: 0 }]

function readLevel() {
  try {
    const data = JSON.parse(readFileSync(COVERAGE_FILE, 'utf8'))
    return Math.max(0, Math.min(Number(data.level) || 0, LEVELS.length - 1))
  } catch {
    return 0
  }
}

const LEVEL_INDEX = readLevel()
const LEVEL = LEVELS[LEVEL_INDEX]
const TOPIC_SPECS = [
  ...BASE_TOPICS.map((topic) => ({
    topic,
    stars: STARS_OVERRIDE ?? Number(LEVEL.baseStars ?? CONFIG.starsMin ?? 0),
  })),
  ...(CONFIG.extraTopics ?? []).map((item) => ({
    topic: item.topic,
    stars:
      STARS_OVERRIDE ??
      Math.max(
        Number(LEVEL.extraMin ?? 0),
        Math.round(Number(item.stars ?? 0) * Number(LEVEL.extraScale ?? 1)),
      ),
  })),
].filter((item, index, list) => item.topic && list.findIndex((x) => x.topic === item.topic) === index)

const ENRICH_LIMIT = Number(process.env.ENRICH_LIMIT ?? CONFIG.enrichLimit ?? 1500)
const LANGUAGE_RATIO = Number(process.env.LANGUAGE_RATIO ?? CONFIG.minLatinCyrillicRatio ?? 0.7)
const HIDE_FOREIGN = CONFIG.hideForeign === true
const DELTA = process.env.DELTA === '1'

const PLATFORM_ORDER = ['macos', 'windows', 'linux', 'androidtv', 'android', 'ios']
const PLATFORM_LABEL = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  androidtv: 'Android TV',
  android: 'Android',
  ios: 'iOS',
}

const EXT_PLATFORM = {
  dmg: 'macos',
  pkg: 'macos',
  mpkg: 'macos',
  exe: 'windows',
  msi: 'windows',
  msix: 'windows',
  appimage: 'linux',
  deb: 'linux',
  rpm: 'linux',
  flatpak: 'linux',
  snap: 'linux',
  apk: 'android',
  aab: 'android',
  ipa: 'ios',
}

const ARCHIVE_EXT = /\.(zip|rar|7z|tar|tgz|tar\.gz|tar\.xz|tar\.bz2)$/i
const IGNORED_EXT = /\.(sha256|sha256sum|sha512|md5|sig|asc|txt|json|yml|yaml|toml|xml|blockmap|html)$/i

const CATEGORY_RULES = [
  ['games', ['game', 'games', 'gaming', 'emulator', 'emulation', 'game-engine', 'minecraft', 'puzzle', 'arcade']],
  ['streaming', ['streaming', 'iptv', 'media-server', 'plex', 'jellyfin', 'stremio', 'video-streaming']],
  ['security', ['security', 'vpn', 'proxy', 'privacy', 'password', 'password-manager', 'encryption', 'firewall', 'adblock', '2fa', 'pentest', 'zapret', 'dpi', 'dpi-bypass', 'dpi-bypassing', 'censorship-circumvention', 'unblock', 'unblocker', 'goodbyedpi', 'winws']],
  ['communication', ['communication', 'chat', 'messaging', 'email', 'mail', 'matrix', 'discord', 'telegram', 'slack', 'signal', 'irc', 'voip']],
  ['productivity', ['productivity', 'notes', 'note-taking', 'todo', 'task', 'calendar', 'office', 'markdown', 'wiki', 'project-management', 'time-tracking']],
  ['media', ['media', 'video', 'audio', 'music', 'player', 'video-player', 'music-player', 'movies', 'podcast', 'photo', 'image', 'gallery', 'camera']],
  ['utilities', ['utilities', 'utility', 'system', 'cleaner', 'monitor', 'file-manager', 'backup', 'sync', 'screenshot', 'clipboard', 'launcher']],
  ['tools', ['tools', 'tool', 'cli', 'developer-tools', 'devtools', 'terminal', 'editor', 'ide', 'git', 'automation', 'llm', 'ai', 'machine-learning', 'inference', 'agent', 'mcp']],
]

const CATEGORY_HINTS = [
  ['games', /\b(game|games|chess|emulator|minecraft|puzzle|arcade|pokemon|sudoku|solitaire|roguelike)\b/i],
  ['streaming', /\b(iptv|media server|streaming server|plex|jellyfin)\b/i],
  ['security', /(\bvpn\b|\bproxy\b|password manager|firewall|encrypt|authenticator|\b2fa\b|обход блокиров|блокировк|zapret|dpi[- ]?bypass|unblock)/i],
  ['communication', /\b(messenger|chat client|e-?mail client|\bchat\b|\bmail\b)\b/i],
  ['productivity', /\b(note[- ]taking|to-?do|task manager|calendar|planner|kanban)\b/i],
  ['media', /\b(video|audio|music|media|movie|photo) (player|editor|converter|library)\b/i],
  ['utilities', /\b(cleaner|cleanup|backup|monitor|clipboard|screenshot|launcher|converter|downloader|installer|updater)\b/i],
  ['tools', /\b(editor|terminal|shell|\bcli\b|code editor|debug|\bapi\b|\bmcp\b|\bagent\b|\bllm\b|docker|kubernetes|database)\b/i],
]

// ---------------------------------------------------------------- utilities

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function token() {
  for (const key of ['CATALOG_TOKEN', 'GITHUB_TOKEN', 'GH_TOKEN']) {
    if (process.env[key]) return process.env[key].trim()
  }
  try {
    return execSync('gh auth token', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

const TOKEN = token()
if (!TOKEN) {
  console.error('Нет GitHub-токена. Задай CATALOG_TOKEN или GITHUB_TOKEN.')
  process.exit(1)
}

const headers = {
  accept: 'application/vnd.github+json',
  'user-agent': 'r3-index-sync',
  'x-github-api-version': '2022-11-28',
  authorization: `Bearer ${TOKEN}`,
}

async function api(pathname, options = {}) {
  const url = pathname.startsWith('http') ? pathname : API + pathname
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await fetch(url, { ...options, headers: { ...headers, ...options.headers } })
    if (response.ok) return response
    if (response.status === 404) return null
    if (response.status === 403 || response.status === 429) {
      const retryAfter = Number(response.headers.get('retry-after') || 0) * 1000
      const reset = Number(response.headers.get('x-ratelimit-reset') || 0) * 1000
      const fallback = 10_000 * 2 ** attempt
      const wait = Math.max(
        10_000,
        Math.min(
          retryAfter || (reset > Date.now() ? reset - Date.now() + 2_000 : fallback),
          30 * 60_000,
        ),
      )
      console.warn(`  GitHub API ${response.status}, ждём ${Math.round(wait / 1000)} с`)
      await sleep(wait)
      continue
    }
    if (response.status >= 500 && attempt < 3) {
      const wait = 3_000 * (attempt + 1)
      console.warn(`  GitHub API ${response.status}, повтор через ${wait / 1000} с`)
      await sleep(wait)
      continue
    }
    const body = await response.text().catch(() => '')
    throw new Error(`GitHub API ${response.status} ${pathname}: ${body.slice(0, 300)}`)
  }
  throw new Error(`GitHub API не ответил: ${pathname}`)
}

async function apiJson(pathname) {
  const response = await api(pathname)
  if (!response) return null
  return response.json()
}

// ------------------------------------------------------------------ search

let lastSearch = 0

async function search(query, page = 1) {
  const sinceLast = Date.now() - lastSearch
  if (sinceLast < SEARCH_DELAY) await sleep(SEARCH_DELAY - sinceLast)
  lastSearch = Date.now()

  const params = new URLSearchParams({
    q: query,
    per_page: '100',
    page: String(page),
    sort: 'updated',
    order: 'desc',
  })
  const data = await apiJson(`/search/repositories?${params}`)
  if (!data) return { total: 0, items: [] }
  return { total: data.total_count ?? 0, items: data.items ?? [] }
}

async function searchCount(query) {
  const sinceLast = Date.now() - lastSearch
  if (sinceLast < SEARCH_DELAY) await sleep(SEARCH_DELAY - sinceLast)
  lastSearch = Date.now()

  const params = new URLSearchParams({ q: query, per_page: '1' })
  const data = await apiJson(`/search/repositories?${params}`)
  return data?.total_count ?? 0
}

function starsQuery(topic, lo, hi) {
  const stars = hi === null ? `stars:>=${lo}` : lo === hi ? `stars:${lo}` : `stars:${lo}..${hi}`
  return `topic:${topic} ${stars} fork:false archived:false mirror:false`
}

function splitStars(lo, hi) {
  if (hi === null) {
    const mid = Math.max(lo + 1, Math.ceil(lo * 3))
    return [
      [lo, mid],
      [mid + 1, null],
    ]
  }
  if (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    return [
      [lo, mid],
      [mid + 1, hi],
    ]
  }
  return null
}

async function collectRange(topic, lo, hi, found, stats) {
  const query = starsQuery(topic, lo, hi)
  const total = await searchCount(query)
  if (total === 0) return

  if (total > MAX_SEARCH_PAGES * 100) {
    const parts = splitStars(lo, hi)
    if (!parts) {
      stats.truncated.push({ query, total })
      console.warn(`  ! ${query}: ${total} результатов, срез не делится — берём 1000`)
      await collectPages(query, total, found, stats)
      return
    }
    for (const [a, b] of parts) await collectRange(topic, a, b, found, stats)
    return
  }

  await collectPages(query, total, found, stats)
}

async function collectPages(query, total, found, stats) {
  const pages = Math.min(MAX_SEARCH_PAGES, Math.ceil(total / 100))
  for (let page = 1; page <= pages; page++) {
    const { items } = await search(query, page)
    for (const repo of items) {
      if (!repo || repo.archived || repo.fork) continue
      if (!found.has(repo.full_name)) {
        found.set(repo.full_name, repo)
        stats.discovered++
      }
    }
    if (items.length < 100) break
  }
}

function discoveryKey() {
  const key = { topics: TOPIC_SPECS }
  if (LEVEL_INDEX > 0) key.level = LEVEL_INDEX
  return JSON.stringify(key)
}

function cacheRepo(repo) {
  return {
    full_name: repo.full_name,
    node_id: repo.node_id,
    pushed_at: repo.pushed_at,
    stargazers_count: repo.stargazers_count,
  }
}

async function saveDiscovery(repos, fullAt) {
  await mkdir(STATE_DIR, { recursive: true })
  await writeFile(
    DISCOVERY_FILE,
    JSON.stringify({
      at: new Date().toISOString(),
      fullAt,
      key: discoveryKey(),
      repos,
    }),
  )
}

async function loadCurated() {
  try {
    const data = JSON.parse(await readFile(CURATED_FILE, 'utf8'))
    return (data.repos ?? [])
      .map((repo) => String(repo).trim())
      .filter((repo) => /^[\w.-]+\/[\w.-]+$/.test(repo))
  } catch {
    return []
  }
}

async function fullDiscover() {
  const stats = { discovered: 0, truncated: [] }
  const found = new Map()

  for (const spec of TOPIC_SPECS) {
    const started = Date.now()
    const before = found.size
    await collectRange(spec.topic, Math.max(0, spec.stars), null, found, stats)
    console.log(
      `  topic:${spec.topic} (≥${spec.stars}) — добавлено ${found.size - before}, всего ${
        found.size
      } (${Math.round((Date.now() - started) / 1000)} с)`,
    )
  }

  return [...found.values()].map(cacheRepo)
}

async function incrementalDiscover(cached) {
  const since = new Date(Date.parse(cached.at) - 20 * 60_000)
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
  const map = new Map(cached.repos.map((repo) => [repo.full_name, repo]))
  let added = 0
  let updated = 0

  for (const spec of TOPIC_SPECS) {
    const started = Date.now()
    const query = `topic:${spec.topic} stars:>=${Math.max(
      0,
      spec.stars,
    )} fork:false archived:false mirror:false pushed:>=${since}`
    const total = await searchCount(query)
    if (total > MAX_SEARCH_PAGES * 100) {
      throw new Error(`слишком много изменений: ${total}`)
    }

    const stats = { discovered: 0, truncated: [] }
    const found = new Map()
    if (total > 0) await collectPages(query, total, found, stats)

    for (const repo of found.values()) {
      if (map.has(repo.full_name)) updated++
      else added++
      map.set(repo.full_name, cacheRepo(repo))
    }

    console.log(
      `  topic:${spec.topic} — обновлено ${found.size}, всего ${map.size} (${Math.round(
        (Date.now() - started) / 1000,
      )} с)`,
    )
  }

  return { repos: [...map.values()], added, updated, since }
}

async function discover() {
  const key = discoveryKey()
  let cached = null
  try {
    cached = JSON.parse(await readFile(DISCOVERY_FILE, 'utf8'))
  } catch {
    /* кэша ещё нет */
  }

  if (cached && process.env.CACHED_DISCOVERY === '1') {
    console.log(`  принудительно из кэша: ${cached.repos.length} репозиториев`)
    return cached.repos
  }

  const now = Date.now()
  if (cached && cached.key === key && !process.env.FULL_SYNC) {
    const age = now - Date.parse(cached.at)
    if (!DELTA && age >= 0 && age < DISCOVERY_TTL) {
      console.log(
        `  кэш поиска: ${cached.repos.length} репозиториев, ${Math.round(age / 60_000)} мин назад`,
      )
      return cached.repos
    }

    const fullAt = Date.parse(cached.fullAt || cached.at)
    if (now - fullAt < 7 * 86_400_000) {
      try {
        const result = await incrementalDiscover(cached)
        await saveDiscovery(result.repos, new Date(fullAt).toISOString())
        console.log(
          `  инкрементальный поиск с ${result.since}: +${result.added}, обновлено ${result.updated}`,
        )
        return result.repos
      } catch (error) {
        console.warn(`  инкрементальный поиск не удался: ${error.message}. Полный поиск.`)
      }
    }
  }

  console.log('  полный поиск по topics…')
  const repos = await fullDiscover()
  await saveDiscovery(repos, new Date().toISOString())
  return repos
}

// --------------------------------------------------------------- enrichment

const GRAPHQL_QUERY = `
query($ids: [ID!]!) {
  rateLimit { limit remaining resetAt }
  nodes(ids: $ids) {
    ... on Repository {
      nameWithOwner
      url
      description
      homepageUrl
      stargazerCount
      isArchived
      licenseInfo { spdxId }
      repositoryTopics(first: 8) { nodes { topic { name } } }
      latestRelease {
        tagName
        publishedAt
        isPrerelease
        url
        description
        releaseAssets(first: 15) {
          nodes { name size downloadCount }
        }
      }
      releases(last: 3) {
        nodes { tagName publishedAt isPrerelease url }
      }
    }
  }
}`

function chunks(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

async function loadNodes() {
  const map = new Map()
  try {
    const raw = await readFile(NODES_FILE, 'utf8')
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue
      try {
        const item = JSON.parse(line)
        map.set(item.n, { pushedAt: item.p, node: item.d ?? null })
      } catch {
        /* битая строка — пропускаем */
      }
    }
  } catch {
    /* кэша ещё нет */
  }
  return map
}

let appendChain = Promise.resolve()

function appendNodes(lines) {
  const text = lines.map((line) => `${JSON.stringify(line)}\n`).join('')
  appendChain = appendChain.then(() => appendFile(NODES_FILE, text))
  return appendChain
}

async function enrichBatch(batch, stats) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await api('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: GRAPHQL_QUERY,
        variables: { ids: batch.map((repo) => repo.node_id) },
      }),
    })
    let payload
    try {
      payload = await response.json()
    } catch (error) {
      if (attempt < 3) {
        console.warn(`  GraphQL: пустой ответ, повтор через 3 с`)
        await sleep(3_000)
        continue
      }
      throw error
    }
    const errors = payload.errors ?? []

    const rateLimited = errors.some((error) =>
      /rate limit/i.test(`${error.type ?? ''} ${error.message ?? ''}`),
    )
    if (rateLimited) {
      const resetAt = Date.parse(payload.data?.rateLimit?.resetAt ?? '')
      const wait = Number.isFinite(resetAt)
        ? Math.max(10_000, Math.min(resetAt - Date.now() + 5_000, 30 * 60_000))
        : 60_000
      console.warn(`  GraphQL: лимит, ждём ${Math.round(wait / 1000)} с`)
      await sleep(wait)
      continue
    }

    const fatal = errors.filter((error) => error.type !== 'NOT_FOUND')
    if (fatal.length) throw new Error(`GraphQL: ${JSON.stringify(fatal).slice(0, 400)}`)

    const nodes = payload.data?.nodes ?? []
    const lines = batch.map((repo, i) => ({
      n: repo.full_name,
      p: repo.pushed_at,
      d: nodes[i] && !nodes[i].isArchived ? nodes[i] : null,
    }))
    await appendNodes(lines)
    stats.enriched += batch.length
    return
  }
  throw new Error('GraphQL: батч не получен после повторов')
}

async function processBatch(batch, stats) {
  try {
    await enrichBatch(batch, stats)
    return
  } catch (error) {
    if (batch.length > 1) {
      const mid = Math.ceil(batch.length / 2)
      await processBatch(batch.slice(0, mid), stats)
      await processBatch(batch.slice(mid), stats)
      return
    }
    stats.failed = (stats.failed ?? 0) + 1
    console.warn(`  репозиторий пропущен: ${batch[0].full_name} (${String(error.message).slice(0, 80)})`)
    await appendNodes([{ n: batch[0].full_name, p: batch[0].pushed_at, d: null }])
  }
}

async function enrichRepos(repos, stats) {
  const batches = chunks(repos, GRAPHQL_BATCH)
  let cursor = 0
  let done = 0

  async function worker() {
    while (cursor < batches.length) {
      const batch = batches[cursor++]
      await processBatch(batch, stats)
      done += batch.length
      if (done % 500 < GRAPHQL_BATCH || done === repos.length) {
        process.stdout.write(`  обогащено ${done}/${repos.length}\n`)
      }
    }
  }

  const workers = Math.min(GRAPHQL_CONCURRENCY, batches.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
  await appendChain
}

// ------------------------------------------------------------------ language

function languageRatio(text) {
  const letters = String(text ?? '').match(/\p{L}/gu) ?? []
  if (letters.length === 0) return 1
  const allowed = String(text).match(/[A-Za-z\u0400-\u04FF]/g) ?? []
  return allowed.length / letters.length
}

function detectLanguage(name, description) {
  const text = `${name ?? ''} ${description ?? ''}`
  const letters = text.match(/\p{L}/gu) ?? []
  if (letters.length === 0) return 'en'
  const cyrillic = (text.match(/[\u0400-\u04FF]/g) ?? []).length
  if (cyrillic / letters.length >= 0.5) return 'ru'
  if (languageRatio(text) >= LANGUAGE_RATIO) return 'en'
  return 'other'
}

// ------------------------------------------------------------- entry builder

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanNotes(value) {
  return String(value ?? '')
    .replace(/\r/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function truncate(text, max) {
  const value = String(text ?? '').trim()
  if (value.length <= max) return value
  const cut = value.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${space > max * 0.6 ? cut.slice(0, space) : cut}`.trimEnd() + '…'
}

function prettifyNamePart(value) {
  const base = String(value ?? '').replace(/\.git$/i, '')
  const spaced = base
    .replace(/[-_.]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
  if (!spaced) return ''
  const capitalized = spaced.charAt(0).toUpperCase() + spaced.slice(1)
  if (/[A-Z]/.test(base)) return capitalized
  return spaced.replace(/(^|\s)(\p{Ll})/gu, (_, space, letter) => space + letter.toUpperCase())
}

const GENERIC_NAMES = /^(releases?|downloads?|latest|build|builds|binaries|dist|desktop|app|gui|client|server|tool|tools)$/i

function cleanRepoName(value) {
  return String(value ?? '')
    .replace(/[-_.](on[-_.])?releases?$/i, '')
    .replace(/[-_.](downloads?|binaries|builds?|dist|nightly)$/i, '')
}

function prettyName(repository) {
  const [owner, name] = String(repository).split('/')
  const display = prettifyNamePart(cleanRepoName(name))
  if (display && !GENERIC_NAMES.test(display)) return display

  const ownerDisplay = prettifyNamePart(owner)
  if (ownerDisplay && !GENERIC_NAMES.test(ownerDisplay)) return ownerDisplay
  return display || ownerDisplay || repository
}

function versionFromTag(tag) {
  const value = String(tag ?? '').trim()
  if (!value) return '—'
  const match = value.match(/v(\d[^/]*)$/i)
  if (match) return match[1]
  return value.replace(/^[vV]/, '')
}

function shardFor(slug) {
  let hash = 2166136261
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 2)
}

function makeSlug(fullName) {
  return fullName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
}

function assetExtension(name) {
  const lower = name.toLowerCase()
  if (lower.endsWith('.tar.gz')) return 'tar.gz'
  if (lower.endsWith('.tar.xz')) return 'tar.xz'
  if (lower.endsWith('.tar.bz2')) return 'tar.bz2'
  if (lower.endsWith('.appimage')) return 'appimage'
  const dot = lower.lastIndexOf('.')
  return dot >= 0 ? lower.slice(dot + 1) : ''
}

function detectArch(name) {
  const lower = name.toLowerCase()
  if (/(arm64|aarch64|apple[._-]?silicon)/.test(lower)) return 'arm64'
  if (/(x64|x86[_-]64|amd64)/.test(lower)) return 'x64'
  if (/(x86|i386|ia32|32[_-]?bit)/.test(lower)) return 'x86'
  if (/universal/.test(lower)) return 'universal'
  return null
}

function platformForAsset(name, topics, context = '') {
  const ext = assetExtension(name)
  if (!ext) return null
  if (IGNORED_EXT.test(name)) return null

  if (ext in EXT_PLATFORM) {
    const platform = EXT_PLATFORM[ext]
    if (platform === 'android' && topics.some((t) => /android[-_]?tv|google[-_]?tv|^tv$/.test(t))) {
      return 'androidtv'
    }
    return platform
  }

  if (ARCHIVE_EXT.test(name)) {
    const lower = name.toLowerCase()
    if (/(mac|macos|osx|darwin)/.test(lower)) return 'macos'
    if (/(win|windows)/.test(lower)) return 'windows'
    if (/linux/.test(lower)) return 'linux'
    if (/android/.test(lower)) return 'android'
    if (/ios|iphone|ipad/.test(lower)) return 'ios'

    // Архив без платформы в имени: смотрим темы и описание репозитория.
    const text = `${topics.join(' ')} ${context}`.toLowerCase()
    if (/\b(win|win32|win64|windows?|windivert)\b/.test(text)) return 'windows'
    if (/\b(android|apk)\b/.test(text)) return 'android'
    if (/\b(ios|iphone|ipad)\b/.test(text)) return 'ios'
    if (/\b(mac|macos|osx|darwin)\b/.test(text)) return 'macos'
    if (/\b(linux|openwrt|ubuntu|debian|fedora|arch|appimage)\b/.test(text)) return 'linux'
  }

  return null
}

function categoryFor(topics, description, name) {
  const set = new Set(topics.map((topic) => topic.toLowerCase()))
  for (const [category, keys] of CATEGORY_RULES) {
    if (keys.some((key) => set.has(key))) return category
  }
  const text = `${name ?? ''} ${description ?? ''}`
  for (const [category, pattern] of CATEGORY_HINTS) {
    if (pattern.test(text)) return category
  }
  return 'apps'
}

const EXT_PRIORITY = {
  dmg: 0, pkg: 1, mpkg: 1,
  exe: 0, msi: 1, msix: 1,
  appimage: 0, deb: 1, rpm: 2, flatpak: 2, snap: 3,
  apk: 0, aab: 1, ipa: 0,
}

const ARCH_PRIORITY = { universal: 0, arm64: 1, x64: 2, x86: 3, null: 4 }

function sortAssets(list) {
  return list.sort((a, b) => {
    const ext = (EXT_PRIORITY[a.ext] ?? 9) - (EXT_PRIORITY[b.ext] ?? 9)
    if (ext !== 0) return ext
    const arch = (ARCH_PRIORITY[a.arch ?? 'null'] ?? 4) - (ARCH_PRIORITY[b.arch ?? 'null'] ?? 4)
    if (arch !== 0) return arch
    return b.downloads - a.downloads
  })
}

function buildAssets(node, topics, context = '', fallbackPlatform = null) {
  const release = node.latestRelease
  if (!release || release.isPrerelease) return null

  const assets = {}
  for (const asset of release.releaseAssets?.nodes ?? []) {
    if (!asset?.name || !asset.size) continue
    let platform = platformForAsset(asset.name, topics, context)
    if (!platform && fallbackPlatform && ARCHIVE_EXT.test(asset.name)) {
      platform = fallbackPlatform
    }
    if (!platform) continue
    if (!assets[platform]) assets[platform] = []
    assets[platform].push({
      name: asset.name,
      url: `${node.url}/releases/download/${release.tagName}/${encodeURIComponent(asset.name)}`,
      size: asset.size,
      downloads: asset.downloadCount ?? 0,
      ext: assetExtension(asset.name),
      arch: detectArch(asset.name),
    })
  }

  for (const platform of Object.keys(assets)) sortAssets(assets[platform])

  const platforms = PLATFORM_ORDER.filter((platform) => assets[platform]?.length)
  if (platforms.length === 0) return null

  const files = platforms.reduce((sum, platform) => sum + assets[platform].length, 0)
  const downloads = platforms.reduce(
    (sum, platform) => sum + assets[platform].reduce((n, asset) => n + asset.downloads, 0),
    0,
  )

  return { assets, platforms, files, downloads, release }
}

function buildEntry(node, repo, previous, options = {}) {
  const fullName = node.nameWithOwner
  const topics = (node.repositoryTopics?.nodes ?? []).map(({ topic }) => topic.name).filter(Boolean)
  const context = `${node.description ?? ''} ${topics.join(' ')}`
  const assetsInfo = buildAssets(node, topics, context, options.fallbackPlatform ?? null)
  if (!assetsInfo) return null

  const { assets, platforms, files, downloads, release } = assetsInfo
  const description = cleanText(node.description)
  const tagline = truncate(description, 160)
  const version = versionFromTag(release.tagName)
  const slug = makeSlug(fullName)
  const name = prettyName(fullName)

  const history = [...(node.releases?.nodes ?? [])]
    .reverse()
    .map((item) => ({
      version: versionFromTag(item.tagName),
      tag: item.tagName ?? '',
      publishedAt: item.publishedAt,
      url: item.url,
      prerelease: Boolean(item.isPrerelease),
    }))

  return {
    slug,
    repo: fullName,
    name,
    tagline:
      tagline ||
      description ||
      `Приложение для ${platforms.map((platform) => PLATFORM_LABEL[platform]).join(', ')}`,
    category: categoryFor(topics, description, name),
    icon: previous?.icon ?? null,
    topics,
    homepage: node.homepageUrl || null,
    license:
      node.licenseInfo?.spdxId && node.licenseInfo.spdxId !== 'NOASSERTION'
        ? node.licenseInfo.spdxId
        : null,
    stars: node.stargazerCount ?? repo?.stargazers_count ?? 0,
    version,
    tag: release.tagName ?? '',
    prerelease: Boolean(release.isPrerelease),
    publishedAt: release.publishedAt,
    pushedAt: repo?.pushed_at ?? release.publishedAt,
    downloads,
    files,
    platforms,
    repoUrl: `https://github.com/${fullName}`,
    releasesUrl: `https://github.com/${fullName}/releases`,
    description,
    screenshots: previous?.screenshots ?? [],
    notes: truncate(cleanNotes(release.description ?? ''), 4000),
    assets,
    history,
  }
}

async function buildCuratedEntry(node, repo) {
  const releases = await apiJson(`/repos/${repo.full_name}/releases?per_page=15`)
  if (!Array.isArray(releases) || releases.length === 0) return null

  const nodes = releases
    .filter((release) => !release.prerelease)
    .map((release) => ({
      tagName: release.tag_name,
      publishedAt: release.published_at,
      isPrerelease: Boolean(release.prerelease),
      url: release.html_url,
      description: release.body,
      releaseAssets: {
        nodes: (release.assets ?? []).map((asset) => ({
          name: asset.name,
          size: asset.size,
          downloadCount: asset.download_count ?? 0,
        })),
      },
    }))

  const synthetic = { ...node, releases: { nodes: nodes.slice(0, 3) } }
  for (const release of nodes) {
    const entry = buildEntry({ ...synthetic, latestRelease: release }, repo, undefined, {
      fallbackPlatform: 'windows',
    })
    if (entry) return entry
  }
  return null
}

// ------------------------------------------------------------------- output

function slim(entry) {
  return {
    slug: entry.slug,
    repo: entry.repo,
    name: entry.name,
    tagline: entry.tagline,
    category: entry.category,
    lang: entry.lang ?? 'en',
    icon: entry.icon,
    topics: entry.topics.slice(0, 6),
    license: entry.license,
    stars: entry.stars,
    version: entry.version,
    prerelease: entry.prerelease,
    publishedAt: entry.publishedAt,
    downloads: entry.downloads,
    files: entry.files,
    platforms: entry.platforms,
  }
}


function rss(items) {
  const esc = (value) =>
    String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&apos;')

  const site = CONFIG.siteUrl.replace(/\/+$/, '')
  const rows = items
    .slice(0, 100)
    .map((app) => {
      const link = `${site}/app/${app.slug}/`
      return `    <item>
      <title>${esc(app.name)} — v${esc(app.version)}</title>
      <link>${esc(link)}</link>
      <guid>${esc(link)}</guid>
      <pubDate>${new Date(app.publishedAt).toUTCString()}</pubDate>
      <category>${esc(app.category)}</category>
      <description>${esc(app.tagline)}</description>
    </item>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(CONFIG.name)} — новые приложения</title>
    <link>${esc(site)}/</link>
    <description>${esc(CONFIG.tagline)}</description>
    <language>ru</language>
${rows}
  </channel>
</rss>
`
}

const ownerIcons = new Map()

async function ensureOwnerIcon(owner) {
  if (ownerIcons.has(owner)) return ownerIcons.get(owner)

  const filename = `owner-${makeSlug(owner)}.webp`
  const file = path.join(ICON_DIR, filename)
  const rel = `data/icons/${filename}`

  try {
    await access(file)
    ownerIcons.set(owner, rel)
    return rel
  } catch {
    /* скачаем */
  }

  try {
    const response = await fetch(`https://github.com/${owner}.png?size=192`, {
      redirect: 'follow',
      headers: { 'user-agent': 'r3-index-sync' },
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const buffer = Buffer.from(await response.arrayBuffer())
    const webp = await sharp(buffer)
      .resize(96, 96, { fit: 'cover' })
      .webp({ quality: 82 })
      .toBuffer()
    await mkdir(ICON_DIR, { recursive: true })
    await writeFile(file, webp)
    ownerIcons.set(owner, rel)
    return rel
  } catch (error) {
    ownerIcons.set(owner, null)
    return null
  }
}

async function applyIcons(entries) {
  const owners = new Set()
  for (const entry of entries) {
    if (entry.stars >= ICON_STARS_MIN) owners.add(entry.repo.split('/')[0])
  }

  const list = [...owners]
  let cursor = 0
  let failed = 0

  async function worker() {
    while (cursor < list.length) {
      const owner = list[cursor++]
      const icon = await ensureOwnerIcon(owner)
      if (!icon) failed++
    }
  }

  await Promise.all(Array.from({ length: Math.min(ICON_CONCURRENCY, list.length) }, () => worker()))

  for (const entry of entries) {
    const icon = entry.stars >= ICON_STARS_MIN
      ? ownerIcons.get(entry.repo.split('/')[0]) ?? null
      : null
    entry.icon = icon
  }

  return { total: list.length, failed }
}

async function cleanupIcons(entries) {
  try {
    const keep = new Set(
      entries
        .filter((entry) => entry.icon)
        .map((entry) => path.basename(entry.icon)),
    )
    for (const filename of await readdir(ICON_DIR)) {
      if (!keep.has(filename)) await rm(path.join(ICON_DIR, filename), { force: true })
    }
  } catch {
    /* папки ещё нет */
  }
}

function dedupeKey(repo) {
  const [owner, name] = String(repo).toLowerCase().split('/')
  return `${owner}/${String(name ?? '').replace(
    /[-_.](releases?|downloads?|binaries|builds?|app|desktop|gui|client)$/,
    '',
  )}`
}

function dedupeEntries(entries) {
  const map = new Map()
  for (const entry of entries) {
    const key = dedupeKey(entry.repo)
    const prev = map.get(key)
    if (
      !prev ||
      entry.stars > prev.stars ||
      (entry.stars === prev.stars && entry.publishedAt > prev.publishedAt)
    ) {
      map.set(key, entry)
    }
  }
  return [...map.values()]
}

async function writeOutput(entries, generatedAt, hash, curated = new Set()) {
  await rm(DETAIL_DIR, { recursive: true, force: true })
  await rm(APP_DIR, { recursive: true, force: true })
  await mkdir(DETAIL_DIR, { recursive: true })

  const sorted = [...entries].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  )
  const maxApps = Math.max(1, Number(CONFIG.maxApps) || 50000)
  const isCurated = (entry) => curated.has(entry.repo.toLowerCase())
  const forced = sorted.filter(isCurated)
  const regular = sorted.filter((entry) => !isCurated(entry))
  const capped = [...forced, ...regular.slice(0, Math.max(0, maxApps - forced.length))].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  )
  const index = {
    generatedAt,
    owner: CONFIG.owner,
    total: capped.length,
    hash,
    apps: capped.map(slim),
  }

  const shards = new Map()
  for (const entry of capped) {
    const shard = shardFor(entry.slug)
    if (!shards.has(shard)) shards.set(shard, {})
    shards.get(shard)[entry.slug] = entry
  }

  for (const [shard, data] of shards) {
    await writeFile(path.join(DETAIL_DIR, `${shard}.json`), JSON.stringify(data))
  }

  await writeFile(path.join(OUT_DIR, 'index.json'), JSON.stringify(index))
  await writeFile(path.join(OUT_DIR, 'feed.xml'), rss(capped))

  return capped.length
}

function hashEntries(list) {
  const sorted = [...list]
    .sort((a, b) => a.slug.localeCompare(b.slug))
    .map(({ pushedAt, ...rest }) => rest)
  return crypto.createHash('sha256').update(JSON.stringify(sorted)).digest('hex')
}

async function setOutput(key, value) {
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
  }
}

// --------------------------------------------------------------------- main

async function main() {
  const started = Date.now()
  await mkdir(STATE_DIR, { recursive: true })

  let blocked = new Set()
  try {
    const blocklist = JSON.parse(await readFile(BLOCKLIST_FILE, 'utf8'))
    blocked = new Set((blocklist.repos ?? []).map((repo) => String(repo).toLowerCase()))
  } catch {
    /* блоклиста нет */
  }

  console.log('Поиск репозиториев…')
  const repos = await discover()
  const unique = new Map(repos.map((repo) => [repo.full_name, repo]))
  const list = [...unique.values()].filter((repo) => !blocked.has(repo.full_name.toLowerCase()))
  console.log(`Найдено репозиториев: ${list.length}${blocked.size ? ` (заблокировано: ${blocked.size})` : ''}`)

  const curatedNames = await loadCurated()
  const curated = new Set(curatedNames.map((repo) => repo.toLowerCase()))
  const known = new Set(list.map((repo) => repo.full_name.toLowerCase()))
  let curatedAdded = 0
  for (const name of curatedNames) {
    const key = name.toLowerCase()
    if (known.has(key) || blocked.has(key)) continue
    const repo = await apiJson(`/repos/${name}`)
    if (!repo || repo.archived) continue
    list.push(cacheRepo(repo))
    known.add(key)
    curatedAdded++
  }
  if (curatedNames.length > 0) {
    console.log(`Курируемых репозиториев: ${curatedNames.length}, добавлено новых: ${curatedAdded}`)
  }

  const cache = await loadNodes()
  const pending = list.filter((repo) => cache.get(repo.full_name)?.pushedAt !== repo.pushed_at)
  const toEnrich =
    ENRICH_LIMIT > 0
      ? [...pending]
          .sort((a, b) => (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0))
          .slice(0, ENRICH_LIMIT)
      : pending
  console.log(
    `Уровень охвата: ${LEVEL_INDEX + 1}/${LEVELS.length}; в кэше: ${list.length - pending.length}, ждут обогащения: ${
      pending.length
    }, за этот запуск: ${toEnrich.length}`,
  )

  const stats = { enriched: 0, failed: 0, languageFiltered: 0 }
  if (toEnrich.length > 0) {
    await enrichRepos(toEnrich, stats)
  }

  const freshCache = await loadNodes()
  const missing = list.filter((repo) => {
    const cached = freshCache.get(repo.full_name)
    return !cached || cached.pushedAt !== repo.pushed_at
  })

  let nextLevel = null
  if (missing.length === 0 && LEVEL_INDEX < LEVELS.length - 1) {
    nextLevel = LEVEL_INDEX + 1
    await mkdir(STATE_DIR, { recursive: true })
    await writeFile(
      COVERAGE_FILE,
      JSON.stringify({ level: nextLevel, at: new Date().toISOString() }),
    )
    console.log(`Охват уровня ${LEVEL_INDEX + 1} обработан полностью → следующий запуск возьмёт уровень ${nextLevel + 1}`)
  } else if (missing.length > 0) {
    console.log(`Осталось обогатить: ${missing.length}`)
  }

  const entries = []
  const seen = new Set()

  for (const repo of list) {
    const cached = freshCache.get(repo.full_name)
    // Если репозиторий изменился, но свежий ответ не пришёл, показываем прошлую
    // версию — лучше, чем временно убрать приложение из каталога.
    if (!cached || !cached.node) continue
    let entry = buildEntry(cached.node, repo)
    if (!entry && curated.has(repo.full_name.toLowerCase())) {
      entry = await buildCuratedEntry(cached.node, repo)
    }
    if (!entry || seen.has(entry.slug)) continue
    entry.lang = detectLanguage(entry.name, entry.description)
    if (HIDE_FOREIGN && entry.lang === 'other') {
      stats.languageFiltered++
      continue
    }
    entries.push(entry)
    seen.add(entry.slug)
  }

  const uniqueEntries = dedupeEntries(entries)
  const iconStats = await applyIcons(uniqueEntries)

  let oldHash = null
  let oldSlugs = new Set()
  try {
    const oldIndex = JSON.parse(await readFile(path.join(OUT_DIR, 'index.json'), 'utf8'))
    oldHash = oldIndex.hash ?? null
    oldSlugs = new Set((oldIndex.apps ?? []).map((app) => app.slug))
  } catch {
    /* каталога ещё нет */
  }

  const newHash = hashEntries(uniqueEntries)
  const changed = newHash !== oldHash
  const generatedAt = new Date().toISOString()
  let total = uniqueEntries.length

  if (changed) {
    total = await writeOutput(uniqueEntries, generatedAt, newHash, curated)
    await cleanupIcons(uniqueEntries)
  } else {
    console.log('Изменений в каталоге нет — сборка не требуется')
  }

  await setOutput('changed', changed ? 'true' : 'false')

  // ---- статистика для админки
  let statsState = { history: [], seen: {} }
  try {
    statsState = { ...statsState, ...JSON.parse(await readFile(STATS_STATE_FILE, 'utf8')) }
  } catch {
    /* первый запуск */
  }

  const nowMs = Date.now()
  const currentSlugs = new Set(uniqueEntries.map((entry) => entry.slug))
  for (const entry of uniqueEntries) {
    if (!statsState.seen[entry.slug]) statsState.seen[entry.slug] = new Date(nowMs).toISOString()
  }
  for (const slug of Object.keys(statsState.seen)) {
    if (!currentSlugs.has(slug)) delete statsState.seen[slug]
  }

  const DAY_MS = 86_400_000
  const seenValues = Object.values(statsState.seen)
  const added24h = seenValues.filter((iso) => nowMs - Date.parse(iso) < DAY_MS).length
  const added7d = seenValues.filter((iso) => nowMs - Date.parse(iso) < 7 * DAY_MS).length

  const newApps = uniqueEntries
    .filter((entry) => !oldSlugs.has(entry.slug))
    .sort((a, b) => b.stars - a.stars)
    .slice(0, 30)
    .map((entry) => ({
      slug: entry.slug,
      repo: entry.repo,
      name: entry.name,
      stars: entry.stars,
      lang: entry.lang ?? 'en',
      platforms: entry.platforms,
    }))

  const categories = {}
  const platforms = {}
  const languages = { ru: 0, en: 0, other: 0 }
  let files = 0
  let licensed = 0
  let icons = 0
  for (const entry of uniqueEntries) {
    categories[entry.category] = (categories[entry.category] ?? 0) + 1
    for (const platform of entry.platforms) platforms[platform] = (platforms[platform] ?? 0) + 1
    const lang = entry.lang ?? 'en'
    languages[lang] = (languages[lang] ?? 0) + 1
    files += entry.files
    if (entry.license) licensed++
    if (entry.icon) icons++
  }

  const historyEntry = {
    at: generatedAt,
    apps: total,
    repos: list.length,
    pending: missing.length,
    enriched: stats.enriched,
    failed: stats.failed ?? 0,
    level: LEVEL_INDEX + 1,
    changed,
    seconds: Math.round((Date.now() - started) / 1000),
  }
  statsState.history = [...(statsState.history ?? []), historyEntry].slice(-200)
  await mkdir(STATE_DIR, { recursive: true })
  await writeFile(STATS_STATE_FILE, JSON.stringify(statsState))

  const adminStats = {
    generatedAt,
    apps: total,
    files,
    repos: list.length,
    pending: missing.length,
    enriched: stats.enriched,
    failed: stats.failed ?? 0,
    enrichLimit: ENRICH_LIMIT,
    level: LEVEL_INDEX + 1,
    levels: LEVELS.length,
    levelSpec: LEVEL,
    nextLevel: nextLevel != null ? nextLevel + 1 : null,
    changed,
    licensed,
    icons,
    added24h,
    added7d,
    languages,
    categories,
    platforms,
    newApps,
    history: statsState.history.slice(-60),
  }
  await writeFile(path.join(OUT_DIR, 'stats.json'), JSON.stringify(adminStats))

  // Компактим кэш: оставляем только репозитории текущей выдачи.
  const compact = list
    .map((repo) => {
      const cached = freshCache.get(repo.full_name)
      return cached ? { n: repo.full_name, p: cached.pushedAt, d: cached.node } : null
    })
    .filter(Boolean)
  await writeFile(NODES_FILE, compact.map((line) => `${JSON.stringify(line)}\n`).join(''))

  console.log(
    [
      '',
      `Готово за ${Math.round((Date.now() - started) / 60_000)} мин`,
      `  репозиториев в выдаче: ${list.length}`,
      `  приложений: ${total} (курируемых: ${
        uniqueEntries.filter((entry) => curated.has(entry.repo.toLowerCase())).length
      }, лимит авто: ${CONFIG.maxApps ?? 50000})`,
      `  дублей объединено: ${entries.length - uniqueEntries.length}`,
      `  иконок: ${iconStats.total - iconStats.failed}/${iconStats.total}`,
      `  скрыто не на EN/RU: ${stats.languageFiltered}`,
      `  проверено запросами: ${toEnrich.length}`,
      `  ждут обогащения: ${missing.length}`,
      `  уровень охвата: ${LEVEL_INDEX + 1}/${LEVELS.length}${nextLevel != null ? ` → ${nextLevel + 1}` : ''}`,
      `  пропущено из-за ошибок: ${stats.failed ?? 0}`,
    ].join('\n'),
  )
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
