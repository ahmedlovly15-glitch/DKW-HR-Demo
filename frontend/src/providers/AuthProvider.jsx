import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, setAuthToken } from '../lib/api'

const AuthCtx = createContext(null)

function loadAuth() {
  try {
    const raw = localStorage.getItem('hrms_auth')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => loadAuth())

  // Auto-logout on 401 (stale token after reseed, server restart, etc.)
  useEffect(() => {
    const id = api.interceptors.response.use(
      (res) => res,
      (err) => {
        const status = err?.response?.status
        const url = String(err?.config?.url || '')
        const isLoginOrRegister =
          /\/auth\/login$/i.test(url) || /\/auth\/register-company$/i.test(url)
        const isPublicScratch = /\/scratch\/(play|reveal|desk)$/i.test(url)
        // Login failures and the public scratch card must not bounce the visitor to /login.
        if (status === 401 && !isLoginOrRegister && !isPublicScratch) {
          setAuth(null)
          if (typeof window !== 'undefined') window.location.href = '/login'
        }
        return Promise.reject(err)
      }
    )
    return () => api.interceptors.response.eject(id)
  }, [])

  useEffect(() => {
    setAuthToken(auth?.token || null)
    if (auth) localStorage.setItem('hrms_auth', JSON.stringify(auth))
    else localStorage.removeItem('hrms_auth')
  }, [auth])

  const value = useMemo(() => {
    const user = auth?.user || null
    const token = auth?.token || null

    return {
      user,
      token,
      isAuthed: Boolean(token),
      /** @param {{ email?: string, fingerprintPin?: string, password: string, companySlug?: string }} payload */
      async login(payload) {
        const body = { password: payload.password }
        if (payload.companySlug) body.companySlug = payload.companySlug
        if (payload.fingerprintPin != null && String(payload.fingerprintPin).trim() !== '') {
          body.fingerprintPin = String(payload.fingerprintPin).trim()
        } else if (payload.email) {
          body.email = payload.email
        } else {
          throw new Error('Fingerprint PIN is required')
        }
        const { data } = await api.post('/auth/login', body)
        setAuth({ token: data.token, user: data.user })
      },
      async registerCompany(payload) {
        const { data } = await api.post('/auth/register-company', payload)
        setAuth({ token: data.token, user: data.user })
      },
      logout() {
        setAuth(null)
      },
      setUserFields(fields) {
        setAuth((prev) => {
          if (!prev?.user) return prev
          return { ...prev, user: { ...prev.user, ...fields } }
        })
      },
    }
  }, [auth])

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

