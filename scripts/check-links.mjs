#!/usr/bin/env node
/**
 * Выборочная проверка ссылок на файлы релизов.
 * HEAD по первым N ассетам, чтобы не гонять тысячи запросов.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const LIMIT = Number(process.env.CHECK_LIMIT || 40)

async function main() {
  const index = JSON.parse(await readFile('public/data/index.json', 'utf8'))
  const sample = index.apps.slice(0, LIMIT)
  let failed = 0

  for (const app of sample) {
    let detail
    try {
      detail = JSON.parse(await readFile(path.join('public/data/app', `${app.slug}.json`), 'utf8'))
    } catch {
      failed++
      console.error(`FAIL нет detail для ${app.slug}`)
      continue
    }

    const assets = Object.values(detail.assets ?? {}).flat().slice(0, 2)
    for (const asset of assets) {
      try {
        const response = await fetch(asset.url, { method: 'HEAD', redirect: 'follow' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
      } catch (error) {
        failed++
        console.error(`FAIL ${app.slug}: ${asset.name} — ${error.message}`)
      }
    }
  }

  console.log(failed ? `Проблем: ${failed}` : `Проверено приложений: ${sample.length}`)
  if (failed) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
