import { Link } from 'react-router-dom'
import { useI18n } from '../lib/i18n'

export function NotFound() {
  const { t } = useI18n()

  return (
    <main className="wrap notfound">
      <div className="notfound-code">404</div>
      <h1 className="notfound-title">{t('notfound.title')}</h1>
      <p className="sub">{t('notfound.sub')}</p>
      <Link className="btn-primary" to="/">
        {t('app.backHome')}
      </Link>
    </main>
  )
}
