import { useEffect, useMemo, useState } from 'react'
import { api, downloadAuthenticatedBlob } from '../lib/api'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'

export function PayrollPage() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const isHR = useMemo(() => ['Admin', 'HR'].includes(user?.role), [user])
  const isAdmin = user?.role === 'Admin'
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [items, setItems] = useState([])
  const [attSummary, setAttSummary] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [attBusy, setAttBusy] = useState(false)

  async function load() {
    setError('')
    setLoading(true)
    try {
      const { data } = isHR ? await api.get('/payroll', { params: { month } }) : await api.get('/payroll/me')
      setItems(data.items || [])
      if (isHR) {
        try {
          const { data: att } = await api.get('/attendance/report/payroll-monthly', { params: { month } })
          setAttSummary(att.items || [])
        } catch {
          setAttSummary([])
        }
      } else {
        setAttSummary([])
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.payroll.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHR, month])

  async function generate() {
    setError('')
    try {
      setBusy(true)
      await api.post('/payroll/generate', { month })
      load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.payroll.errors.generate'))
    } finally {
      setBusy(false)
    }
  }

  async function approve() {
    setError('')
    try {
      setBusy(true)
      await api.post(`/payroll/${encodeURIComponent(month)}/approve`)
      load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || 'Failed to approve')
    } finally {
      setBusy(false)
    }
  }

  async function lock() {
    setError('')
    try {
      setBusy(true)
      await api.post(`/payroll/${encodeURIComponent(month)}/lock`)
      load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || 'Failed to lock')
    } finally {
      setBusy(false)
    }
  }

  async function closeMonth() {
    setError('')
    try {
      setAttBusy(true)
      await api.post(`/payroll/${encodeURIComponent(month)}/close`)
      await load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || 'Failed to prepare month')
    } finally {
      setAttBusy(false)
    }
  }

  const monthItems = useMemo(() => (items || []).filter((x) => x.month === month), [items, month])
  const monthStatus = useMemo(() => {
    const sts = new Set(monthItems.map((x) => x.status || 'Draft'))
    if (sts.has('Locked')) return 'Locked'
    if (sts.has('Approved')) return 'Approved'
    if (sts.has('Draft')) return 'Draft'
    return 'Draft'
  }, [monthItems])

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.payroll.title')}</div>
          <div className="mt-1 text-sm text-slate-600">
            {isHR ? t('pages.payroll.subtitleHR') : t('pages.payroll.subtitleMe')}
          </div>
        </div>
        {isHR ? (
          <div className="flex items-end gap-2">
            <label className="block">
              <div className="text-xs font-medium text-slate-600">{t('pages.payroll.month')}</div>
              <input className="input" value={month} onChange={(e) => setMonth(e.target.value)} placeholder="YYYY-MM" />
            </label>
            <button
              onClick={closeMonth}
              disabled={attBusy}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {attBusy ? t('common.loading') : t('pages.payroll.close')}
            </button>
            <button
              onClick={generate}
              disabled={busy}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {t('pages.payroll.generate')}
            </button>
            <button
              onClick={approve}
              disabled={busy || monthStatus === 'Approved' || monthStatus === 'Locked'}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {t('pages.payroll.approve')}
            </button>
            {isAdmin ? (
              <button
                onClick={lock}
                disabled={busy || monthStatus !== 'Approved'}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {t('pages.payroll.lock')}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      ) : null}

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">{t('pages.payroll.columns.month')}</th>
              {isHR ? <th className="px-4 py-3 font-medium">{t('pages.payroll.columns.employee')}</th> : null}
              <th className="px-4 py-3 font-medium">{t('pages.payroll.columns.base')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.payroll.columns.deductions')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.payroll.columns.bonuses')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.payroll.columns.net')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.payroll.status')}</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={isHR ? 8 : 7}>
                  {t('common.loading')}
                </td>
              </tr>
            ) : items.length ? (
              items.map((p) => (
                <tr key={p._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{p.month}</td>
                  {isHR ? <td className="px-4 py-3 text-slate-700">{p.employee?.name || '—'}</td> : null}
                  <td className="px-4 py-3 text-slate-700">{p.baseSalary}</td>
                  <td className="px-4 py-3 text-slate-700">{p.deductions}</td>
                  <td className="px-4 py-3 text-slate-700">{p.bonuses}</td>
                  <td className="px-4 py-3 text-slate-700">{p.netSalary}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-700">{p.status || 'Draft'}</td>
                  <td className="px-4 py-3">
                    {p.pdfPath ? (
                      <a
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        href={(import.meta.env.VITE_BACKEND_ORIGIN || 'http://127.0.0.1:5000') + p.pdfPath}
                        target="_blank"
                        rel="noreferrer"
                      >
                        PDF
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500">—</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={isHR ? 8 : 7}>
                  {t('pages.payroll.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isHR ? (
        <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
            <div className="text-sm font-semibold text-slate-800">{t('pages.payroll.attendanceSummaryTitle')}</div>
            <button
              type="button"
              disabled={exportBusy}
              onClick={async () => {
                setError('')
                setExportBusy(true)
                try {
                  const q = new URLSearchParams({ month })
                  await downloadAuthenticatedBlob(`attendance/export/payroll-monthly-excel?${q}`, `payroll_attendance_${month}.xlsx`)
                } catch (e) {
                  setError(e?.message || t('pages.payroll.errors.load'))
                } finally {
                  setExportBusy(false)
                }
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {t('pages.payroll.exportAttendanceExcel')}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-white text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.employee')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.code')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.worked')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.overtime')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.late')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.earlyLeave')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.payroll.attendanceColumns.incomplete')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={7}>
                      {t('common.loading')}
                    </td>
                  </tr>
                ) : attSummary.length ? (
                  attSummary.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                      <td className="px-4 py-3 text-slate-700">{r.employeeCode || r.biometricUserId || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">{r.workedHours}</td>
                      <td className="px-4 py-3 text-slate-700">{r.overtimeHours}</td>
                      <td className="px-4 py-3 text-slate-700">{r.lateHours}</td>
                      <td className="px-4 py-3 text-slate-700">{r.earlyLeaveHours}</td>
                      <td className="px-4 py-3 text-slate-700">{r.incompleteDays}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={7}>
                      —
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {isHR ? (
        <div className="mt-4">
          <button
            type="button"
            disabled={exportBusy}
            onClick={async () => {
              setError('')
              setExportBusy(true)
              try {
                const q = new URLSearchParams({ month })
                await downloadAuthenticatedBlob(`payroll/export/excel?${q}`, `payroll_${month}.xlsx`)
              } catch (e) {
                setError(e?.message || t('pages.payroll.errors.load'))
              } finally {
                setExportBusy(false)
              }
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {t('pages.payroll.exportExcel')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

