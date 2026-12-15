import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { AppSlim } from '../types'
import type { GhRepoDetail } from '../lib/github'
import { getRepoDetail, issueUrl, suggestRepo } from '../lib/github'
import { formatCount, formatDate, formatSize } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { translateConfigured, translateText } from '../lib/translate'

interface Props {
  apps: AppSlim[]
}

export function LiveRepo({ apps }: Props) {
  const { owner = '', name = '' } = useParams()
  const { t, lang } = useI18n()
  const [detail, setDetail] = useState<GhRepoDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [translatedDesc, setTranslatedDesc] = useState<string | null>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [translateError, setTranslateError] = useState(false)

  const fullName = `${owner}/${name}`
  const slug = `${owner}--${name}`.toLowerCase()
  const known = apps.find((app) => app.slug === slug)

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setDetail(null)

    getRepoDetail(owner, name, controller.signal)
      .then((data) => {
        if (!cancelled) {
          setDetail(data)
          setLoading(false)
        }
      })
      .catch((reason: Error) => {
        if (!cancelled) {
          setError(reason.message === 'rate-limit' ? 'rate-limit' : 'error')
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [owner, name, lang])

  useEffect(() => {
    document.title = `${name} — ${fullName}`
    return () => {
      document.title = 'R3 Index'
    }
  }, [name, fullName])

  async function handleTranslate() {
    const text = detail?.repo.description
    if (!text) return
    if (translatedDesc) {
      setShowOriginal((value) => !value)
      return
    }
    setTranslating(true)
    setTranslateError(false)
    try {
      setTranslatedDesc(await translateText(text, lang === 'ru' ? 'ru' : 'en'))
      setShowOriginal(false)
    } catch {
      setTranslateError(true)
    } finally {
      setTranslating(false)
    }
  }

  async function add() {
    if (busy) return
    setBusy(true)
    try {
      const queued = await suggestRepo(fullName)
      if (queued) {
        setSent(true)
      } else {
        window.open(issueUrl(fullName), '_blank', 'noopener')
      }
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <main className="wrap detail-loading">
        <div className="loading">{t('repo.loading')}</div>
      </main>
    )
  }

  if (error || !detail) {
    return (
      <main className="wrap detail-loading">
        <h1 className="notfound-title">
          {error === 'rate-limit' ? t('repo.rate') : t('repo.error')}
        </h1>
        <div className="detail-actions" style={{ justifyContent: 'center' }}>
          <button className="btn-secondary" type="button" onClick={() => window.location.reload()}>
            {t('repo.retry')}
          </button>
          <a className="btn-secondary" href={`https://github.com/${fullName}`} target="_blank" rel="noopener noreferrer">
            {t('repo.open')} ↗
          </a>
        </div>
      </main>
    )
  }

  const { repo, release } = detail
  const assets = release?.assets ?? []

  return (
    <main className="wrap detail">
      <Link className="back" to="/">
        <span aria-hidden="true">←</span> {t('app.back')}
      </Link>

      <section className="detail-head">
        <span className="tile tile-lg tile-img">
          <img src={`https://github.com/${owner}.png?size=192`} alt="" />
        </span>
        <div className="detail-title">
          <h1>{repo.name}</h1>
          <a className="repo-name" href={repo.html_url} target="_blank" rel="noopener noreferrer">
            github.com/{repo.full_name}
          </a>
          <p>{translatedDesc && !showOriginal ? translatedDesc : repo.description || fullName}</p>
          {translateConfigured && repo.description && (
            <div className="translate-row">
              <button className="translate-btn" type="button" onClick={handleTranslate} disabled={translating}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 5h10M9 3v2M6 5c.6 3.4 2.6 6.2 5.5 8M11 5c-.7 3.8-2.9 7-6.5 9M14 20l4-9 4 9M15.6 17h4.8" />
                </svg>
                {translating
                  ? t('translate.loading')
                  : translatedDesc && !showOriginal
                    ? t('translate.original')
                    : t('translate.button')}
              </button>
              {translatedDesc && !showOriginal && (
                <span className="translate-by-inline">{t('translate.by')}</span>
              )}
              {translateError && <span className="translate-error-inline">{t('translate.error')}</span>}
            </div>
          )}
          <div className="detail-inline">
            <span className="tag tag-live">{t('repo.live')}</span>
            <span className="when" title={t('app.stars')}>★ {formatCount(repo.stars)}</span>
            {release && <span className="ver">v{release.tag.replace(/^v/i, '')}</span>}
            {repo.language && <span className="when">{repo.language}</span>}
            {repo.license && <span className="when">{repo.license}</span>}
          </div>
        </div>
      </section>

      <div className="detail-actions">
        <a className="btn-secondary" href={repo.html_url} target="_blank" rel="noopener noreferrer">
          {t('repo.open')} ↗
        </a>
        <a
          className="btn-secondary"
          href={`${repo.html_url}/releases`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('repo.releases')} ↗
        </a>
        {known ? (
          <Link className="btn-primary" to={`/app/${known.slug}`}>
            {t('repo.inIndex')}
          </Link>
        ) : (
          <button className="btn-primary" type="button" onClick={add} disabled={busy || sent}>
            {sent ? t('repo.queued') : t('repo.add')}
          </button>
        )}
      </div>

      <p className="detail-disclaimer">
        {known ? t('repo.knownNote') : t('repo.note')}
        {!known && !sent && ` ${t('repo.manual')}`}
      </p>

      {release ? (
        <section className="detail-section">
          <h2>
            {t('repo.assets')}
            {assets.length > 0 && <span className="count">{assets.length}</span>}
          </h2>
          <div className="files">
            {assets.map((asset) => (
              <div className="file" key={asset.name}>
                <a className="file-main" href={asset.url}>
                  <span className="file-ic">{asset.name.split('.').pop()?.toUpperCase() || 'FILE'}</span>
                  <span className="file-body">
                    <span className="file-name">{asset.name}</span>
                    <span className="file-meta">
                      {asset.size ? formatSize(asset.size, lang) : t('size.unknown')}
                      {asset.downloads > 0 ? ` · ↓ ${formatCount(asset.downloads)}` : ''}
                    </span>
                  </span>
                  <span className="file-go">↓</span>
                </a>
              </div>
            ))}
            {assets.length === 0 && <div className="empty">{t('repo.noRelease')}</div>}
          </div>
          <p className="live-release-meta">
            {formatDate(release.publishedAt, lang)} ·{' '}
            <a href={release.url} target="_blank" rel="noopener noreferrer">
              {release.tag}
            </a>
          </p>
        </section>
      ) : (
        <section className="detail-section">
          <div className="empty">{t('repo.noRelease')}</div>
        </section>
      )}
    </main>
  )
}
