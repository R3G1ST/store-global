#!/usr/bin/env node
/**
 * Добавляет репозиторий в curated.json по заявке из Worker / workflow_dispatch.
 *   REPO=owner/repo GITHUB_TOKEN=... node scripts/add-repo.mjs
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const repo = String(process.env.REPO || '').trim()
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
  console.error('Нужен REPO=owner/repo')
  process.exit(1)
}

const token = process.env.GITHUB_TOKEN
const headers = {
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'user-agent': 'r3-index-add-repo',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
}

const response = await fetch(`https://api.github.com/repos/${repo}`, { headers })
if (!response.ok) {
  console.error(`Репозиторий ${repo} недоступен: HTTP ${response.status}`)
  process.exit(1)
}

const meta = await response.json()
if (meta.archived || meta.disabled) {
  console.error(`${repo} архивный или отключён`)
  process.exit(1)
}
if ((meta.stargazers_count ?? 0) < 5) {
  console.error(`${repo}: меньше 5 звёзд`)
  process.exit(1)
}

const file = path.resolve('curated.json')
const data = JSON.parse(await readFile(file, 'utf8'))
const repos = Array.isArray(data.repos) ? data.repos : []
const exists = repos.some((item) => item.toLowerCase() === meta.full_name.toLowerCase())

if (exists) {
  console.log(`${meta.full_name} уже в curated.json`)
  process.exit(0)
}

repos.push(meta.full_name)
data.repos = repos
await writeFile(file, `${JSON.stringify(data, null, 2)}\n`)
console.log(`Добавлен ${meta.full_name} (★${meta.stargazers_count})`)
