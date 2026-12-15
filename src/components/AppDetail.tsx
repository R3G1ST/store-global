import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import type { AppSlim, PlatformId } from '../types'
import { appPlatforms, detectOS, PLATFORM_META, preferredPlatform } from '../lib/platforms'
import { formatCount, formatDate, formatSize, timeAgo } from '../lib/format'
import { categoryLabel, useI18n } from '../lib/i18n'
import { useFavorites } from '../lib/favorites'
import { useAppDetail } from '../lib/useAppDetail'
import { translateConfigured, translateLongText, translateText } from '../lib/translate'
import { AppIcon } from './AppCard'
import { SITE_NAME, SITE_REPO } from '../config'

interface Props {
  apps: AppSlim[]
}

const DAY = 86_400_000

function archLabel(arch: string | null | undefined, platform: string | null): string | null {
  if (!arch) return null
  if (platform === 'macos') {
    if (arch === 'arm64') return 'Apple Silicon'
    if (arch === 'x64') return 'Intel'
    if (arch === 'universal') return 'Universal'
  }
  if (platform === 'windows') {
    if (arch === 'x64') return 'x64'
    if (arch === 'arm64') return 'ARM64'
    if (arch === 'x86') return '32-bit'
    if (arch === 'universal') return 'Universal'
  }
  return arch === 'universal' ? 'Universal' : arch.toUpperCase()
}

export function AppDetail({ apps }: Props) {
  const { slug } = useParams()
  const { t, lang } = useI18n()
  const { entry: app, loading, error } = useAppDetail(slug)
  const slim = apps.find((item) => item.slug === slug)
  const [os] = useState<PlatformId | null>(detectOS)
  const [selected, setSelected] = useState<PlatformId | null>(null)
  const [notesOpen, setNotesOpen] = useState(false)
  const [notesHtml, setNotesHtml] = useState('')
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [translated, setTranslated] = useState<{
    tagline: string
    description: string
    notes: string
  } | null>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [translateError, setTranslateError] = useState(false)
  const toastTimer = useRef<number | null>(null)
  const { isFavorite, toggle } = useFavorites()

  function showToast(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2200)
  }

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    setTranslated(null)
    setShowOriginal(false)
    setTranslateError(false)
  }, [slug, lang])

  useEffect(() => {
    const name = app?.name ?? slim?.name
    document.title = name ? `${name} — ${SITE_NAME}` : SITE_NAME
    return () => {
      document.title = SITE_NAME
    }
  }, [app?.name, slim?.name])

  useEffect(() => {
    let cancelled = false
    const source = app?.notes
      ? translated && !showOriginal
        ? translated.notes
        : app.notes
      : ''
    if (!source) {
      setNotesHtml('')
      return
    }
    import('../lib/markdown')
      .then((module) => {
        if (!cancelled) setNotesHtml(module.renderMarkdown(source))
      })
      .catch(() => {
        if (!cancelled) setNotesHtml('')
      })
    return () => {
      cancelled = true
    }
  }, [app?.notes, translated, showOriginal])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (loading) {
    return (
      <main className="wrap detail-loading">
        <div className="loading">{t('loading')}</div>
      </main>
    )
  }

  if (error || !app) {
    return (
      <main className="wrap detail-loading">
        <h1 className="notfound-title">{t('app.notFound')}</h1>
        <Link className="btn-secondary" to="/">
          {t('app.backHome')}
        </Link>
      </main>
    )
  }

  const available = appPlatforms(app)
  const active: PlatformId | null =
    selected && available.includes(selected) ? selected : preferredPlatform(app, os)
  const files = active ? app.assets[active] ?? [] : []
  const primary = files[0]
  const installKey = active ?? 'macos'
  const macArchiveOnly =
    active === 'macos' && !files.some((file) => file.ext === 'dmg' || file.ext === 'pkg')
  const installTitle = t(`install.${installKey}.title`)
  const installBody = macArchiveOnly ? t('install.macos.zip') : t(`install.${installKey}.body`)
  const longNotes = (translated && !showOriginal ? translated.notes : app.notes).length > 1200
  const favorite = isFavorite(app.slug)
  const isNew = Date.now() - new Date(app.publishedAt).getTime() < 14 * DAY
  const canonical = `${window.location.origin}${import.meta.env.BASE_URL}app/${app.slug}/`
  const shareTitle = app.name
  const shareText = app.tagline
  const owner = app.repo.split('/')[0]
  const siblings = apps
    .filter((item) => item.repo.split('/')[0] === owner && item.slug !== app.slug)
    .sort((a, b) => b.stars - a.stars)
    .slice(0, 6)
  const reportUrl = `${SITE_REPO}/issues/new?title=${encodeURIComponent(
    `Report: ${app.repo}`,
  )}&body=${encodeURIComponent(`Repository: ${app.repoUrl}\nReason: `)}`

  const needsTranslation = translateConfigured && app.lang !== lang
  const hasDescription = Boolean(app.description && app.description !== app.tagline)
  const sourceTagline = app.tagline
  const sourceDescription = app.description
  const sourceNotes = app.notes
  const shownTagline = translated && !showOriginal ? translated.tagline : app.tagline
  const shownDescription =
    translated && !showOriginal ? translated.description : hasDescription ? app.description : ''

  async function handleTranslate() {
    if (translated) {
      setShowOriginal((value) => !value)
      return
    }
    setTranslating(true)
    setTranslateError(false)
    try {
      const target = lang === 'ru' ? 'ru' : 'en'
      const [tagline, description, notes] = await Promise.all([
        translateText(sourceTagline, target),
        hasDescription ? translateText(sourceDescription, target) : Promise.resolve(''),
        sourceNotes ? translateLongText(sourceNotes, target) : Promise.resolve(''),
      ])
      setTranslated({ tagline, description, notes })
      setShowOriginal(false)
    } catch {
      setTranslateError(true)
    } finally {
      setTranslating(false)
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: canonical })
        return
      } catch {
        /* пользователь отменил — покажем копирование */
      }
    }
    try {
      await navigator.clipboard.writeText(canonical)
      showToast(t('toast.linkCopied'))
    } catch {
      showToast(canonical)
    }
  }

  async function copyHash(hash: string) {
    try {
      await navigator.clipboard.writeText(hash)
      showToast(t('toast.hashCopied'))
    } catch {
      showToast(hash)
    }
  }

  return (
    <>
      <main className="wrap detail">
        <Link className="back" to="/">
          <span aria-hidden="true">←</span> {t('app.back')}
        </Link>

        <section className="detail-head">
          <AppIcon app={app} large />
          <div className="detail-title">
            <h1>{app.name}</h1>
            <a className="repo-name" href={app.repoUrl} target="_blank" rel="noopener noreferrer">
              github.com/{app.repo}
            </a>
            <p>{shownTagline}</p>
            {(needsTranslation || translateError) && (
              <div className="translate-row">
                {needsTranslation && (
                  <button className="translate-btn" type="button" onClick={handleTranslate} disabled={translating}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M4 5h10M9 3v2M6 5c.6 3.4 2.6 6.2 5.5 8M11 5c-.7 3.8-2.9 7-6.5 9M14 20l4-9 4 9M15.6 17h4.8" />
                    </svg>
                    {translating
                      ? t('translate.loading')
                      : translated && !showOriginal
                        ? t('translate.original')
                        : t('translate.button')}
                  </button>
                )}
                {translated && !showOriginal && (
                  <span className="translate-by-inline">{t('translate.by')}</span>
                )}
                {translateError && (
                  <span className="translate-error-inline">{t('translate.error')}</span>
                )}
              </div>
            )}
            <div className="detail-inline">
              <span className="ver" title={`v${app.version}`}>v{app.version}</span>
              {app.prerelease && <span className="tag tag-beta">{t('badge.beta')}</span>}
              {isNew && <span className="tag tag-new">{t('badge.new')}</span>}
              <span className="tag tag-warn" title={t('detail.disclaimer')}>
                {t('badge.unverified')}
              </span>
              <span className="when">{timeAgo(app.publishedAt, lang)}</span>
              {app.stars > 0 && (
                <span className="when" title={t('app.stars')}>
                  ★ {formatCount(app.stars)}
                </span>
              )}
              {app.downloads > 0 && (
                <span className="when">
                  {formatCount(app.downloads)} {t('downloads.count')}
                </span>
              )}
              <button
                type="button"
                className={`fav-btn inline ${favorite ? 'on' : ''}`}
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
          </div>
        </section>

        <div className="detail-actions">
          {primary ? (
            <a className="btn-primary" href={primary.url}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16" />
              </svg>
              {t('app.downloadFor', { os: active ? PLATFORM_META[active].label : '' })}
            </a>
          ) : null}
          <button className="btn-secondary" type="button" onClick={share}>
            {t('app.share')}
          </button>
          <a className="btn-secondary" href={app.repoUrl} target="_blank" rel="noopener noreferrer">
            {t('app.repo')} ↗
          </a>
          <a
            className="btn-secondary"
            href={app.releasesUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('app.allReleases')}
          </a>
          {app.homepage && (
            <a className="btn-secondary" href={app.homepage} target="_blank" rel="noopener noreferrer">
              {t('app.website')} ↗
            </a>
          )}
          <a className="btn-secondary" href={reportUrl} target="_blank" rel="noopener noreferrer">
            {t('app.report')}
          </a>
        </div>

        <p className="detail-disclaimer">{t('detail.disclaimer')}</p>

        <div className="meta-row">
          <span>
            {t('app.version')} <b>{app.version}</b>
          </span>
          <span>
            {t('app.updated')} <b>{formatDate(app.publishedAt, lang)}</b>
          </span>
          <span>
            {t('app.category')} <b>{categoryLabel(app.category, t)}</b>
          </span>
          <span>
            {t('app.stars')} <b>★ {formatCount(app.stars)}</b>
          </span>
          <span>
            {t('app.license')}{' '}
            {app.license ? (
              <b>
                <a
                  className="inline-link"
                  href={`https://spdx.org/licenses/${app.license}.html`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {app.license}
                </a>
              </b>
            ) : (
              <b className="warn">{t('app.licenseMissing')}</b>
            )}
          </span>
        </div>

        {shownDescription && shownDescription !== shownTagline && (
          <p className="detail-desc">{shownDescription}</p>
        )}

        {app.topics.length > 0 && (
          <div className="topic-row">
            {app.topics.slice(0, 12).map((topic) => (
              <a
                key={topic}
                className="topic"
                href={`https://github.com/topics/${topic}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                #{topic}
              </a>
            ))}
          </div>
        )}

        {app.screenshots.length > 0 && (
          <section className="detail-section">
            <h2>{t('app.screenshots')}</h2>
            <div className="shots">
              {app.screenshots.map((shot) => (
                <button
                  type="button"
                  className="shot"
                  key={shot}
                  onClick={() => setLightbox(shot)}
                >
                  <img src={shot} alt={`${app.name}`} loading="lazy" />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="detail-section">
          <h2>
            {t('app.files', { os: active ? PLATFORM_META[active].label : '' })}
            {files.length > 0 && <span className="count">{files.length}</span>}
          </h2>

          {available.length > 1 && (
            <div className="tabs">
              {available.map((platform) => (
                <button
                  key={platform}
                  type="button"
                  className={`tab ${platform === active ? 'on' : ''}`}
                  onClick={() => setSelected(platform)}
                >
                  <span className={`dot c-${PLATFORM_META[platform].tone}`} />
                  {PLATFORM_META[platform].label}
                </button>
              ))}
            </div>
          )}

          {active === 'androidtv' && primary && (
            <div className="qr-card">
              <div className="qr-box">
                <QRCodeSVG
                  value={primary.url}
                  size={112}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#0b0b12"
                />
              </div>
              <div className="qr-text">
                <b>{t('qr.tv.title')}</b>
                <p>{t('qr.tv.body')}</p>
                <code>adb install {primary.name}</code>
              </div>
            </div>
          )}

          <div className="files">
            {files.map((asset) => (
              <div className="file" key={asset.name}>
                <a className="file-main" href={asset.url}>
                  <span className="file-ic">{asset.ext.toUpperCase() || 'FILE'}</span>
                  <span className="file-body">
                    <span className="file-name">{asset.name}</span>
                    <span className="file-meta">
                      {asset.size ? formatSize(asset.size, lang) : t('size.unknown')}
                      {archLabel(asset.arch, active) ? ` · ${archLabel(asset.arch, active)}` : ''}
                      {asset.downloads > 0 ? ` · ↓ ${formatCount(asset.downloads)}` : ''}
                    </span>
                  </span>
                  <span className="file-go">↓</span>
                </a>
                {asset.sha256 && (
                  <button
                    type="button"
                    className="file-copy"
                    title={t('copy.hash')}
                    aria-label={t('copy.hash')}
                    onClick={() => copyHash(asset.sha256!)}
                  >
                    #
                  </button>
                )}
              </div>
            ))}
            {files.length === 0 && <div className="empty">{t('app.selectPlatform')}</div>}
          </div>

          <div className="note">
            <span className="note-ic">💡</span>
            <div>
              <b>{installTitle}</b>
              <p>{installBody}</p>
              {active === 'macos' && (
                <code>xattr -dr com.apple.quarantine "/Applications/{app.name}.app"</code>
              )}
            </div>
          </div>
        </section>

        {notesHtml && (
          <section className="detail-section">
            <h2>{t('app.whatsnew')}</h2>
            <div
              className={`prose ${longNotes && !notesOpen ? 'clamped' : ''}`}
              dangerouslySetInnerHTML={{ __html: notesHtml }}
            />
            {longNotes && (
              <button className="link-btn" type="button" onClick={() => setNotesOpen(!notesOpen)}>
                {notesOpen ? t('app.collapse') : t('app.expand')}
              </button>
            )}
          </section>
        )}

        {siblings.length > 0 && (
          <section className="detail-section">
            <h2>{t('app.moreFrom', { owner })}</h2>
            <div className="mini-grid">
              {siblings.map((item) => (
                <Link className="mini" key={item.slug} to={`/app/${item.slug}`}>
                  <AppIcon app={item} />
                  <span className="mini-body">
                    <span className="mini-name">{item.name}</span>
                    <span className="mini-desc">{item.tagline}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {app.history.length > 1 && (
          <section className="detail-section">
            <h2>{t('app.history')}</h2>
            <details className="history">
              <summary>
                {t('app.historySummary', { n: app.history.length })}
                <span aria-hidden="true">▾</span>
              </summary>
              <ol>
                {app.history.map((item) => (
                  <li key={item.tag}>
                    <a href={item.url} target="_blank" rel="noopener noreferrer">
                      v{item.version}
                      {item.prerelease && <span className="tag tag-beta">{t('badge.beta')}</span>}
                    </a>
                    <span>{formatDate(item.publishedAt, lang)}</span>
                  </li>
                ))}
              </ol>
            </details>
          </section>
        )}
      </main>

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
          <button
            className="lightbox-close"
            type="button"
            aria-label={t('app.close')}
            onClick={() => setLightbox(null)}
          >
            ✕
          </button>
          <img src={lightbox} alt="" onClick={(event) => event.stopPropagation()} />
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
