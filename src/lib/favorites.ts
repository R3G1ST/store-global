import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'

const KEY = 'r3-favorites'

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

function write(value: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

export function useFavorites() {
  const { session, toggleStar } = useAuth()
  const [favorites, setFavorites] = useState<string[]>(read)

  useEffect(() => {
    const reload = () => setFavorites(read())
    window.addEventListener('storage', reload)
    window.addEventListener('r3-favorites', reload)
    return () => {
      window.removeEventListener('storage', reload)
      window.removeEventListener('r3-favorites', reload)
    }
  }, [])

  const isFavorite = useCallback(
    (slug: string) => favorites.includes(slug),
    [favorites],
  )

  const toggle = useCallback(
    (slug: string, repo?: string) => {
      const next = favorites.includes(slug)
        ? favorites.filter((item) => item !== slug)
        : [...favorites, slug]
      setFavorites(next)
      write(next)
      window.dispatchEvent(new Event('r3-favorites'))
      if (session && repo) void toggleStar(repo, next.includes(slug))
    },
    [favorites, session, toggleStar],
  )

  const add = useCallback(
    (slug: string) => {
      if (favorites.includes(slug)) return
      const next = [...favorites, slug]
      setFavorites(next)
      write(next)
      window.dispatchEvent(new Event('r3-favorites'))
    },
    [favorites],
  )

  const addMany = useCallback((slugs: string[]) => {
    setFavorites((previous) => {
      const next = [...new Set([...previous, ...slugs])]
      write(next)
      return next
    })
  }, [])

  return { favorites, isFavorite, toggle, add, addMany }
}
