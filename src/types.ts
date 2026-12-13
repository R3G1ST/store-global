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
  icon: string | null
  topics: string[]
  homepage: string | null
  license: string | null
  stars: number
  version: string
  tag: string
  prerelease: boolean
  publishedAt: string
  pushedAt: string
  downloads: number
  files: number
  platforms: PlatformId[]
  repoUrl: string
  releasesUrl: string
}

/** Полная запись со страницы приложения: data/app/<slug>.json. */
export interface AppEntry extends AppSlim {
  description: string
  screenshots: string[]
  notes: string
  assets: Partial<Record<PlatformId, Asset[]>>
  history: ReleaseRef[]
}

export interface StoreData {
  generatedAt: string
  owner: string
  total: number
  apps: AppSlim[]
}
