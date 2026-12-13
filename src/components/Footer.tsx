import { useI18n } from '../lib/i18n'
import { assetUrl, formatDate } from '../lib/format'
import { SITE_REPO } from '../config'

export function Footer({ generatedAt }: { generatedAt?: string }) {
  const { t, lang } = useI18n()

  return (
    <footer className="site-footer">
      <div className="wrap foot-in">
        <span>
          {t('footer.left')}
          {generatedAt ? ` · ${t('footer.updated', { date: formatDate(generatedAt, lang) })}` : ''}
          {' · '}
          <span className="foot-note">{t('footer.disclaimer')}</span>
        </span>
        <span>
          <a href={SITE_REPO} target="_blank" rel="noopener noreferrer">
            {t('footer.source')}
          </a>
          {' · '}
          <a href={assetUrl('data/feed.xml')} target="_blank" rel="noopener noreferrer">
            RSS
          </a>
        </span>
      </div>
    </footer>
  )
}
