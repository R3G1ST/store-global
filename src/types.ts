export type PlatformId =
  | 'macos'
  | 'windows'
  | 'linux'
  | 'androidtv'
  | 'android'
  | 'ios'

export interface Asset {
  name: string
  url: string
  size: number
  downloads: number
  ext: string
  arch?: string | null
  sha256?: string
}

export interface ReleaseRef {
  version: string
  tag: string
  publishedAt: string
  url: string
  prerelease: boolean
}

/** Компактная запись для каталога: грузится одним index.json. */
export interface AppSlim {
  slug: string
  repo: string
  name: string
  tagline: string
  category: string
  lang: string
  icon: string | null
  topics: string[]
  license: string | null
  stars: number
  version: string
  prerelease: boolean
  publishedAt: string
  downloads: number
  files: number
  platforms: PlatformId[]
}

/** Полная запись со страницы приложения: data/app/<slug>.json. */
export interface AppEntry extends AppSlim {
  tag: string
  homepage: string | null
  pushedAt: string
  description: string
  screenshots: string[]
  notes: string
  assets: Partial<Record<PlatformId, Asset[]>>
  history: ReleaseRef[]
  repoUrl: string
  releasesUrl: string
}

export interface StoreData {
  generatedAt: string
  owner: string
  total: number
  apps: AppSlim[]
}
