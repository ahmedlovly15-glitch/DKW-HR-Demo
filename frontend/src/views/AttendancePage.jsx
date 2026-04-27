import { useEffect, useMemo, useState } from 'react'
import { api, downloadAuthenticatedBlob } from '../lib/api'
import { formatEmployeePickLabel } from '../lib/employeeLabel.js'
import { useTranslation } from 'react-i18next'

export function AttendancePage() {
  const { t } = useTranslation()
  const [items, setItems] = useState([])
  const [sheet, setSheet] = useState({ items: [], page: 1, pages: 1, total: 0, limit: 100, loading: false })
  const [employees, setEmployees] = useState([])
  const [employeeId, setEmployeeId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [policy, setPolicy] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportingSummary, setExportingSummary] = useState(false)
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [tab, setTab] = useState('employee') // employee | sheet

  async function loadPolicy() {
    try {
      const { data } = await api.get('/settings')
      setPolicy(data.item?.attendance || null)
    } catch {
      setPolicy(null)
    }
  }

  async function load() {
    setError('')
    setLoading(true)
    try {
      const params = employeeId ? { employeeId } : {}
      const { data } = await api.get('/attendance', { params })
      const sorted = (data.items || []).slice().sort((a, b) => String(a.day || '').localeCompare(String(b.day || '')))
      setItems(sorted)
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.attendance.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let alive = true
    async function boot() {
      try {
        await loadPolicy()
        const { data } = await api.get('/employees', { params: { limit: 200, page: 1 } })
        if (!alive) return
        setEmployees(data.items || [])
        const first = data.items?.[0]?._id
        if (first) setEmployeeId(first)
      } catch {
        // ignore
      } finally {
        if (alive) load()
      }
    }
    boot()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId])

  async function loadSheet(next = {}) {
    setError('')
    setSheet((s) => ({ ...s, loading: true }))
    try {
      const params = {
        month,
        page: next.page || sheet.page || 1,
        limit: next.limit || sheet.limit || 100,
      }
      if (branchId) params.branchId = branchId
      if (employeeId) params.employeeId = employeeId
      const { data } = await api.get('/attendance/report/daily-sheet', { params })
      setSheet({
        items: data.items || [],
        page: data.page || 1,
        pages: data.pages || 1,
        total: data.total || 0,
        limit: data.limit || params.limit,
        loading: false,
      })
    } catch (e) {
      setSheet((s) => ({ ...s, loading: false }))
      setError(e?.response?.data?.error || e?.message || t('pages.attendance.errors.report'))
    }
  }

  const today = new Date().toISOString().slice(0, 10)
  const hours = useMemo(() => (m) => Math.round(((Number(m || 0) / 60) * 10)) / 10, [])
  const statusLabel = useMemo(
    () => (s) => {
      const key = String(s || '')
      if (!key) return '—'
      return t(`pages.attendance.status.${key}`, { defaultValue: key })
    },
    [t]
  )

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.attendance.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.attendance.subtitleHrConsole')}</div>
          <p className="mt-2 max-w-2xl text-xs text-slate-500">{t('pages.attendance.deviceOnlyNote')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setError('')
              setExporting(true)
              try {
                const q = new URLSearchParams({ month })
                if (employeeId) q.set('employeeId', employeeId)
                await downloadAuthenticatedBlob(`attendance/export/excel?${q}`, `attendance_${month}.xlsx`)
              } catch (e) {
                setError(e?.message || t('pages.attendance.errors.report'))
              } finally {
                setExporting(false)
              }
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {exporting ? t('common.loading') : t('common.exportExcel')}
          </button>
          <button
            type="button"
            disabled={exportingSummary}
            onClick={async () => {
              setError('')
              setExportingSummary(true)
              try {
                const q = new URLSearchParams({ month })
                if (employeeId) q.set('employeeId', employeeId)
                await downloadAuthenticatedBlob(
                  `attendance/export/summary-excel?${q}`,
                  `attendance_summary_${month}.xlsx`
                )
              } catch (e) {
                setError(e?.message || t('pages.attendance.errors.report'))
              } finally {
                setExportingSummary(false)
              }
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {exportingSummary ? t('common.loading') : t('pages.attendance.exportSummaryExcel')}
          </button>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="mt-4">
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2">
          <TabBtn active={tab === 'employee'} onClick={() => setTab('employee')}>
            {t('pages.attendance.tabs.employee')}
          </TabBtn>
          <TabBtn
            active={tab === 'sheet'}
            onClick={() => {
              setTab('sheet')
              loadSheet({ page: 1 })
            }}
          >
            {t('pages.attendance.tabs.sheet')}
          </TabBtn>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        {policy ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            Policy: start {String(policy.workStartHour ?? 9).padStart(2, '0')}:{String(policy.workStartMinute ?? 0).padStart(2, '0')}
            {' · '}grace {policy.graceMinutes ?? 15}m
          </div>
        ) : null}
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.biometricLogs.filters.employee')}</div>
          <select className="input" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">{t('common.select')}</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>
                {formatEmployeePickLabel(e)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.attendance.branch')}</div>
          <input
            className="input"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            placeholder={t('pages.attendance.branchPlaceholder')}
          />
        </label>
        <label className="block">
          <div className="text-xs font-medium text-slate-600">{t('pages.attendance.month')}</div>
          <input className="input" value={month} onChange={(e) => setMonth(e.target.value)} placeholder="YYYY-MM" />
        </label>
        <button
          onClick={async () => {
            setError('')
            setLoading(true)
            try {
              const params = employeeId ? { month, employeeId } : { month }
              const { data } = await api.get('/attendance/report/monthly', { params })
              const sorted = (data.items || []).slice().sort((a, b) => String(a.day || '').localeCompare(String(b.day || '')))
              setItems(sorted)
            } catch (e) {
              setError(e?.response?.data?.error || e?.message || t('pages.attendance.errors.report'))
            } finally {
              setLoading(false)
            }
          }}
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          {t('pages.attendance.loadMonth')}
        </button>
        {tab === 'sheet' ? (
          <button
            onClick={() => loadSheet({ page: 1 })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            {t('pages.attendance.loadSheet')}
          </button>
        ) : null}
        <button
          onClick={async () => {
            setError('')
            setLoading(true)
            try {
              await api.post('/attendance/recalc', { month, employeeId: employeeId || undefined })
              const params = employeeId ? { employeeId } : {}
              const { data } = await api.get('/attendance', { params })
              const sorted = (data.items || []).slice().sort((a, b) => String(a.day || '').localeCompare(String(b.day || '')))
              setItems(sorted)
            } catch (e) {
              setError(e?.response?.data?.error || e?.message || t('pages.attendance.errors.recalc'))
            } finally {
              setLoading(false)
            }
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          {t('common.recalculate')}
        </button>
      </div>

      {tab === 'employee' ? (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-transparent">
          <table className="w-full text-left text-sm">
            <thead className="bg-transparent text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.columns.day')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.columns.checkIn')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.columns.checkOut')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.columns.worked')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.columns.late')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.columns.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td className="px-4 py-4 text-slate-600" colSpan={6}>
                    {t('common.loading')}
                  </td>
                </tr>
              ) : items.length ? (
                items.map((a) => (
                  <tr key={a._id} className={a.day === today ? 'bg-slate-50/60' : ''}>
                    <td className="px-4 py-3 font-medium text-slate-900">{a.day}</td>
                    <td className="px-4 py-3 text-slate-700">{a.checkInAt ? fmt(a.checkInAt) : '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{a.checkOutAt ? fmt(a.checkOutAt) : '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{hours(a.minutesWorked || 0)}</td>
                    <td className="px-4 py-3 text-slate-700">{hours(a.lateMinutes || 0)}</td>
                    <td className="px-4 py-3 text-slate-700">{statusLabel(a.status)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-4 py-4 text-slate-600" colSpan={6}>
                    {t('pages.attendance.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-transparent">
          <table className="w-full text-left text-sm">
            <thead className="bg-transparent text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.code')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.name')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.position')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.day')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.in')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.out')}</th>
                <th className="px-4 py-3 font-medium">{t('pages.attendance.sheet.columns.hours')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sheet.loading ? (
                <tr>
                  <td className="px-4 py-4 text-slate-600" colSpan={7}>
                    {t('common.loading')}
                  </td>
                </tr>
              ) : sheet.items.length ? (
                sheet.items.map((r, idx) => (
                  <tr key={`${r.employeeId}_${r.day}_${idx}`}>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.fingerPrintCode || '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{r.name || '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{r.position || '—'}</td>
                    <td className="px-4 py-3 text-slate-700">{r.day}</td>
                    <td className={`px-4 py-3 text-slate-700 ${r.status === 'OFF' ? 'bg-red-600 text-white font-bold' : ''}`}>
                      {r.inAt ? fmt(r.inAt) : r.status === 'OFF' ? 'OFF' : '—'}
                    </td>
                    <td className={`px-4 py-3 text-slate-700 ${r.status === 'OFF' ? 'bg-red-600 text-white font-bold' : ''}`}>
                      {r.outAt ? fmt(r.outAt) : r.status === 'OFF' ? 'OFF' : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.status === 'OFF' ? '—' : hours(r.minutesWorked)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-4 py-4 text-slate-600" colSpan={7}>
                    {t('pages.attendance.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-transparent px-3 py-2 text-xs text-slate-600">
            <div>
              {sheet.total ? `${sheet.total} · page ${sheet.page}/${sheet.pages}` : '0'}
            </div>
            <div className="flex items-center gap-2">
              <select
                className="input !py-1.5 !text-xs"
                value={sheet.limit}
                onChange={(e) => {
                  const n = Number(e.target.value || 100)
                  setSheet((s) => ({ ...s, limit: n }))
                  loadSheet({ page: 1, limit: n })
                }}
              >
                {[50, 100, 200, 500].map((n) => (
                  <option key={n} value={n}>
                    {n}/page
                  </option>
                ))}
              </select>
              <button
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                disabled={sheet.page <= 1}
                onClick={() => loadSheet({ page: Math.max(1, sheet.page - 1) })}
              >
                Prev
              </button>
              <button
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                disabled={sheet.page >= sheet.pages}
                onClick={() => loadSheet({ page: Math.min(sheet.pages, sheet.page + 1) })}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function fmt(d) {
  try {
    return new Date(d).toLocaleTimeString()
  } catch {
    return String(d)
  }
}

function TabBtn({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
        active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  )
}
