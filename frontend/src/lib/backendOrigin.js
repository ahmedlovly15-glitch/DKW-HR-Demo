/** Backend origin for static files (e.g. /uploads) when API base is `/api` in dev. */
export function getBackendOrigin() {
  const apiUrl = import.meta.env.VITE_API_URL
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin
    } catch {
      /* fall through */
    }
  }
  if (import.meta.env.DEV) {
    return import.meta.env.VITE_BACKEND_ORIGIN || 'http://127.0.0.1:5002'
  }
  if (typeof window !== 'undefined') return window.location.origin
  return ''
}

export function employeeDocPublicUrl(storedName) {
  if (!storedName) return ''
  const apiUrl = import.meta.env.VITE_API_URL || ''
  if (import.meta.env.DEV && (apiUrl === '/api' || !/^https?:\/\//i.test(String(apiUrl)))) {
    return `/uploads/employee-docs/${encodeURIComponent(storedName)}`
  }
  return `${getBackendOrigin()}/uploads/employee-docs/${encodeURIComponent(storedName)}`
}
