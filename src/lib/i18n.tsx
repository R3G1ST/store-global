import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Lang } from './format'

type Dict = Record<string, string>

const ru: Dict = {
  'nav.catalog': 'Каталог',
  'nav.github': 'GitHub',
  'nav.login': 'Войти',
  'nav.profile': 'Профиль',
  'hero.badge': 'Индекс GitHub',
  'hero.title': 'Приложения с открытым кодом',
  'hero.sub':
    'Тысячи приложений из публичных репозиториев GitHub: macOS, Windows, Linux, Android и iOS. Ссылки на оригинальные релизы, без регистрации.',
  'stat.apps': 'приложений',
  'stat.platforms': 'платформ',
  'stat.files': 'файлов',
  'search.placeholder': 'Найти приложение…',
  'search.inIndex': 'В индексе',
  'search.onGithub': 'На GitHub',
  'search.loading': 'Ищем на GitHub…',
  'search.rate': 'GitHub ограничил поиск. Попробуй через минуту.',
  'search.error': 'Не удалось найти на GitHub.',
  'search.none': 'Ничего не найдено.',
  'search.hint': '↑↓ — выбрать · Enter — открыть · Esc — закрыть',
  'sort.updated': 'Сначала обновлённые',
  'sort.downloads': 'По скачиваниям',
  'sort.stars': 'По звёздам',
  'sort.name': 'По алфавиту',
  'filter.all': 'Все приложения',
  'filter.favorites': 'Избранное',
  'filter.licensed': 'С лицензией',
  'filter.allCategories': 'Все категории',
  'badge.new': 'Новое',
  'badge.beta': 'Бета',
  'badge.foreign': 'др. язык',
  'translate.button': 'Перевести',
  'translate.original': 'Показать оригинал',
  'translate.loading': 'Переводим…',
  'translate.error': 'Не удалось перевести.',
  'translate.by': 'Google Translate',
  'badge.unverified': 'не проверено',
  'fav.add': 'Добавить в избранное',
  'fav.remove': 'Убрать из избранного',
  'empty.favorites': 'Пока нет избранных приложений. Нажми на сердечко в карточке.',
  'app.history': 'История версий',
  'app.historySummary': 'Показать {n} версий',
  'app.appcast': 'Автообновления (Sparkle)',
  'app.share': 'Поделиться',
  'app.close': 'Закрыть',
  'copy.hash': 'Скопировать SHA256',
  'toast.linkCopied': 'Ссылка скопирована',
  'toast.hashCopied': 'SHA256 скопирован',
  'notfound.title': 'Страница не найдена',
  'notfound.sub': 'Возможно, приложение переехало или ссылка устарела.',
  'catalog.title': 'Каталог',
  'catalog.count': '{n} из {total}',
  'catalog.more': 'Показать ещё',
  'empty': 'Ничего не найдено. Попробуй другой запрос.',
  'loading': 'Загружаем каталог…',
  'error': 'Не удалось загрузить каталог. Обнови страницу.',
  'app.back': 'Все приложения',
  'app.version': 'Версия',
  'app.updated': 'Обновлено',
  'app.downloads': 'Скачиваний',
  'app.category': 'Категория',
  'app.stars': 'Звёзды на GitHub',
  'app.licenseMissing': 'не указана',
  'app.topics': 'Темы',
  'app.report': 'Пожаловаться',
  'app.source': 'Источник',
  'app.license': 'Лицензия',
  'app.downloadFor': 'Скачать для {os}',
  'app.repo': 'Репозиторий',
  'app.allReleases': 'Все версии',
  'app.website': 'Сайт',
  'app.whatsnew': 'Что нового',
  'app.install': 'Установка',
  'app.files': 'Файлы для {os}',
  'app.screenshots': 'Скриншоты',
  'app.also': 'Другие платформы',
  'app.moreFrom': 'Ещё от {owner}',
  'qr.tv.title': 'Установка на телевизор',
  'qr.tv.body':
    'Отсканируй код телефоном — откроется ссылка на APK. На телевизоре установи через Downloader или ADB.',
  'app.notFound': 'Приложение не найдено',
  'app.backHome': 'Вернуться в каталог',
  'app.expand': 'Показать полностью',
  'app.collapse': 'Свернуть',
  'app.selectPlatform': 'Выбери платформу',
  'footer.left': 'Собрано автоматически из публичных релизов GitHub',
  'footer.updated': 'Обновлено {date}',
  'footer.source': 'Исходный код сайта',
  'footer.repo': 'GitHub · R3G1ST/store-global',
  'footer.disclaimer': 'Независимый проект, не связан с GitHub, Inc.',
  'footer.storeJson': 'Как добавить приложение',
  'size.unknown': 'размер уточняется',
  'theme.toggle': 'Сменить тему',
  'lang.toggle': 'Switch to English',
  'cat.media': 'Медиа',
  'cat.games': 'Игры',
  'cat.security': 'Безопасность',
  'cat.tools': 'Инструменты',
  'cat.utilities': 'Утилиты',
  'cat.productivity': 'Продуктивность',
  'cat.communication': 'Общение',
  'cat.streaming': 'Стриминг',
  'cat.apps': 'Приложения',
  'install.macos.title': 'Установка на macOS',
  'install.macos.body':
    'Открой DMG и перетащи приложение в «Программы». Если Gatekeeper блокирует запуск, выполни в Терминале:',
  'install.macos.zip':
    'Распакуй архив, перетащи приложение в «Программы». Если Gatekeeper блокирует запуск, выполни в Терминале:',
  'install.windows.title': 'Установка на Windows',
  'install.windows.body':
    'Запусти установщик. SmartScreen может предупредить о неизвестном издателе — нажми «Подробнее» → «Выполнить в любом случае».',
  'install.linux.title': 'Установка на Linux',
  'install.linux.body':
    'Для .deb выполни: sudo apt install ./имя-файла.deb. Архив распакуй и запусти бинарник.',
  'install.android.title': 'Установка на Android',
  'install.android.body':
    'Разреши установку из неизвестных источников для браузера или файлового менеджера, затем открой APK.',
  'install.androidtv.title': 'Установка на Android TV',
  'install.androidtv.body':
    'Установи APK через приложение Downloader или по ADB: adb install имя-файла.apk.',
  'install.ios.title': 'Установка на iOS',
  'install.ios.body':
    'IPA не устанавливается напрямую: подпиши его через AltStore, Sideloadly или Xcode и установи на устройство.',
  'install.custom': 'Инструкция от автора',
  'detail.disclaimer':
    'Открывается оригинальный релиз на GitHub. Проверяйте автора, лицензию и контрольные суммы перед установкой.',
  'downloads.count': 'скачиваний',
  'repo.loading': 'Загружаем репозиторий…',
  'repo.error': 'Не удалось загрузить репозиторий.',
  'repo.rate': 'GitHub временно ограничил запросы. Подожди минуту и попробуй снова.',
  'repo.retry': 'Повторить',
  'repo.live': 'Живой результат с GitHub',
  'repo.open': 'Открыть на GitHub',
  'repo.releases': 'Релизы',
  'repo.inIndex': 'Уже в индексе — открыть карточку',
  'repo.add': 'Добавить в индекс',
  'repo.queued': 'Отправлено в очередь',
  'repo.note': 'Этот репозиторий найден на GitHub вживую и ещё не входит в индекс.',
  'repo.knownNote': 'Этот репозиторий уже есть в индексе.',
  'repo.manual': 'Кнопка откроет GitHub Issue для подтверждения — без регистрации на сайте.',
  'repo.assets': 'Файлы релиза',
  'repo.noRelease': 'В последнем релизе нет файлов.',
  'profile.title': 'Профиль',
  'profile.loading': 'Загружаем профиль…',
  'profile.notConfigured': 'Вход через GitHub пока не настроен: нужен OAuth App и Cloudflare Worker.',
  'profile.loginPrompt': 'Войди через GitHub, чтобы видеть свои звёзды, избранное и репозитории.',
  'profile.loginCta': 'Войти через GitHub',
  'profile.logout': 'Выйти',
  'profile.publicRepos': 'публичных репозиториев',
  'profile.followers': 'подписчиков',
  'profile.tab.favorites': 'Избранное',
  'profile.tab.stars': 'Stars',
  'profile.tab.repos': 'Мои репозитории',
  'profile.emptyFavorites': 'Пока нет избранных приложений.',
  'profile.emptyStars': 'Ты ещё ничего не звезданул на GitHub.',
  'profile.emptyRepos': 'У тебя нет публичных репозиториев.',
  'profile.loadFailed': 'Не удалось загрузить данные GitHub.',
  'profile.inIndex': 'в индексе',
  'profile.add': 'Добавить в индекс',
  'profile.added': 'Добавлено',
  'profile.first100': 'Показаны первые 100.',
  'profile.about': 'О проекте',
  'profile.aboutText': 'R3 Index собирает приложения из публичных релизов GitHub. Вход нужен только для звёзд, избранного и своих репозиториев; сайт не получает доступ к приватным данным.',
  'profile.report': 'Issues и предложения',
  'profile.bio': '',
}

const en: Dict = {
  'nav.catalog': 'Catalog',
  'nav.github': 'GitHub',
  'nav.login': 'Sign in',
  'nav.profile': 'Profile',
  'hero.badge': 'GitHub index',
  'hero.title': 'Open-source apps',
  'hero.sub':
    'Thousands of apps from public GitHub repositories: macOS, Windows, Linux, Android and iOS. Links to original releases, no sign-up.',
  'stat.apps': 'apps',
  'stat.platforms': 'platforms',
  'stat.files': 'files',
  'search.placeholder': 'Search apps…',
  'search.inIndex': 'In the index',
  'search.onGithub': 'On GitHub',
  'search.loading': 'Searching GitHub…',
  'search.rate': 'GitHub rate limit reached. Try again in a minute.',
  'search.error': 'Could not search GitHub.',
  'search.none': 'Nothing found.',
  'search.hint': '↑↓ select · Enter open · Esc close',
  'sort.updated': 'Recently updated',
  'sort.downloads': 'Most downloaded',
  'sort.stars': 'Most starred',
  'sort.name': 'By name',
  'filter.all': 'All apps',
  'filter.favorites': 'Favorites',
  'filter.licensed': 'Licensed',
  'filter.allCategories': 'All categories',
  'badge.new': 'New',
  'badge.beta': 'Beta',
  'badge.foreign': 'other language',
  'translate.button': 'Translate',
  'translate.original': 'Show original',
  'translate.loading': 'Translating…',
  'translate.error': 'Translation failed.',
  'translate.by': 'Google Translate',
  'badge.unverified': 'unverified',
  'fav.add': 'Add to favorites',
  'fav.remove': 'Remove from favorites',
  'empty.favorites': 'No favorites yet. Tap the heart on a card.',
  'app.history': 'Version history',
  'app.historySummary': 'Show {n} versions',
  'app.appcast': 'Auto-updates (Sparkle)',
  'app.share': 'Share',
  'app.close': 'Close',
  'copy.hash': 'Copy SHA256',
  'toast.linkCopied': 'Link copied',
  'toast.hashCopied': 'SHA256 copied',
  'notfound.title': 'Page not found',
  'notfound.sub': 'The app may have moved, or the link is outdated.',
  'catalog.title': 'Catalog',
  'catalog.count': '{n} of {total}',
  'catalog.more': 'Load more',
  'empty': 'Nothing found. Try another query.',
  'loading': 'Loading catalog…',
  'error': 'Could not load the catalog. Reload the page.',
  'app.back': 'All apps',
  'app.version': 'Version',
  'app.updated': 'Updated',
  'app.downloads': 'Downloads',
  'app.category': 'Category',
  'app.stars': 'GitHub stars',
  'app.licenseMissing': 'not specified',
  'app.topics': 'Topics',
  'app.report': 'Report',
  'app.source': 'Source',
  'app.license': 'License',
  'app.downloadFor': 'Download for {os}',
  'app.repo': 'Repository',
  'app.allReleases': 'All releases',
  'app.website': 'Website',
  'app.whatsnew': "What's new",
  'app.install': 'Install',
  'app.files': 'Files for {os}',
  'app.screenshots': 'Screenshots',
  'app.also': 'Other platforms',
  'app.moreFrom': 'More from {owner}',
  'qr.tv.title': 'Install on your TV',
  'qr.tv.body':
    'Scan the code with your phone to open the APK link. On the TV, install via Downloader or ADB.',
  'app.notFound': 'App not found',
  'app.backHome': 'Back to catalog',
  'app.expand': 'Read more',
  'app.collapse': 'Show less',
  'app.selectPlatform': 'Choose a platform',
  'footer.left': 'Collected automatically from public GitHub releases',
  'footer.updated': 'Updated {date}',
  'footer.source': 'Site source',
  'footer.repo': 'GitHub · R3G1ST/store-global',
  'footer.disclaimer': 'Independent project, not affiliated with GitHub, Inc.',
  'footer.storeJson': 'How to add an app',
  'size.unknown': 'size unknown',
  'theme.toggle': 'Toggle theme',
  'lang.toggle': 'Переключить на русский',
  'cat.media': 'Media',
  'cat.games': 'Games',
  'cat.security': 'Security',
  'cat.tools': 'Tools',
  'cat.utilities': 'Utilities',
  'cat.productivity': 'Productivity',
  'cat.communication': 'Communication',
  'cat.streaming': 'Streaming',
  'cat.apps': 'Apps',
  'install.macos.title': 'Install on macOS',
  'install.macos.body':
    'Open the DMG and drag the app to Applications. If Gatekeeper blocks it, run this in Terminal:',
  'install.macos.zip':
    'Unzip the archive and drag the app to Applications. If Gatekeeper blocks it, run this in Terminal:',
  'install.windows.title': 'Install on Windows',
  'install.windows.body':
    'Run the installer. SmartScreen may warn about an unknown publisher — click “More info” → “Run anyway”.',
  'install.linux.title': 'Install on Linux',
  'install.linux.body':
    'For .deb run: sudo apt install ./file.deb. For archives, unpack and run the binary.',
  'install.android.title': 'Install on Android',
  'install.android.body':
    'Allow installs from unknown sources for your browser or file manager, then open the APK.',
  'install.androidtv.title': 'Install on Android TV',
  'install.androidtv.body':
    'Install the APK with Downloader or over ADB: adb install file.apk.',
  'install.ios.title': 'Install on iOS',
  'install.ios.body':
    'IPAs cannot be installed directly: sign it with AltStore, Sideloadly or Xcode first.',
  'install.custom': 'Notes from the author',
  'detail.disclaimer':
    'Opens the original release on GitHub. Check the author, license and checksums before installing.',
  'downloads.count': 'downloads',
  'repo.loading': 'Loading repository…',
  'repo.error': 'Could not load the repository.',
  'repo.rate': 'GitHub temporarily rate-limited requests. Wait a minute and retry.',
  'repo.retry': 'Retry',
  'repo.live': 'Live GitHub result',
  'repo.open': 'Open on GitHub',
  'repo.releases': 'Releases',
  'repo.inIndex': 'Already indexed — open card',
  'repo.add': 'Add to index',
  'repo.queued': 'Queued',
  'repo.note': 'This repository was found live on GitHub and is not indexed yet.',
  'repo.knownNote': 'This repository is already in the index.',
  'repo.manual': 'The button opens a GitHub Issue for confirmation — no sign-up on this site.',
  'repo.assets': 'Release files',
  'repo.noRelease': 'The latest release has no files.',
  'profile.title': 'Profile',
  'profile.loading': 'Loading profile…',
  'profile.notConfigured': 'GitHub sign-in is not configured yet: an OAuth App and Cloudflare Worker are required.',
  'profile.loginPrompt': 'Sign in with GitHub to see your stars, favorites and repositories.',
  'profile.loginCta': 'Sign in with GitHub',
  'profile.logout': 'Sign out',
  'profile.publicRepos': 'public repositories',
  'profile.followers': 'followers',
  'profile.tab.favorites': 'Favorites',
  'profile.tab.stars': 'Stars',
  'profile.tab.repos': 'My repositories',
  'profile.emptyFavorites': 'No favorite apps yet.',
  'profile.emptyStars': 'You have not starred anything on GitHub yet.',
  'profile.emptyRepos': 'You have no public repositories.',
  'profile.loadFailed': 'Could not load data from GitHub.',
  'profile.inIndex': 'in index',
  'profile.add': 'Add to index',
  'profile.added': 'Added',
  'profile.first100': 'Showing the first 100.',
  'profile.about': 'About',
  'profile.aboutText': 'R3 Index collects apps from public GitHub releases. Sign-in is only used for stars, favorites and your repositories; the site does not access private data.',
  'profile.report': 'Issues and suggestions',
  'profile.bio': '',
}

const DICTS: Record<Lang, Dict> = { ru, en }

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: string, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nValue>({
  lang: 'ru',
  setLang: () => {},
  t: (key) => key,
})

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem('r3-lang')
    if (saved === 'ru' || saved === 'en') return saved
    return navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en'
  } catch {
    return 'ru'
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem('r3-lang', next)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let value = DICTS[lang][key] ?? DICTS.ru[key] ?? key
      if (vars) {
        for (const [name, replacement] of Object.entries(vars)) {
          value = value.replaceAll(`{${name}}`, String(replacement))
        }
      }
      return value
    },
    [lang],
  )

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  return useContext(I18nContext)
}

export function categoryLabel(category: string, t: I18nValue['t']): string {
  const key = `cat.${category}`
  const value = t(key)
  return value === key ? category : value
}
