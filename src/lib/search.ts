import type { AppSlim } from '../types'

export function matchScore(app: AppSlim, needle: string): number {
  const name = app.name.toLowerCase()
  if (name === needle) return 0
  if (name.startsWith(needle)) return 1
  if (name.includes(needle)) return 2
  if (app.tagline.toLowerCase().includes(needle)) return 3
  if (app.topics.some((topic) => topic.includes(needle))) return 4
  if (app.repo.toLowerCase().includes(needle)) return 5
  return 6
}

export function localSuggestions(apps: AppSlim[], query: string, limit = 6): AppSlim[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  return apps
    .filter((app) => {
      const hay = `${app.name} ${app.tagline} ${app.repo} ${app.topics.join(' ')}`.toLowerCase()
      return hay.includes(needle)
    })
    .sort((a, b) => matchScore(a, needle) - matchScore(b, needle) || b.stars - a.stars)
    .slice(0, limit)
}
