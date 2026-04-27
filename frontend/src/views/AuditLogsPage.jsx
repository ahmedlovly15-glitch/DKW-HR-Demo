import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'

export function AuditLogsPage() {
  const { t } = useTranslation()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(() => {
    const now = new Date()
    const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
    const to = new Date().toISOString().slice(0, 10)
    return { from, to, action: '', entity: '' }
  })

  function setF(k, v) {
    setFilters((p) => ({ ...p, [k]: v }))
  }

  async function load() {
    setError('')
    setLoading(true)
    try {
      const params = { limit: 300 }
      if (filters.from) params.from = filters.from
      if (filters.to) params.to = filters.to
      if (filters.action) params.action = filters.action
      if (filters.entity) params.entity = filters.entity
      const { data } = await api.get('/audit-logs', { params })
      setItems(data.items || [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.auditLogs.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.auditLogs.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.auditLogs.subtitle')}</div>
        </div>
        <button onClick={load} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800">
          {t('common.refresh')}
        </button>
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-4">
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.auditLogs.from')}</div>
          <input className="input" type="date" value={filters.from} onChange={(e) => setF('from', e.target.value)} />
        </label>
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.auditLogs.to')}</div>
          <input className="input" type="date" value={filters.to} onChange={(e) => setF('to', e.target.value)} />
        </label>
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.auditLogs.action')}</div>
          <input
            className="input"
            value={filters.action}
            onChange={(e) => setF('action', e.target.value)}
            placeholder={t('pages.auditLogs.placeholders.action')}
          />
        </label>
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.auditLogs.entity')}</div>
          <input
            className="input"
            value={filters.entity}
            onChange={(e) => setF('entity', e.target.value)}
            placeholder={t('pages.auditLogs.placeholders.entity')}
          />
        </label>
      </div>

      {error ? <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">{t('pages.auditLogs.columns.time')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.auditLogs.columns.actor')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.auditLogs.columns.action')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.auditLogs.columns.entity')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.auditLogs.columns.entityId')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={5}>
                  {t('common.loading')}
                </td>
              </tr>
            ) : items.length ? (
              items.map((x) => (
                <tr key={x._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-700">{new Date(x.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-slate-700">{x.actor ? `${x.actor.name} (${x.actor.email})` : '—'}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{x.action}</td>
                  <td className="px-4 py-3 text-slate-700">{x.entity}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{x.entityId || '—'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={5}>
                  {t('pages.auditLogs.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

