#!/usr/bin/env node
/**
 * Выборочная проверка ссылок на файлы релизов.
 * Работает с уже задеплоенным сайтом: забирает index.json и detail-файлы.
 *
 *   BASE_URL=https://r3g1st.github.io/store-global CHECK_LIMIT=100 node scripts/check-links.mjs
 */
const BASE = (process.env.BASE_URL || 'https://r3g1st.github.io/store-global').replace(/\/+$/, '')
function shardFor(slug) {
  let hash = 2166136261
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 2)
}

const LIMIT = Number(process.env.CHECK_LIMIT || 100)

async function getJson(path) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} для ${path}`)
  return response.json()
}

async function main() {
  const index = await getJson('/data/index.json')
  const apps = index.apps ?? []
  const step = Math.max(1, Math.floor(apps.length / LIMIT))
  const sample = apps.filter((_, i) => i % step === 0).slice(0, LIMIT)

  let checked = 0
  let failed = 0

  const queue = [...sample]
  async function worker() {
    while (queue.length > 0) {
      const app = queue.shift()
      try {
        const shard = await getJson(`/data/detail/${shardFor(app.slug)}.json`)
        const detail = shard[app.slug]
        if (!detail) throw new Error('нет записи в шарде')
        const assets = Object.values(detail.assets ?? {}).flat().slice(0, 2)
        for (const asset of assets) {
          checked++
          try {
            const response = await fetch(asset.url, {
              method: 'HEAD',
              redirect: 'follow',
              signal: AbortSignal.timeout(20_000),
            })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
          } catch (error) {
            failed++
            console.error(`FAIL ${app.slug}: ${asset.name} — ${error.message}`)
          }
        }
      } catch (error) {
        failed++
        console.error(`FAIL ${app.slug}: ${error.message}`)
      }
    }
  }

  await Promise.all(Array.from({ length: 5 }, () => worker()))

  console.log(`Проверено приложений: ${sample.length}, файлов: ${checked}, проблем: ${failed}`)
  if (failed > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
