import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

const logoUrl = `${import.meta.env.BASE_URL}dkw-tanta-theme.jpg`

function formatCairo(iso) {
  if (!iso) return 'لسه'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'لسه'
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function ScratchDeskPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await api.get('/scratch/desk')
      setData(res.data)
      setError('')
    } catch (err) {
      setError(err?.response?.data?.error || 'مش قادرين نحمّل المتابعة.')
    }
  }, [])

  useEffect(() => {
    const previous = document.title
    document.title = 'متابعة خربش واكسب'
    return () => {
      document.title = previous
    }
  }, [])

  useEffect(() => {
    load()
    const id = window.setInterval(load, 20000)
    return () => window.clearInterval(id)
  }, [load])

  const players = useMemo(() => {
    const rows = data?.players || []
    const needle = query.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) => {
      const phone = String(row.phone || '')
      const name = String(row.customerName || '').toLowerCase()
      return phone.includes(needle) || name.includes(needle)
    })
  }, [data, query])

  const counts = [
    ['استخدموا', data?.used],
    ['خربشوا', data?.revealed],
    ['الباقي', data?.remaining],
  ]

  return (
    <div dir="rtl" lang="ar" className="min-h-screen bg-[#f6b400] text-[#1a1208]">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={logoUrl}
              alt="DKW Akademie فرع طنطا"
              className="h-16 w-16 rounded-2xl object-cover shadow-md"
              draggable={false}
            />
            <div>
              <h1 className="text-2xl font-black sm:text-3xl">متابعة خربش واكسب</h1>
              <p className="text-base font-bold">فرع طنطا</p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            className="rounded-2xl bg-[#1a1208] px-4 py-2 text-sm font-black text-[#f6b400]"
          >
            تحديث
          </button>
        </header>

        {error ? <div className="rounded-2xl bg-rose-950/10 px-4 py-3 text-sm text-rose-950">{error}</div> : null}

        {!data && !error ? <div className="text-center text-sm font-bold">لحظات...</div> : null}

        {data ? (
          <>
            <section className="grid grid-cols-3 gap-2">
              {counts.map(([label, value]) => (
                <div key={label} className="rounded-3xl border border-[#1a1208]/15 bg-white/40 px-3 py-3 text-center">
                  <div className="text-sm font-medium">{label}</div>
                  <div className="mt-1 text-3xl font-black">{value ?? 0}</div>
                </div>
              ))}
            </section>

            <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(data.byDiscount || []).map((row) => (
                <div
                  key={row.discountPercent}
                  className="rounded-3xl border border-[#1a1208]/15 bg-white/40 px-3 py-3 text-center"
                >
                  <div className="text-sm font-bold">{row.discountLabel}</div>
                  <div className="mt-1 text-2xl font-black">
                    {row.remaining} من {row.total}
                  </div>
                </div>
              ))}
            </section>

            <section className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(data.byPrize || []).map((row) => (
                <div
                  key={`${row.discountPercent}-${row.gift || 'plain'}`}
                  className="flex items-center justify-between rounded-3xl border border-[#1a1208]/15 bg-white/40 px-4 py-3"
                >
                  <div className="font-bold">{row.label}</div>
                  <div className="text-xl font-black">
                    {row.remaining} من {row.total}
                  </div>
                </div>
              ))}
            </section>

            <input
              className="w-full rounded-2xl border border-[#1a1208]/20 bg-white/70 px-4 py-3 text-[#1a1208] outline-none placeholder:text-[#1a1208]/40 focus:border-[#1a1208]"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="دور بالاسم أو الموبايل"
            />

            <div className="overflow-x-auto rounded-3xl border border-[#1a1208]/15 bg-white/45">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-[#1a1208]/70">
                    <th className="px-3 py-2 text-start font-medium">الاسم</th>
                    <th className="px-3 py-2 text-start font-medium">الموبايل</th>
                    <th className="px-3 py-2 text-start font-medium">الخصم</th>
                    <th className="px-3 py-2 text-start font-medium">الهدية</th>
                    <th className="px-3 py-2 text-start font-medium">وقت الخدش</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((row) => (
                    <tr key={row.voided ? `removed-${row.phone}` : row.slot} className="border-t border-[#1a1208]/10">
                      <td className="px-3 py-2 font-semibold">{row.customerName || '—'}</td>
                      <td className="px-3 py-2 font-mono" dir="ltr">
                        {row.phone}
                      </td>
                      <td className="px-3 py-2">{row.voided ? `${row.discountLabel} · اتلغى` : row.discountLabel}</td>
                      <td className="px-3 py-2">{row.voided ? `${row.gift || '—'} · اتلغى` : row.gift || '—'}</td>
                      <td className="px-3 py-2">{row.revealedAt ? formatCairo(row.revealedAt) : 'لسه'}</td>
                    </tr>
                  ))}
                  {players.length === 0 ? (
                    <tr>
                      <td className="px-3 py-6 text-center" colSpan={5}>
                        {query.trim() ? 'مفيش نتايج.' : 'لسه محدش لعب.'}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
