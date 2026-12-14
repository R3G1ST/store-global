import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AppSlim } from '../types'
import type { GhRepo } from '../lib/github'
import { issueUrl, suggestRepo } from '../lib/github'
import { assetUrl } from '../lib/format'
import { SITE_REPO } from '../config'
import { useAuth } from '../lib/AuthContext'
import { useFavorites } from '../lib/favorites'
import { formatCount } from '../lib/format'
import { categoryLabel, useI18n } from '../lib/i18n'
import { AppCard } from './AppCard'

type Tab = 'favorites' | 'stars' | 'repos'

interface Props {
  apps: AppSlim[]
}

export function Profile({ apps }: Props) {
  const { t } = useI18n()
  const { ready, configured, user, login, logout, loadRepos, loadStars } = useAuth()
  const { favorites, addMany } = useFavorites()
  const [tab, setTab] = useState<Tab>('favorites')
  const [stars, setStars] = useState<GhRepo[]>([])
  const [repos, setRepos] = useState<GhRepo[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [added, setAdded] = useState<Record<string, boolean>>({})

  const byRepo = useMemo(() => {
    const map = new Map<string, AppSlim>()
    for (const app of apps) map.set(app.repo.toLowerCase(), app)
    return map
  }, [apps])

  const favoriteApps = useMemo(
    () =>
      favorites
        .map((slug) => apps.find((app) => app.slug === slug))
        .filter((app): app is AppSlim => Boolean(app)),
    [favorites, apps],
  )

  useEffect(() => {
    if (tab === 'favorites') return
    let cancelled = false
    setLoading(true)
    setFailed(false)

    const loader = tab === 'stars' ? loadStars : loadRepos
    loader()
      .then((items) => {
        if (cancelled) return
        if (tab === 'stars') {
          setStars(items)
          const indexed = items
            .map((repo) => byRepo.get(repo.full_name.toLowerCase())?.slug)
            .filter((slug): slug is string => Boolean(slug))
          if (indexed.length > 0) addMany(indexed)
        } else {
          setRepos(items)
        }
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true)
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
    // addMany стабилен, byRepo меняется только вместе с apps
  }, [tab, loadRepos, loadStars, addMany, byRepo])

  async function addRepo(repo: GhRepo) {
    const queued = await suggestRepo(repo.full_name)
    if (!queued) {
      window.open(issueUrl(repo.full_name), '_blank', 'noopener')
      return
    }
    setAdded((previous) => ({ ...previous, [repo.full_name]: true }))
  }

  if (!configured) {
    return (
      <main className="wrap profile">
        <h1 className="profile-title">{t('profile.title')}</h1>
        <p className="profile-empty">{t('profile.notConfigured')}</p>
      </main>
    )
  }

  if (!ready) {
    return (
      <main className="wrap profile">
        <div className="loading">{t('profile.loading')}</div>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="wrap profile">
        <h1 className="profile-title">{t('profile.title')}</h1>
        <p className="profile-empty">{t('profile.loginPrompt')}</p>
        <div className="profile-login">
          <button className="btn-primary" type="button" onClick={login}>
            {t('profile.loginCta')}
          </button>
        </div>
      </main>
    )
  }

  function RepoRow({ repo }: { repo: GhRepo }) {
    const app = byRepo.get(repo.full_name.toLowerCase())
    return (
      <div className="repo-row">
        <Link className="repo-row-main" to={app ? `/app/${app.slug}` : `/repo/${repo.owner}/${repo.name}`}>
          <img className="repo-row-avatar" src={`https://github.com/${repo.owner}.png?size=64`} alt="" loading="lazy" />
          <span className="repo-row-body">
            <span className="repo-row-name">{repo.full_name}</span>
            <span className="repo-row-desc">{repo.description || categoryLabel('apps', t)}</span>
          </span>
          <span className="repo-row-stars">★ {formatCount(repo.stars)}</span>
          {app && <span className="tag tag-ok">{t('profile.inIndex')}</span>}
        </Link>
        {!app && (
          <button className="btn-secondary small" type="button" onClick={() => addRepo(repo)}>
            {added[repo.full_name] ? t('profile.added') : t('profile.add')}
          </button>
        )}
      </div>
    )
  }

  return (
    <main className="wrap profile">
      <section className="profile-card">
        <img className="profile-avatar" src={user.avatarUrl} alt="" />
        <div className="profile-info">
          <h1>{user.name || user.login}</h1>
          <a className="repo-name" href={user.htmlUrl} target="_blank" rel="noopener noreferrer">
            @{user.login}
          </a>
          {user.bio && <p>{user.bio}</p>}
          <div className="profile-stats">
            <span>
              <b>{formatCount(user.publicRepos)}</b> {t('profile.publicRepos')}
            </span>
            <span>
              <b>{formatCount(user.followers)}</b> {t('profile.followers')}
            </span>
          </div>
        </div>
        <button className="btn-secondary" type="button" onClick={logout}>
          {t('profile.logout')}
        </button>
      </section>

      <div className="profile-tabs">
        {(['favorites', 'stars', 'repos'] as Tab[]).map((item) => (
          <button
            key={item}
            type="button"
            className={`profile-tab ${tab === item ? 'on' : ''}`}
            onClick={() => setTab(item)}
          >
            {t(`profile.tab.${item}`)}
          </button>
        ))}
      </div>

      {tab === 'favorites' && (
        <>
          {favoriteApps.length === 0 ? (
            <p className="profile-empty">{t('profile.emptyFavorites')}</p>
          ) : (
            <div className="grid">
              {favoriteApps.map((app) => (
                <AppCard key={app.slug} app={app} />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'stars' && (
        <>
          {loading && <div className="loading">{t('profile.loading')}</div>}
          {failed && <p className="profile-empty">{t('profile.loadFailed')}</p>}
          {!loading && !failed && stars.length === 0 && (
            <p className="profile-empty">{t('profile.emptyStars')}</p>
          )}
          {!loading && !failed && stars.length > 0 && (
            <>
              <div className="repo-list">
                {stars.map((repo) => (
                  <RepoRow key={repo.full_name} repo={repo} />
                ))}
              </div>
              <p className="profile-note">{t('profile.first100')}</p>
            </>
          )}
        </>
      )}

      {tab === 'repos' && (
        <>
          {loading && <div className="loading">{t('profile.loading')}</div>}
          {failed && <p className="profile-empty">{t('profile.loadFailed')}</p>}
          {!loading && !failed && repos.length === 0 && (
            <p className="profile-empty">{t('profile.emptyRepos')}</p>
          )}
          {!loading && !failed && repos.length > 0 && (
            <>
              <div className="repo-list">
                {repos.map((repo) => (
                  <RepoRow key={repo.full_name} repo={repo} />
                ))}
              </div>
              <p className="profile-note">{t('profile.first100')}</p>
            </>
          )}
        </>
      )}

      <section className="profile-about">
        <h2>{t('profile.about')}</h2>
        <p>{t('profile.aboutText')}</p>
        <div className="profile-about-links">
          <a href={SITE_REPO} target="_blank" rel="noopener noreferrer">
            GitHub ↗
          </a>
          <a href={`${SITE_REPO}/issues`} target="_blank" rel="noopener noreferrer">
            {t('profile.report')} ↗
          </a>
          <a href={assetUrl('data/feed.xml')} target="_blank" rel="noopener noreferrer">
            RSS
          </a>
        </div>
      </section>
    </main>
  )
}
