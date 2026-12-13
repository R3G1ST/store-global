import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AppSlim } from '../types'
import type { GhRepo } from '../lib/github'
import { searchRepos } from '../lib/github'
import { localSuggestions } from '../lib/search'
import { assetUrl, formatCount } from '../lib/format'
import { initials } from '../lib/platforms'
import { useI18n } from '../lib/i18n'

interface Props {
  apps: AppSlim[]
  query: string
  onQueryChange: (value: string) => void
  inputRef: RefObject<HTMLInputElement | null>
}

type Item =
  | { kind: 'local'; app: AppSlim }
  | { kind: 'remote'; repo: GhRepo }

export function SearchAutocomplete({ apps, query, onQueryChange, inputRef }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [remote, setRemote] = useState<GhRepo[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blurTimer = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const local = useMemo(() => localSuggestions(apps, query, 6), [apps, query])

  const items = useMemo<Item[]>(() => {
    const localNames = new Set(local.map((app) => app.repo.toLowerCase()))
    return [
      ...local.map((app) => ({ kind: 'local' as const, app })),
      ...remote
        .filter((repo) => !localNames.has(repo.full_name.toLowerCase()))
        .map((repo) => ({ kind: 'remote' as const, repo })),
    ]
  }, [local, remote])

  useEffect(() => {
    const needle = query.trim()
    if (needle.length < 2) {
      setRemote([])
      setLoading(false)
      setError(null)
      return
    }

    const timer = window.setTimeout(() => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setLoading(true)
      setError(null)

      searchRepos(needle, controller.signal)
        .then((repos) => {
          if (!controller.signal.aborted) {
            setRemote(repos)
            setLoading(false)
          }
        })
        .catch((reason: Error) => {
          if (controller.signal.aborted) return
          setRemote([])
          setLoading(false)
          setError(reason.message === 'rate-limit' ? 'rate-limit' : 'error')
        })
    }, 420)

    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    setActive(-1)
  }, [query, remote.length, local.length])

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function select(item: Item) {
    close()
    if (item.kind === 'local') {
      navigate(`/app/${item.app.slug}`)
    } else {
      const [owner, name] = item.repo.full_name.split('/')
      navigate(`/repo/${owner}/${name}`)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((index) => Math.min(index + 1, items.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter') {
      if (open && active >= 0 && items[active]) {
        event.preventDefault()
        select(items[active])
      } else {
        close()
      }
    } else if (event.key === 'Escape') {
      close()
    }
  }

  const showRemote = query.trim().length >= 2

  return (
    <div className="search-wrap">
      <label className="search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value)
            setOpen(true)
          }}
          onFocus={() => {
            if (blurTimer.current) window.clearTimeout(blurTimer.current)
            if (query.trim()) setOpen(true)
          }}
          onClick={() => {
            if (blurTimer.current) window.clearTimeout(blurTimer.current)
            if (query.trim()) setOpen(true)
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(close, 160)
          }}
          onKeyDown={onKeyDown}
          placeholder={t('search.placeholder')}
          autoComplete="off"
          aria-label={t('search.placeholder')}
          aria-expanded={open}
          aria-autocomplete="list"
        />
        <kbd className="search-hint">⌘K</kbd>
      </label>

      {open && query.trim().length > 0 && (
        <div
          className="search-menu"
          role="listbox"
          onMouseDown={(event) => event.preventDefault()}
        >
          {local.length > 0 && <div className="sm-head">{t('search.inIndex')}</div>}
          {local.map((app, index) => (
            <button
              type="button"
              key={`local-${app.slug}`}
              className={`sm-item ${active === index ? 'active' : ''}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => select({ kind: 'local', app })}
            >
              <span className="sm-ic">{app.icon ? <img src={assetUrl(app.icon)} alt="" /> : initials(app.name)}</span>
              <span className="sm-body">
                <span className="sm-name">{app.name}</span>
                <span className="sm-sub">{app.repo}</span>
              </span>
              <span className="sm-meta">★ {formatCount(app.stars)}</span>
            </button>
          ))}

          {showRemote && (
            <>
              <div className="sm-head">{t('search.onGithub')}</div>
              {loading && <div className="sm-state">{t('search.loading')}</div>}
              {!loading && error && (
                <div className="sm-state">{error === 'rate-limit' ? t('search.rate') : t('search.error')}</div>
              )}
              {!loading &&
                !error &&
                remote
                  .filter(
                    (repo) =>
                      !local.some((app) => app.repo.toLowerCase() === repo.full_name.toLowerCase()),
                  )
                  .map((repo) => {
                    const index = items.findIndex(
                      (item) => item.kind === 'remote' && item.repo.full_name === repo.full_name,
                    )
                    return (
                      <button
                        type="button"
                        key={`remote-${repo.full_name}`}
                        className={`sm-item ${active === index ? 'active' : ''}`}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => select({ kind: 'remote', repo })}
                      >
                        <span className="sm-ic sm-gh">
                          {initials(repo.name)}
                        </span>
                        <span className="sm-body">
                          <span className="sm-name">{repo.name}</span>
                          <span className="sm-sub">
                            {repo.full_name}
                            {repo.description ? ` · ${repo.description}` : ''}
                          </span>
                        </span>
                        <span className="sm-meta">★ {formatCount(repo.stars)}</span>
                      </button>
                    )
                  })}
            </>
          )}

          {!loading &&
            !error &&
            items.length === 0 &&
            (!showRemote || remote.length === 0) && (
              <div className="sm-state">{t('search.none')}</div>
            )}

          <div className="sm-foot">{t('search.hint')}</div>
        </div>
      )}
    </div>
  )
}
