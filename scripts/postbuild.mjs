#!/usr/bin/env node
/**
 * Статические страницы приложений, OG-картинки, sitemap и PWA-иконки.
 * Запускается после vite build, работает с dist/.
 */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const DIST = path.resolve('dist')
const CONFIG = JSON.parse(await readFile('catalog.config.json', 'utf8'))
const SITE_URL = (process.env.SITE_URL || CONFIG.siteUrl).replace(/\/+$/, '')
const SITE_NAME = CONFIG.name

const PLATFORM_LABELS = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  androidtv: 'Android TV',
  android: 'Android',
  ios: 'iOS',
}

const PLATFORM_ORDER = ['macos', 'windows', 'linux', 'androidtv', 'android', 'ios']

const SCHEMA_CATEGORIES = {
  games: 'GameApplication',
  media: 'MultimediaApplication',
  streaming: 'MultimediaApplication',
  security: 'SecurityApplication',
  tools: 'UtilitiesApplication',
  utilities: 'UtilitiesApplication',
  communication: 'CommunicationApplication',
  productivity: 'BusinessApplication',
  apps: 'UtilitiesApplication',
}

const OG_CATEGORIES = [
  ['store', 'R3 Index', 'Приложения с открытым исходным кодом'],
  ['games', 'Игры', 'Игры, эмуляторы и игровые движки'],
  ['media', 'Медиа', 'Плееры, галереи, музыка и видео'],
  ['streaming', 'Стриминг', 'Медиасерверы и IPTV'],
  ['security', 'Безопасность', 'VPN, шифрование и приватность'],
  ['tools', 'Инструменты', 'Редакторы, терминалы и автоматизация'],
  ['utilities', 'Утилиты', 'Системные и служебные приложения'],
  ['communication', 'Общение', 'Мессенджеры и почта'],
  ['productivity', 'Продуктивность', 'Заметки, задачи и календари'],
  ['apps', 'Приложения', 'Всё остальное из GitHub'],
]

function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function metaTags({ title, description, url, image }) {
  return `
    <link rel="canonical" href="${esc(url)}" />
    <link rel="alternate" type="application/rss+xml" title="${esc(SITE_NAME)} — новые приложения" href="${esc(`${SITE_URL}/data/feed.xml`)}" />
    <meta property="og:site_name" content="${esc(SITE_NAME)}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${esc(url)}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:image" content="${esc(image)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <meta name="twitter:image" content="${esc(image)}" />
  `
}

function jsonLd(app) {
  const platforms = PLATFORM_ORDER.filter((p) => app.platforms.includes(p))
  const primaryPlatform = platforms[0]
  const primaryAsset = primaryPlatform ? app.assets?.[primaryPlatform]?.[0] : null
  const owner = app.repo.split('/')[0]

  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: app.name,
    description: app.tagline || app.description || app.name,
    applicationCategory: SCHEMA_CATEGORIES[app.category] || 'UtilitiesApplication',
    operatingSystem: platforms.map((p) => PLATFORM_LABELS[p]).join(', '),
    softwareVersion: app.version,
    url: `${SITE_URL}/app/${app.slug}/`,
    codeRepository: app.repoUrl || `https://github.com/${app.repo}`,
    ...(app.license ? { license: `https://spdx.org/licenses/${app.license}.html` } : {}),
    ...(primaryAsset ? { downloadUrl: primaryAsset.url } : {}),
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    author: { '@type': 'Organization', name: owner, url: `https://github.com/${owner}` },
  }

  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
}

function ogText(value) {
  return String(value ?? '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function ogSvg(title, subtitle) {
  const safeTitle = esc(ogText(title).slice(0, 60))
  const safeSub = esc(ogText(subtitle).slice(0, 90))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a0a12"/>
      <stop offset="0.55" stop-color="#12101f"/>
      <stop offset="1" stop-color="#0b1424"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.8" cy="0.15" r="0.8">
      <stop offset="0" stop-color="#7c6cff" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#7c6cff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <circle cx="1050" cy="120" r="180" fill="#7c6cff" opacity="0.10"/>
  <circle cx="980" cy="470" r="220" fill="#ec4899" opacity="0.07"/>
  <text x="80" y="150" fill="#8f8fa8" font-family="Inter, Helvetica, Arial, sans-serif" font-size="28" letter-spacing="6">R3 INDEX</text>
  <text x="80" y="290" fill="#ffffff" font-family="Inter, Helvetica, Arial, sans-serif" font-size="78" font-weight="700">${safeTitle}</text>
  <text x="80" y="360" fill="#b9b9cc" font-family="Inter, Helvetica, Arial, sans-serif" font-size="32">${safeSub}</text>
  <text x="80" y="540" fill="#75758a" font-family="Inter, Helvetica, Arial, sans-serif" font-size="24">Открытый код · релизы GitHub · без регистрации</text>
</svg>`
}

async function generateOg() {
  const dir = path.join(DIST, 'data/og')
  await mkdir(dir, { recursive: true })
  for (const [slug, title, subtitle] of OG_CATEGORIES) {
    await sharp(Buffer.from(ogSvg(title, subtitle)))
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(path.join(dir, `${slug}.jpg`))
  }
}

async function generateIcons() {
  const source = path.resolve('public/favicon.svg')
  const dir = path.join(DIST, 'icons')
  await mkdir(dir, { recursive: true })
  for (const size of [192, 512]) {
    const png = await sharp(source, { density: 384 }).resize(size, size).png().toBuffer()
    await writeFile(path.join(dir, `icon-${size}.png`), png)
  }
}

function appImage(category) {
  return OG_CATEGORIES.some(([slug]) => slug === category)
    ? `${SITE_URL}/data/og/${category}.jpg`
    : `${SITE_URL}/data/og/store.jpg`
}

const OG_TOP = Number(process.env.OG_TOP || 300)

async function loadDetails() {
  const dir = path.resolve('public/data/detail')
  const map = new Map()
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.json')) continue
    const data = JSON.parse(await readFile(path.join(dir, file), 'utf8'))
    for (const [slug, entry] of Object.entries(data)) map.set(slug, entry)
  }
  return map
}

async function main() {
  const index = JSON.parse(await readFile('public/data/index.json', 'utf8'))
  const template = await readFile(path.join(DIST, 'index.html'), 'utf8')
  const details = await loadDetails()
  const topApps = [...index.apps].sort((a, b) => b.stars - a.stars).slice(0, OG_TOP)
  const topSlugs = new Set(topApps.map((app) => app.slug))
  const urls = [`${SITE_URL}/`]

  for (const app of index.apps) {
    const detail = details.get(app.slug) ?? app

    const title = `${app.name} — v${app.version}`
    const description =
      app.tagline || `Приложение для ${app.platforms.map((p) => PLATFORM_LABELS[p]).join(', ')}`
    const url = `${SITE_URL}/app/${app.slug}/`
    const image = topSlugs.has(app.slug)
      ? `${SITE_URL}/data/og/${app.slug}.jpg`
      : appImage(app.category)

    let html = template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(`${app.name} — ${SITE_NAME}`)}</title>`)
      .replace(
        /<meta name="description" content="[^"]*"\s*\/?>/,
        `<meta name="description" content="${esc(description)}" />`,
      )
      .replace(/<meta property="og:[^"]+" content="[^"]*"\s*\/?>/g, '')
      .replace(/<meta name="twitter:[^"]+" content="[^"]*"\s*\/?>/g, '')
      .replace(/<link rel="alternate" type="application\/rss\+xml"[^>]*\/>/g, '')
      .replace(
        '</head>',
        `${metaTags({ title, description, url, image })}${jsonLd({ ...app, ...detail })}</head>`,
      )

    const dir = path.join(DIST, 'app', app.slug)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'index.html'), html)
    urls.push(url)
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (url) =>
      `  <url><loc>${esc(url)}</loc>${
        url === `${SITE_URL}/` ? '' : `<lastmod>${index.generatedAt.slice(0, 10)}</lastmod>`
      }</url>`,
  )
  .join('\n')}
</urlset>
`
  await writeFile(path.join(DIST, 'sitemap.xml'), sitemap)
  await writeFile(
    path.join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`,
  )

  const notFound = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>404 — ${SITE_NAME}</title>`)
    .replace('</head>', '<meta name="robots" content="noindex" /></head>')
  await writeFile(path.join(DIST, '404.html'), notFound)

  const admin = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>Админка — ${SITE_NAME}</title>`)
    .replace('</head>', '<meta name="robots" content="noindex, nofollow" /></head>')
  await mkdir(path.join(DIST, 'admin'), { recursive: true })
  await writeFile(path.join(DIST, 'admin', 'index.html'), admin)

  await rm(path.join(DIST, 'data', 'stats.json'), { force: true })

  await generateOg()

  const ogDir = path.join(DIST, 'data/og')
  for (const app of topApps) {
    await sharp(Buffer.from(ogSvg(app.name, app.tagline)))
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(path.join(ogDir, `${app.slug}.jpg`))
  }

  await generateIcons()

  console.log(
    `Статические страницы: ${index.apps.length} → dist/app/*/index.html, OG: ${
      topApps.length + OG_CATEGORIES.length
    }`,
  )
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
