import { createContext, useContext, useMemo, useState } from 'react'

const ToastCtx = createContext(null)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const api = useMemo(() => {
    function push(type, message, { ttlMs = 3500 } = {}) {
      const id = Math.random().toString(36).slice(2)
      setItems((p) => [...p, { id, type, message }])
      setTimeout(() => {
        setItems((p) => p.filter((x) => x.id !== id))
      }, ttlMs)
    }
    return {
      success: (m, o) => push('success', m, o),
      error: (m, o) => push('error', m, o),
      info: (m, o) => push('info', m, o),
    }
  }, [])

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="fixed bottom-4 left-4 right-4 z-[999] flex flex-col gap-2 md:left-auto md:right-4 md:w-[380px]">
        {items.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border px-3 py-2 text-sm shadow-sm backdrop-blur ${
              t.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : t.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export function useToast() {
  const v = useContext(ToastCtx)
  if (!v) throw new Error('useToast must be used within ToastProvider')
  return v
}

