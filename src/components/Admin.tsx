import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { assetUrl, formatDate } from '../lib/format'
import { categoryLabel, useI18n } from '../lib/i18n'

interface HistoryEntry {
  at: string
  apps: number
  repos: number
  pending: number
  enriched: number
  failed: number
  level: number
  changed: boolean
  seconds: number
}

interface AdminStats {
  generatedAt: string
  apps: number
  files: number
  repos: number
  pending: number
  enriched: number
  failed: number
  enrichLimit: number
  level: number
  levels: number
  levelSpec: { baseStars: number; extraScale: number; extraMin: number }
  nextLevel: number | null
  changed: boolean
  licensed: number
  icons: number
  added24h: number
  added7d: number
  languages: Record<string, number>
  categories: Record<string, number>
  platforms: Record<string, number>
  newApps: Array<{
    slug: string
    repo: string
    name: string
    stars: number
    lang: string
    platforms: string[]
  }>
  history: HistoryEntry[]
}

interface WorkerStats {
  ok: boolean
  db: boolean
  oauth: boolean
  github: boolean
  autoIngest: boolean
  queue: number
  translations: number
  sessions: number
  lastAuto: number | null
}

const API = ((import.meta.env.VITE_SEARCH_API as string | undefined) || '').replace(/\/+$/, '')

interface SlimIndex {
  generatedAt: string
  apps: Array<{
    slug: string
    repo: string
    name: string
    category: string
    lang?: string
    license: string | null
    stars: number
    files: number
    icon: string | null
    platforms: string[]
  }>
}

function statsFromIndex(index: SlimIndex): AdminStats {
  const categories: Record<string, number> = {}
  const platforms: Record<string, number> = {}
  const languages: Record<string, number> = { ru: 0, en: 0, other: 0 }
  let files = 0
  let licensed = 0
  let icons = 0
  for (const app of index.apps) {
    categories[app.category] = (categories[app.category] ?? 0) + 1
    for (const platform of app.platforms) platforms[platform] = (platforms[platform] ?? 0) + 1
    const lang = app.lang ?? 'en'
    languages[lang] = (languages[lang] ?? 0) + 1
    files += app.files ?? 0
    if (app.license) licensed++
    if (app.icon) icons++
  }
  return {
    generatedAt: index.generatedAt,
    apps: index.apps.length,
    files,
    repos: index.apps.length,
    pending: 0,
    enriched: 0,
    failed: 0,
    enrichLimit: 1500,
    level: 1,
    levels: 5,
    levelSpec: { baseStars: 5, extraScale: 1, extraMin: 0 },
    nextLevel: null,
    changed: false,
    licensed,
    icons,
    added24h: 0,
    added7d: 0,
    languages,
    categories,
    platforms,
    newApps: index.apps.slice(0, 20).map((app) => ({
      slug: app.slug,
      repo: app.repo,
      name: app.name,
      stars: app.stars,
      lang: app.lang ?? 'en',
      platforms: app.platforms,
    })),
    history: [],
  }
}

function num(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value ?? 0)
}

function formatMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 мин'
  if (minutes < 60) return `${Math.round(minutes)} мин`
  const hours = minutes / 60
  if (hours < 24) return `${hours.toFixed(1)} ч`
  return `${(hours / 24).toFixed(1)} дн`
}

export function Admin() {
  const { t } = useI18n()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [worker, setWorker] = useState<WorkerStats | null>(null)
  const [workerError, setWorkerError] = useState(false)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [fallback, setFallback] = useState(false)
  const [now, setNow] = useState(Date.now())

  const load = useCallback(async () => {
    try {
      const response = await fetch(assetUrl(`data/stats.json?t=${Date.now()}`), {
        cache: 'no-store',
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as AdminStats
      setStats(data)
      setFallback(false)
      setError(false)
    } catch {
      try {
        const indexResponse = await fetch(assetUrl(`data/index.json?t=${Date.now()}`), {
          cache: 'no-store',
        })
        if (!indexResponse.ok) throw new Error('index')
        setStats(statsFromIndex((await indexResponse.json()) as SlimIndex))
        setFallback(true)
        setError(false)
      } catch {
        setError(true)
      }
    } finally {
      setLoading(false)
    }

    if (API) {
      try {
        const response = await fetch(`${API}/public/stats`, { cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        setWorker((await response.json()) as WorkerStats)
        setWorkerError(false)
      } catch {
        setWorkerError(true)
      }
    }
  }, [])

  useEffect(() => {
    void load()
    const poll = window.setInterval(() => void load(), 30_000)
    const clock = window.setInterval(() => setNow(Date.now()), 30_000)
    document.title = 'Админка — R3 Index'
    return () => {
      window.clearInterval(poll)
      window.clearInterval(clock)
    }
  }, [load])

  if (loading) {
    return (
      <main className="wrap admin">
        <div className="loading">{t('loading')}</div>
      </main>
    )
  }

  if (error || !stats) {
    return (
      <main className="wrap admin">
        <h1 className="profile-title">Админка</h1>
        <p className="profile-empty">Не удалось загрузить статистику.</p>
        <button className="btn-secondary" type="button" onClick={() => void load()}>
          Повторить
        </button>
      </main>
    )
  }

  const ageMinutes = Math.max(0, Math.round((now - Date.parse(stats.generatedAt)) / 60_000))
  const etaMinutes = stats.enrichLimit > 0 ? (stats.pending / stats.enrichLimit) * 15 : 0
  const levelPercent = stats.levels > 1 ? ((stats.level - 1) / (stats.levels - 1)) * 100 : 100
  const history = stats.history.slice(-36)
  const maxApps = Math.max(1, ...history.map((item) => item.apps))
  const minApps = Math.min(...history.map((item) => item.apps))
  const languages = stats.languages ?? {}
  const categories = Object.entries(stats.categories ?? {}).sort((a, b) => b[1] - a[1])
  const platforms = Object.entries(stats.platforms ?? {}).sort((a, b) => b[1] - a[1])

  return (
    <main className="wrap admin">
      <Link className="back" to="/">
        <span aria-hidden="true">←</span> На главную
      </Link>

      <div className="admin-head">
        <div>
          <h1>Админка R3 Index</h1>
          <p className="admin-sub">
            Статистика каталога, очередь обогащения и статус Worker. Обновляется автоматически каждые 30 секунд.
          </p>
        </div>
        <div className="admin-refresh">
          <span className={`admin-dot ${error ? 'bad' : ''}`} />
          <span>
            Сборка: {ageMinutes < 1 ? 'только что' : `${ageMinutes} мин назад`}
          </span>
          <button className="btn-secondary small" type="button" onClick={() => void load()}>
            Обновить
          </button>
        </div>
      </div>

      {fallback && (
        <div className="admin-fallback">
          stats.json ещё не сгенерирован (первый синк после обновления ещё не прошёл) — показаны базовые
          цифры из индекса. Очередь, уровни и история появятся после ближайшей сборки.
        </div>
      )}

      <section className="admin-kpis">
        <div className="admin-kpi">
          <span>Приложений</span>
          <b>{num(stats.apps)}</b>
          <small>+{stats.added24h} за 24 ч · +{stats.added7d} за 7 дн</small>
        </div>
        <div className="admin-kpi">
          <span>Файлов</span>
          <b>{num(stats.files)}</b>
          <small>{num(stats.licensed)} с лицензией</small>
        </div>
        <div className="admin-kpi">
          <span>Репозиториев в охвате</span>
          <b>{num(stats.repos)}</b>
          <small>тем: 27</small>
        </div>
        <div className="admin-kpi">
          <span>Ждут обогащения</span>
          <b>{num(stats.pending)}</b>
          <small>{stats.enriched} за последний запуск</small>
        </div>
        <div className="admin-kpi">
          <span>Уровень охвата</span>
          <b>
            {stats.level} / {stats.levels}
          </b>
          <small>
            звёзды ≥ {stats.levelSpec.baseStars} · темы ×{stats.levelSpec.extraScale}
          </small>
        </div>
        <div className="admin-kpi">
          <span>Иконок</span>
          <b>{num(stats.icons)}</b>
          <small>{stats.changed ? 'каталог изменился' : 'без изменений'}</small>
        </div>
        <div className="admin-kpi">
          <span>Языки описаний</span>
          <b>{num(languages.other ?? 0)}</b>
          <small>
            ru {languages.ru ?? 0} · en {languages.en ?? 0} · др. {languages.other ?? 0}
          </small>
        </div>
        <div className="admin-kpi">
          <span>Последний запуск</span>
          <b>{stats.history[stats.history.length - 1]?.seconds ?? 0} с</b>
          <small>
            ошибок: {stats.failed} · {formatDate(stats.generatedAt, 'ru')}
          </small>
        </div>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Охват и очередь</h2>
          {stats.nextLevel && <span className="tag tag-ok">следующий уровень: {stats.nextLevel}</span>}
        </div>
        <div className="admin-bar">
          <div className="admin-bar-fill" style={{ width: `${Math.max(4, levelPercent)}%` }} />
        </div>
        <div className="admin-meta">
          <span>
            Уровень {stats.level} из {stats.levels}: звёзды ≥ {stats.levelSpec.baseStars}, доп. темы ×
            {stats.levelSpec.extraScale} (мин. {stats.levelSpec.extraMin})
          </span>
          <span>
            В очереди: {num(stats.pending)} · за запуск: до {stats.enrichLimit} · осталось ≈{' '}
            {formatMinutes(etaMinutes)}
          </span>
        </div>
      </section>

      <div className="admin-two">
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Рост каталога</h2>
            <span>
              {minApps} → {maxApps} приложений
            </span>
          </div>
          {history.length > 0 ? (
            <div className="admin-chart" role="img" aria-label="График роста числа приложений">
              {history.map((item) => (
                <div
                  className="admin-chart-col"
                  key={item.at}
                  title={`${item.at}: ${item.apps} приложений, +${item.enriched}, ур. ${item.level}`}
                >
                  <div
                    className="admin-chart-bar"
                    style={{ height: `${Math.max(3, ((item.apps - minApps + 1) / (maxApps - minApps + 1)) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="profile-empty">История появится после нескольких запусков.</p>
          )}
          <div className="admin-meta">
            <span>Последние {history.length} запусков</span>
            <span>Обновление каждые 15 минут</span>
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Worker</h2>
            {API ? (
              <span className={`admin-dot ${workerError || !worker?.ok ? 'bad' : ''}`} />
            ) : (
              <span className="tag">не настроен</span>
            )}
          </div>
          {!API && <p className="admin-sub">Переменная SEARCH_API не задана.</p>}
          {API && workerError && <p className="profile-empty">Worker не отвечает.</p>}
          {worker && !workerError && (
            <div className="admin-worker">
              <div>
                <span>Статус</span>
                <b>{worker.ok ? 'онлайн' : 'ошибка'}</b>
              </div>
              <div>
                <span>OAuth</span>
                <b>{worker.oauth ? 'включён' : 'выключен'}</b>
              </div>
              <div>
                <span>GitHub-токен</span>
                <b>{worker.github ? 'есть' : 'нет'}</b>
              </div>
              <div>
                <span>Авто-инжест</span>
                <b>{worker.autoIngest ? 'включён' : 'выключен'}</b>
              </div>
              <div>
                <span>В очереди</span>
                <b>{worker.queue}</b>
              </div>
              <div>
                <span>Переводов в кэше</span>
                <b>{num(worker.translations)}</b>
              </div>
              <div>
                <span>Сессий</span>
                <b>{worker.sessions}</b>
              </div>
              <div>
                <span>Последний авто-инжест</span>
                <b>{worker.lastAuto ? formatDate(new Date(worker.lastAuto).toISOString(), 'ru') : '—'}</b>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="admin-two">
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Новые приложения</h2>
            <span>{stats.newApps.length}</span>
          </div>
          {stats.newApps.length === 0 ? (
            <p className="profile-empty">За последний запуск новых приложений нет.</p>
          ) : (
            <div className="admin-list">
              {stats.newApps.map((app) => (
                <Link key={app.slug} to={`/app/${app.slug}`} className="admin-list-row">
                  <span className="admin-list-name">{app.name}</span>
                  <span className="admin-list-repo">{app.repo}</span>
                  <span className="admin-list-stars">★ {num(app.stars)}</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Категории и платформы</h2>
          </div>
          <div className="admin-tags">
            {categories.map(([key, value]) => (
              <span key={key} className="admin-tag">
                {categoryLabel(key, t)} <b>{value}</b>
              </span>
            ))}
          </div>
          <div className="admin-tags">
            {platforms.map(([key, value]) => (
              <span key={key} className="admin-tag">
                {key} <b>{value}</b>
              </span>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
