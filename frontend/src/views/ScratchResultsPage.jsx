import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'

function formatWhen(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString()
}

export function ScratchResultsPage() {
  const { t } = useTranslation()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const publicUrl = typeof window !== 'undefined' ? `${window.location.origin}/scratch` : '/scratch'

  useEffect(() => {
    let alive = true
    api
      .get('/scratch/cards')
      .then((res) => {
        if (alive) setData(res.data)
      })
      .catch((err) => {
        if (alive) setError(err?.response?.data?.error || t('pages.scratchResults.loadError'))
      })
    return () => {
      alive = false
    }
  }, [t])

  const cards = useMemo(() => {
    const rows = data?.cards || []
    const needle = query.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((row) => {
      const phone = String(row.phone || '')
      const name = String(row.customerName || '').toLowerCase()
      return phone.includes(needle) || name.includes(needle)
    })
  }, [data, query])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-white">{t('pages.scratchResults.title')}</h1>
        <p className="mt-1 text-sm text-white/70">{t('pages.scratchResults.subtitle')}</p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm">
        <div className="text-white/60">{t('pages.scratchResults.publicLink')}</div>
        <a className="mt-1 block break-all font-medium text-amber-200" href={publicUrl}>
          {publicUrl}
        </a>
      </div>

      {error ? <div className="glass-alert px-4 py-3 text-sm">{error}</div> : null}

      {data ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[
              ['used', data.used],
              ['revealed', data.revealed],
              ['remaining', data.remaining],
            ].map(([key, value]) => (
              <div key={key} className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
                <div className="text-xs text-white/60">{t(`pages.scratchResults.${key}`)}</div>
                <div className="mt-1 text-2xl font-semibold text-white">{value}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(data.byDiscount || []).map((row) => (
              <div key={row.discountPercent} className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
                <div className="text-xs text-white/60">{row.discountLabel}</div>
                <div className="mt-1 text-2xl font-semibold text-white">
                  {row.remaining} / {row.total}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <input
        className="input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('pages.scratchResults.search')}
      />

      <div className="glass-table-wrap overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-white/70">
              <th className="px-3 py-2 text-start font-medium">#</th>
              <th className="px-3 py-2 text-start font-medium">{t('pages.scratchResults.name')}</th>
              <th className="px-3 py-2 text-start font-medium">{t('pages.scratchResults.phone')}</th>
              <th className="px-3 py-2 text-start font-medium">{t('pages.scratchResults.discount')}</th>
              <th className="px-3 py-2 text-start font-medium">{t('pages.scratchResults.gift')}</th>
              <th className="px-3 py-2 text-start font-medium">{t('pages.scratchResults.state')}</th>
              <th className="px-3 py-2 text-start font-medium">{t('pages.scratchResults.revealed')}</th>
            </tr>
          </thead>
          <tbody>
            {cards.map((row) => {
              let state = t('pages.scratchResults.available')
              if (row.revealed) state = t('pages.scratchResults.stateRevealed')
              else if (row.phone) state = t('pages.scratchResults.stateAssigned')
              return (
                <tr key={row.slot} className="border-t border-white/10">
                  <td className="px-3 py-2 text-white/80">{row.slot}</td>
                  <td className="px-3 py-2 text-white">{row.customerName || '—'}</td>
                  <td className="px-3 py-2 font-mono text-white" dir="ltr">
                    {row.phone || '—'}
                  </td>
                  <td className="px-3 py-2 text-white">{row.discountLabel}</td>
                  <td className="px-3 py-2 text-white">{row.gift || '—'}</td>
                  <td className="px-3 py-2 text-white">{state}</td>
                  <td className="px-3 py-2 text-white/70">{formatWhen(row.revealedAt)}</td>
                </tr>
              )
            })}
            {data && cards.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-white/60" colSpan={7}>
                  {t('pages.scratchResults.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  )
}
