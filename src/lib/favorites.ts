import { useEffect, useState } from 'react'

const KEY = 'r3-favorites'
const listeners = new Set<() => void>()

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

function write(next: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  for (const listener of listeners) listener()
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<string[]>(read)

  useEffect(() => {
    const update = () => setFavorites(read())
    listeners.add(update)
    window.addEventListener('storage', update)
    return () => {
      listeners.delete(update)
      window.removeEventListener('storage', update)
    }
  }, [])

  function toggle(slug: string) {
    const current = read()
    write(current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug])
  }

  return {
    favorites,
    toggle,
    isFavorite: (slug: string) => favorites.includes(slug),
  }
}
