import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  authConfigured,
  consumeHashSession,
  fetchMe,
  fetchMyRepos,
  fetchMyStars,
  loginUrl,
  logoutSession,
  persistSession,
  setStar,
  storedSession,
  type AuthUser,
} from './auth'
import type { GhRepo } from './github'

interface AuthValue {
  ready: boolean
  configured: boolean
  user: AuthUser | null
  session: string | null
  error: boolean
  login: () => void
  logout: () => Promise<void>
  toggleStar: (repo: string, on: boolean) => Promise<boolean>
  loadRepos: () => Promise<GhRepo[]>
  loadStars: () => Promise<GhRepo[]>
}

const AuthContext = createContext<AuthValue>({
  ready: true,
  configured: false,
  user: null,
  session: null,
  error: false,
  login: () => {},
  logout: async () => {},
  toggleStar: async () => false,
  loadRepos: async () => [],
  loadStars: async () => [],
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<string | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    const consumed = consumeHashSession()
    const initial = consumed.session || storedSession()
    if (consumed.session) persistSession(consumed.session)
    if (consumed.error) setError(true)
    setSession(initial)
    if (!initial) setReady(true)
  }, [])

  useEffect(() => {
    if (!session) {
      setUser(null)
      return
    }
    let cancelled = false
    fetchMe(session)
      .then((profile) => {
        if (cancelled) return
        if (!profile) {
          persistSession(null)
          setSession(null)
          setUser(null)
        } else {
          setUser(profile)
        }
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [session])

  const login = useCallback(() => {
    if (!authConfigured) return
    window.location.href = loginUrl()
  }, [])

  const logout = useCallback(async () => {
    if (session) await logoutSession(session)
    persistSession(null)
    setSession(null)
    setUser(null)
  }, [session])

  const toggleStar = useCallback(
    async (repo: string, on: boolean) => {
      if (!session) return false
      return setStar(session, repo, on)
    },
    [session],
  )

  const loadRepos = useCallback(async () => {
    if (!session) return []
    return fetchMyRepos(session)
  }, [session])

  const loadStars = useCallback(async () => {
    if (!session) return []
    return fetchMyStars(session)
  }, [session])

  const value = useMemo(
    () => ({
      ready,
      configured: authConfigured,
      user,
      session,
      error,
      login,
      logout,
      toggleStar,
      loadRepos,
      loadStars,
    }),
    [ready, user, session, error, login, logout, toggleStar, loadRepos, loadStars],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  return useContext(AuthContext)
}
