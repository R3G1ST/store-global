import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/AuthContext'
import { SITE_NAME, SITE_REPO } from '../config'

type Theme = 'dark' | 'light'

function currentTheme(): Theme {
  const attr = document.documentElement.getAttribute('data-theme')
  return attr === 'light' ? 'light' : 'dark'
}

export function Header() {
  const { t, lang, setLang } = useI18n()
  const { user, configured, login } = useAuth()
  const [theme, setTheme] = useState<Theme>(currentTheme)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('r3-theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  return (
    <header className="site-header">
      <div className="wrap nav">
        <Link className="logo" to="/">
          <span className="logo-mark">R3</span>
          <span>{SITE_NAME}</span>
        </Link>
        <nav className="nav-links">
          <Link to="/">{t('nav.catalog')}</Link>
        </nav>
        <div className="nav-right">
          <button
            className="icon-btn"
            type="button"
            onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}
            title={t('lang.toggle')}
            aria-label={t('lang.toggle')}
          >
            {lang === 'ru' ? 'EN' : 'RU'}
          </button>
          <button
            className="icon-btn"
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={t('theme.toggle')}
            aria-label={t('theme.toggle')}
          >
            {theme === 'dark' ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="4.2" />
                <path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20.5 14.6A8.5 8.5 0 1 1 9.4 3.5a6.8 6.8 0 0 0 11.1 11.1Z" />
              </svg>
            )}
          </button>
          {user ? (
            <Link className="profile-btn" to="/profile" title={t('nav.profile')}>
              <img src={user.avatarUrl} alt="" />
              <span>{user.login}</span>
            </Link>
          ) : configured ? (
            <button className="ghost-btn outline" type="button" onClick={login}>
              {t('nav.login')}
            </button>
          ) : null}
          <a
            className="ghost-btn outline"
            href={SITE_REPO}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('nav.github')} ↗
          </a>
        </div>
      </div>
    </header>
  )
}
