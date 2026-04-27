import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { formatEmployeePickLabel } from '../lib/employeeLabel.js'
import { useTranslation } from 'react-i18next'

export function UnmappedLogsPage() {
  const { t } = useTranslation()
  const [items, setItems] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [from, setFrom] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10))
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10))
  const [map, setMap] = useState({ deviceUserId: '', employeeId: '' })
  const [busy, setBusy] = useState(false)

  async function load() {
    setError('')
    setLoading(true)
    try {
      const [a, b] = await Promise.all([
        api.get('/biometric/logs/unmapped', { params: { from, to, limit: 300 } }),
        api.get('/employees'),
      ])
      setItems(a.data.items || [])
      setEmployees(b.data.items || [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.unmappedLogs.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function doMap(e) {
    e.preventDefault()
    if (!map.deviceUserId || !map.employeeId) return
    setError('')
    setBusy(true)
    try {
      await api.post('/biometric/map-pin', { deviceUserId: map.deviceUserId, employeeId: map.employeeId })
      setMap({ deviceUserId: '', employeeId: '' })
      load()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.unmappedLogs.errors.map'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.unmappedLogs.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.unmappedLogs.subtitle')}</div>
        </div>
        <button onClick={load} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800">
          {t('common.refresh')}
        </button>
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-4">
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.unmappedLogs.from')}</div>
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.unmappedLogs.to')}</div>
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="flex items-end">
          <button onClick={load} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
            {t('common.search')}
          </button>
        </div>
      </div>

      <form onSubmit={doMap} className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-4">
        <label className="block">
          <div className="text-sm font-medium text-slate-700">{t('pages.unmappedLogs.pinLabel')}</div>
          <input className="input" value={map.deviceUserId} onChange={(e) => setMap((p) => ({ ...p, deviceUserId: e.target.value }))} placeholder="1002" />
        </label>
        <label className="block md:col-span-2">
          <div className="text-sm font-medium text-slate-700">{t('pages.biometricLogs.filters.employee')}</div>
          <select className="input" value={map.employeeId} onChange={(e) => setMap((p) => ({ ...p, employeeId: e.target.value }))}>
            <option value="">{t('common.select')}</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>
                {formatEmployeePickLabel(e)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button disabled={busy} className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
            {busy ? t('common.saving') : t('pages.unmappedLogs.map')}
          </button>
        </div>
      </form>

      {error ? <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">{t('pages.unmappedLogs.columns.time')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.unmappedLogs.columns.pin')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.unmappedLogs.columns.type')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.unmappedLogs.columns.device')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={4}>
                  {t('common.loading')}
                </td>
              </tr>
            ) : items.length ? (
              items.map((x) => (
                <tr key={x._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-700">{new Date(x.timestamp).toLocaleString()}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{x.deviceUserId}</td>
                  <td className="px-4 py-3 text-slate-700">{x.type}</td>
                  <td className="px-4 py-3 text-slate-700">{x.device ? `${x.device.name} (${x.device.ip})` : '—'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={4}>
                  {t('pages.unmappedLogs.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

