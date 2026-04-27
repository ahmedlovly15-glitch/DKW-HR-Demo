import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'

export function NotificationBell() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const wrapRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/notifications/me')
      setItems(data.items || [])
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const id = window.setInterval(load, 60000)
    return () => window.clearInterval(id)
  }, [load])

  useEffect(() => {
    function onDocClick(e) {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [])

  const unread = items.filter((x) => !x.readAt).length

  async function markRead(nid) {
    try {
      await api.patch(`/notifications/${nid}/read`)
      load()
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v)
          if (!open) load()
        }}
        className="relative inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-sm font-medium text-white ring-1 ring-white/15 backdrop-blur hover:bg-white/15"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="h-4 w-4" aria-hidden />
        <span className="sr-only">{t('shell.notifications.title')}</span>
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className="absolute end-0 z-[80] mt-2 w-[min(100vw-2rem,22rem)] rounded-2xl border border-white/15 bg-slate-900/95 p-2 shadow-xl ring-1 ring-white/10 backdrop-blur-md"
          role="menu"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-2 pb-2">
            <span className="text-xs font-semibold text-white/90">{t('shell.notifications.title')}</span>
            <button type="button" className="text-xs text-sky-300 hover:underline" onClick={() => load()}>
              {t('common.refresh')}
            </button>
          </div>
          <div className="max-h-[min(60vh,320px)] overflow-y-auto">
            {loading ? (
              <div className="px-2 py-4 text-center text-xs text-white/60">{t('common.loading')}</div>
            ) : items.length ? (
              <ul className="mt-1 space-y-1">
                {items.map((n) => (
                  <li key={n._id}>
                    <div
                      className={`rounded-xl px-2 py-2 text-left text-xs ${
                        n.readAt ? 'text-white/70' : 'bg-white/[0.07] text-white'
                      }`}
                    >
                      <div className="font-semibold">{n.title}</div>
                      {n.message ? <div className="mt-0.5 text-white/80">{n.message}</div> : null}
                      <div className="mt-1 flex flex-wrap gap-2">
                        {n.meta?.leaveId ? (
                          <Link
                            to="/leaves"
                            className="text-sky-300 hover:underline"
                            onClick={() => setOpen(false)}
                          >
                            {t('shell.notifications.viewLeaves')}
                          </Link>
                        ) : null}
                        {!n.readAt ? (
                          <button
                            type="button"
                            className="text-white/60 hover:text-white hover:underline"
                            onClick={() => markRead(n._id)}
                          >
                            {t('shell.notifications.markRead')}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-2 py-6 text-center text-xs text-white/55">{t('shell.notifications.empty')}</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
