import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../providers/AuthProvider'

/**
 * @param {string[]} [roles] — legacy built-in role names (Admin, HR, …)
 * @param {string} [permission] — effective permission from login (custom roles); access if role OR permission matches
 */
export function ProtectedRoute({ roles, permission }) {
  const { isAuthed, user } = useAuth()
  const loc = useLocation()

  if (!isAuthed) return <Navigate to="/login" replace />

  if (user?.mustChangePassword && loc.pathname !== '/first-password') {
    return <Navigate to="/first-password" replace />
  }
  if (!user?.mustChangePassword && loc.pathname === '/first-password') {
    return <Navigate to="/" replace />
  }

  const perms = user?.permissions
  const hasPerm = Boolean(permission && Array.isArray(perms) && perms.includes(permission))
  const roleOk = roles?.length ? roles.includes(user?.role) : false

  if (roles?.length && permission) {
    if (!roleOk && !hasPerm) return <Navigate to="/" replace />
  } else if (roles?.length) {
    if (!roleOk) return <Navigate to="/" replace />
  } else if (permission) {
    if (!hasPerm) return <Navigate to="/" replace />
  }

  return <Outlet />
}
