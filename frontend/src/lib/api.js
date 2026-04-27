import axios from 'axios'

/** In dev, prefer `/api` + Vite proxy (see vite.config.js) so requests always hit hrms-production/backend. */
const API_BASE =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? '/api' : 'http://127.0.0.1:5002/api')

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
})

export function setAuthToken(token) {
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`
  else delete api.defaults.headers.common.Authorization
}

/** GET binary export with the same auth headers as JSON calls (plain <a href> downloads skip Bearer and 401). */
export async function downloadAuthenticatedBlob(relPath, fallbackFilename = 'export.xlsx') {
  try {
    const res = await api.get(relPath.replace(/^\//, ''), { responseType: 'blob' })
    const blob = res.data
    let name = fallbackFilename
    const cd = res.headers['content-disposition'] || ''
    const star = /filename\*=UTF-8''([^;\n]+)/i.exec(cd)
    const quoted = /filename="([^"]+)"/i.exec(cd)
    if (star) {
      try {
        name = decodeURIComponent(star[1])
      } catch {
        name = star[1]
      }
    } else if (quoted) {
      name = quoted[1]
    }
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.URL.revokeObjectURL(url)
  } catch (e) {
    const data = e?.response?.data
    if (data instanceof Blob) {
      const text = await data.text()
      let j
      try {
        j = JSON.parse(text)
      } catch {
        throw new Error(text?.slice(0, 200) || 'Download failed')
      }
      throw new Error(j.error || j.message || 'Download failed')
    }
    throw e
  }
}

