import { useEffect, useState } from 'react'
import type { AppEntry } from '../types'
import { assetUrl } from './format'
import { shardFor } from './shard'

export interface AppDetailState {
  entry: AppEntry | null
  loading: boolean
  error: boolean
}

export function useAppDetail(slug: string | undefined): AppDetailState {
  const [entry, setEntry] = useState<AppEntry | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!slug) {
      setEntry(null)
      setLoading(false)
      setError(true)
      return
    }
    let cancelled = false
    setEntry(null)
    setLoading(true)
    setError(false)

    fetch(assetUrl(`data/detail/${shardFor(slug)}.json`))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<Record<string, AppEntry>>
      })
      .then((json) => {
        const found = json[slug]
        if (!found) throw new Error('not found')
        if (!cancelled) {
          setEntry(found)
          setLoading(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true)
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [slug])

  return { entry, loading, error }
}
