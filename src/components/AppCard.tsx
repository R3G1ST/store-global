import { Link } from 'react-router-dom'
import type { AppSlim } from '../types'
import { appPlatforms, initials, PLATFORM_META, primaryTone } from '../lib/platforms'
import { assetUrl, formatCount, timeAgo } from '../lib/format'
import { categoryLabel, useI18n } from '../lib/i18n'
import { useFavorites } from '../lib/favorites'

export function AppIcon({ app, large = false }: { app: Pick<AppSlim, 'name' | 'icon' | 'platforms'>; large?: boolean }) {
  const tone = primaryTone(app)
  const cls = `tile ${large ? 'tile-lg' : ''}`

  if (app.icon) {
    return (
      <span className={`${cls} tile-img`}>
        <img src={assetUrl(app.icon)} alt="" loading="lazy" />
      </span>
    )
  }

  return (
    <span className={`${cls} t-${tone}`}>
      <span className="mono">{initials(app.name)}</span>
    </span>
  )
}

const DAY = 86_400_000

export function AppCard({ app }: { app: AppSlim }) {
  const { t, lang } = useI18n()
  const { isFavorite, toggle } = useFavorites()
  const platforms = appPlatforms(app)
  const favorite = isFavorite(app.slug)
  const isNew = Date.now() - new Date(app.publishedAt).getTime() < 14 * DAY

  return (
    <div className="card">
      <Link className="card-hit" to={`/app/${app.slug}`} aria-label={app.name} />

      <div className="card-top">
        <AppIcon app={app} />
        <div className="card-heading">
          <div className="card-name">{app.name}</div>
          <div className="card-cat">
            {categoryLabel(app.category, t)}
            {app.lang === 'other' && <span className="tag tag-lang">{t('badge.foreign')}</span>}
            {app.prerelease && <span className="tag tag-beta">{t('badge.beta')}</span>}
          </div>
        </div>
      </div>

      <p className="card-desc">{app.tagline || app.repo}</p>

      <div className="card-foot">
        <span className="ver" title={`v${app.version}`}>v{app.version}</span>
        {isNew && <span className="tag tag-new">{t('badge.new')}</span>}
        <span className="when">{timeAgo(app.publishedAt, lang)}</span>
        {app.stars > 0 && <span className="stars" title={t('app.stars')}>★ {formatCount(app.stars)}</span>}
      </div>

      <div className="plats">
        {platforms.map((platform) => (
          <span
            key={platform}
            className={`pdot ${PLATFORM_META[platform].tone}`}
            title={PLATFORM_META[platform].label}
          >
            {PLATFORM_META[platform].short}
          </span>
        ))}
      </div>

      <button
        type="button"
        className={`fav-btn ${favorite ? 'on' : ''}`}
        aria-pressed={favorite}
        aria-label={favorite ? t('fav.remove') : t('fav.add')}
        title={favorite ? t('fav.remove') : t('fav.add')}
        onClick={() => toggle(app.slug, app.repo)}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
          <path d="M12 20.5s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7.6a4.5 4.5 0 0 1 7.5 2.9c0 5.4-7.5 10-7.5 10Z" />
        </svg>
      </button>
    </div>
  )
}
