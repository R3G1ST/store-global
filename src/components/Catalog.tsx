import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import type { AppSlim, PlatformId } from '../types'
import { appPlatforms, PLATFORM_META, PLATFORM_ORDER } from '../lib/platforms'
import { categoryLabel, useI18n } from '../lib/i18n'
import { useFavorites } from '../lib/favorites'
import { AppCard } from './AppCard'

type SortKey = 'updated' | 'downloads' | 'stars' | 'name'

const CATEGORY_ORDER = [
  'media',
  'streaming',
  'games',
  'security',
  'tools',
  'utilities',
  'communication',
  'productivity',
  'apps',
]

const SORT_KEYS: SortKey[] = ['stars', 'updated', 'downloads', 'name']

const CATEGORY_SYNONYMS: Record<string, string> = {
  games: 'игры игра игровой game games gaming эмулятор',
  media: 'медиа видео музыка плеер player media',
  streaming: 'стриминг iptv потоковое streaming',
  security: 'безопасность vpn пароль приватность security',
  tools: 'инструменты редактор терминал tools editor',
  utilities: 'утилиты очистка бэкап utilities',
  communication: 'общение чат почта communication chat',
  productivity: 'продуктивность заметки задачи productivity notes',
  apps: 'приложения apps',
}

function matchScore(app: AppSlim, needle: string): number {
  const name = app.name.toLowerCase()
  if (name === needle) return 0
  if (name.startsWith(needle)) return 1
  if (name.includes(needle)) return 2
  if (app.tagline.toLowerCase().includes(needle)) return 3
  if (app.topics.some((topic) => topic.includes(needle))) return 4
  if (app.repo.toLowerCase().includes(needle)) return 5
  return 6
}
const PAGE_SIZE = 60

interface Props {
  apps: AppSlim[]
  loading: boolean
  error: boolean
}

export function Catalog({ apps, loading, error }: Props) {
  const { t, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const { favorites, isFavorite, toggle } = useFavorites()
  const searchRef = useRef<HTMLInputElement>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)

  const query = params.get('q') ?? ''
  const sortParam = params.get('sort') as SortKey | null
  const sort: SortKey = sortParam && SORT_KEYS.includes(sortParam) ? sortParam : 'stars'
  const favOnly = params.get('fav') === '1'
  const licensed = params.get('lic') === '1'

  const availablePlatforms = useMemo(() => {
    const set = new Set<PlatformId>()
    for (const app of apps) for (const p of appPlatforms(app)) set.add(p)
    return PLATFORM_ORDER.filter((p) => set.has(p))
  }, [apps])

  const availableCategories = useMemo(() => {
    const set = new Set(apps.map((app) => app.category))
    return CATEGORY_ORDER.filter((category) => set.has(category))
  }, [apps])

  const platformParam = params.get('platform')
  const platform: PlatformId | 'all' =
    platformParam && availablePlatforms.includes(platformParam as PlatformId)
      ? (platformParam as PlatformId)
      : 'all'

  const categoryParam = params.get('cat')
  const category =
    categoryParam && availableCategories.includes(categoryParam) ? categoryParam : 'all'

  function setParam(key: string, value: string | null, defaultValue?: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (!value || value === defaultValue) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )
    setLimit(PAGE_SIZE)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT'
      if ((event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)) {
        event.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (loading) return
    try {
      const raw = sessionStorage.getItem('r3-catalog-scroll')
      if (!raw) return
      const saved = JSON.parse(raw) as { path?: string; y?: number }
      const key = `${location.pathname}${location.search}`
      if (saved.path === key && typeof saved.y === 'number') {
        window.scrollTo(0, saved.y)
      }
    } catch {
      /* ignore */
    }
  }, [loading, location.pathname, location.search])

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        sessionStorage.setItem(
          'r3-catalog-scroll',
          JSON.stringify({
            path: `${location.pathname}${location.search}`,
            y: window.scrollY,
          }),
        )
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [location.pathname, location.search])

  const stats = useMemo(() => {
    const files = apps.reduce((sum, app) => sum + app.files, 0)
    return { apps: apps.length, platforms: availablePlatforms.length, files }
  }, [apps, availablePlatforms.length])

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = apps.filter((app) => {
      if (favOnly && !isFavorite(app.slug)) return false
      if (licensed && !app.license) return false
      if (platform !== 'all' && !app.platforms.includes(platform)) return false
      if (category !== 'all' && app.category !== category) return false
      if (!needle) return true
      const hay = [
        app.name,
        app.tagline,
        app.category,
        categoryLabel(app.category, t),
        CATEGORY_SYNONYMS[app.category] ?? '',
        app.slug,
        app.repo,
        ...app.topics,
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(needle)
    })

    return filtered.sort((a, b) => {
      if (needle) {
        const score = matchScore(a, needle) - matchScore(b, needle)
        if (score !== 0) return score
      }
      if (sort === 'name') return a.name.localeCompare(b.name, lang)
      if (sort === 'downloads') return b.downloads - a.downloads
      if (sort === 'stars') return b.stars - a.stars
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    })
  }, [apps, platform, category, favOnly, licensed, query, sort, lang, t, favorites])

  if (loading) {
    return (
      <main className="wrap">
        <div className="loading">{t('loading')}</div>
        <div className="grid" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, index) => (
            <div className="card skeleton" key={index}>
              <div className="card-top">
                <span className="tile skeleton-tile" />
                <div className="card-heading">
                  <span className="skeleton-line w60" />
                  <span className="skeleton-line w40" />
                </div>
              </div>
              <span className="skeleton-line" />
              <span className="skeleton-line w80" />
            </div>
          ))}
        </div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="wrap">
        <div className="loading error">{t('error')}</div>
      </main>
    )
  }

  return (
    <>
      <section className="wrap hero">
        <div className="badge">
          <i />
          {t('hero.badge')}
        </div>
        <h1>{t('hero.title')}</h1>
        <p className="sub">{t('hero.sub')}</p>

        <div className="searchrow">
          <label className="search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setParam('q', event.target.value || null)}
              placeholder={t('search.placeholder')}
              autoComplete="off"
              aria-label={t('search.placeholder')}
            />
            <kbd className="search-hint">⌘K</kbd>
          </label>

          <select
            className="sortsel"
            value={sort}
            onChange={(event) => setParam('sort', event.target.value, 'stars')}
            aria-label={t('catalog.title')}
          >
            <option value="updated">{t('sort.updated')}</option>
            <option value="downloads">{t('sort.downloads')}</option>
            <option value="stars">{t('sort.stars')}</option>
            <option value="name">{t('sort.name')}</option>
          </select>
        </div>

        <div className="chips">
          <button
            type="button"
            className={`chip ${platform === 'all' && !favOnly ? 'on' : ''}`}
            onClick={() => {
              setParam('platform', null)
              setParam('fav', null)
              setParam('lic', null)
            }}
          >
            {t('filter.all')}
          </button>
          {availablePlatforms.map((p) => (
            <button
              type="button"
              key={p}
              className={`chip ${platform === p ? 'on' : ''}`}
              onClick={() => setParam('platform', p, 'all')}
            >
              <span className={`dot c-${PLATFORM_META[p].tone}`} />
              {PLATFORM_META[p].label}
            </button>
          ))}
          <button
            type="button"
            className={`chip ${licensed ? 'on' : ''}`}
            onClick={() => setParam('lic', licensed ? null : '1')}
            aria-pressed={licensed}
          >
            {t('filter.licensed')}
          </button>
          <button
            type="button"
            className={`chip fav-chip ${favOnly ? 'on' : ''}`}
            onClick={() => setParam('fav', favOnly ? null : '1')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill={favOnly ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
              <path d="M12 20.5s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7.6a4.5 4.5 0 0 1 7.5 2.9c0 5.4-7.5 10-7.5 10Z" />
            </svg>
            {t('filter.favorites')}
            {favorites.length > 0 && <span className="chip-count">{favorites.length}</span>}
          </button>
        </div>

        {availableCategories.length > 1 && (
          <div className="chips chips-sub">
            <button
              type="button"
              className={`chip small ${category === 'all' ? 'on' : ''}`}
              onClick={() => setParam('cat', null)}
            >
              {t('filter.allCategories')}
            </button>
            {availableCategories.map((item) => (
              <button
                type="button"
                key={item}
                className={`chip small ${category === item ? 'on' : ''}`}
                onClick={() => setParam('cat', item, 'all')}
              >
                {categoryLabel(item, t)}
              </button>
            ))}
          </div>
        )}

        <div className="stats">
          <span>
            <b>{stats.apps}</b> {t('stat.apps')}
          </span>
          <span>
            <b>{stats.platforms}</b> {t('stat.platforms')}
          </span>
          <span>
            <b>{stats.files}</b> {t('stat.files')}
          </span>
        </div>
      </section>

      <main className="wrap">
        <div className="section-head">
          <h2>{t('catalog.title')}</h2>
          <span>{t('catalog.count', { n: list.length, total: apps.length })}</span>
        </div>

        {list.length === 0 ? (
          <div className="empty">
            {favOnly && favorites.length === 0 ? t('empty.favorites') : t('empty')}
          </div>
        ) : (
          <>
            <div className="grid">
              {list.slice(0, limit).map((app, index) => (
                <div
                  className="card-wrap"
                  key={app.slug}
                  style={{ animationDelay: `${Math.min(index * 26, 260)}ms` }}
                >
                  <AppCard app={app} />
                </div>
              ))}
            </div>
            {list.length > limit && (
              <div className="more-row">
                <button type="button" className="btn-secondary" onClick={() => setLimit(limit + PAGE_SIZE)}>
                  {t('catalog.more')} · {list.length - limit}
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </>
  )
}
