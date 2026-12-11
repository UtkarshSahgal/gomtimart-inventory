import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { DEMO_PASSWORD } from './demo'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
    const onExpired = () => setUser(null)
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  const login = useCallback(async (email, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { email, password } })
    setUser(d.user)
  }, [])

  // Signing in as another demo account replaces the session cookie, so this is a full role switch.
  const loginDemo = useCallback((email) => login(email, DEMO_PASSWORD), [login])

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }, [])

  // After the profile changes, reload the signed-in user so the top bar shows the new name.
  const refresh = useCallback(() => api('/auth/me').then((d) => setUser(d.user)), [])

  const value = useMemo(
    () => ({ user, loading, login, loginDemo, logout, refresh }),
    [user, loading, login, loginDemo, logout, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- hook lives next to its provider
export const useAuth = () => useContext(AuthContext)
