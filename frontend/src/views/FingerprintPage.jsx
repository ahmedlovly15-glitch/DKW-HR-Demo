import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'
import { useToast } from '../components/ToastProvider.jsx'
import { formatEmployeePickLabel } from '../lib/employeeLabel.js'

export function FingerprintPage() {
  const { t } = useTranslation()
  const toast = useToast()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [branches, setBranches] = useState([])
  const [employees, setEmployees] = useState([])

  const [devices, setDevices] = useState([])
  const [statusRows, setStatusRows] = useState([])
  const [scheduler, setScheduler] = useState({ enabled: true, intervalMinutes: 2, schedule: null })
  const [savingScheduler, setSavingScheduler] = useState(false)

  const [busyId, setBusyId] = useState('')
  const [syncingAll, setSyncingAll] = useState(false)
  const [relinking, setRelinking] = useState(false)
  const [fullResync, setFullResync] = useState(false)

  const [deviceForm, setDeviceForm] = useState({
    name: '',
    ip: '',
    port: 4370,
    commKey: 0,
    timeoutMs: 8000,
    branch: '',
  })
  const [editing, setEditing] = useState(null)

  const [logs, setLogs] = useState([])
  const [logFilters, setLogFilters] = useState(() => {
    const now = new Date()
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const to = now.toISOString().slice(0, 10)
    return { from, to, employeeId: '', biometricUserId: '', deviceId: '' }
  })
  const [loadingLogs, setLoadingLogs] = useState(false)

  const [report, setReport] = useState(() => {
    const now = new Date()
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const to = now.toISOString().slice(0, 10)
    return { branchId: '', from, to, limitPerEmployee: 50, rows: [], meta: null, loading: false }
  })

  const [tab, setTab] = useState('devices') // devices | logs | report | scheduler

  const [logPage, setLogPage] = useState(1)
  const [logPageSize, setLogPageSize] = useState(25)
  const [reportPage, setReportPage] = useState(1)
  const [reportPageSize, setReportPageSize] = useState(25)

  function setDeviceField(k, v) {
    setDeviceForm((p) => ({ ...p, [k]: v }))
  }
  function setLogF(k, v) {
    setLogFilters((p) => ({ ...p, [k]: v }))
  }
  function setReportF(k, v) {
    setReport((p) => ({ ...p, [k]: v }))
  }

  const employeeByPin = useMemo(() => {
    const m = new Map()
    for (const e of employees || []) {
      if (e?.biometricUserId) m.set(String(e.biometricUserId).trim(), e)
      if (e?.employeeCode) m.set(String(e.employeeCode).trim(), e)
    }
    return m
  }, [employees])

  const statusByDevice = useMemo(() => {
    const map = new Map()
    for (const row of statusRows || []) map.set(String(row.deviceId), row)
    return map
  }, [statusRows])

  const loadAll = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const [b, e, devs, status, sched] = await Promise.all([
        api.get('/branches'),
        api.get('/employees'),
        api.get('/biometric/devices'),
        api.get('/biometric/devices/status').catch(() => ({ data: { items: [] } })),
        api.get('/biometric/scheduler').catch(() => ({ data: null })),
      ])
      const branchesList = b.data.items || []
      setBranches(branchesList)
      setEmployees(e.data.items || [])
      setDevices(devs.data.items || [])
      setStatusRows(status.data.items || [])
      if (sched.data) {
        setScheduler({
          enabled: Boolean(sched.data.enabled),
          intervalMinutes: sched.data.intervalMinutes || 2,
          schedule: sched.data.schedule || null,
        })
      }

      if (!deviceForm.branch && branchesList[0]?._id) setDeviceField('branch', branchesList[0]._id)

      // For the unified page, default the branch report to a branch that actually has a device,
      // otherwise users see "no devices" even though a device is connected under a different branch.
      const firstDeviceBranchId = (devs.data.items || [])[0]?.branch?._id || (devs.data.items || [])[0]?.branch || ''
      if (!report.branchId) {
        if (firstDeviceBranchId) setReportF('branchId', firstDeviceBranchId)
        else if (branchesList[0]?._id) setReportF('branchId', branchesList[0]._id)
      }
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.load'))
    } finally {
      setLoading(false)
    }
  }, [deviceForm.branch, report.branchId, t])

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function saveScheduler() {
    setError('')
    setSavingScheduler(true)
    try {
      const { data } = await api.post('/biometric/scheduler', {
        enabled: Boolean(scheduler.enabled),
        intervalMinutes: Number(scheduler.intervalMinutes || 2),
      })
      setScheduler({
        enabled: Boolean(data.enabled),
        intervalMinutes: data.intervalMinutes || Number(scheduler.intervalMinutes || 2),
        schedule: data.schedule || null,
      })
      toast.success(t('pages.fingerprint.alerts.schedulerSaved'))
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.scheduler'))
    } finally {
      setSavingScheduler(false)
    }
  }

  async function createOrUpdateDevice(e) {
    e.preventDefault()
    setError('')
    try {
      const payload = {
        name: deviceForm.name,
        ip: deviceForm.ip,
        port: Number(deviceForm.port || 4370),
        commKey: Number(deviceForm.commKey || 0),
        timeoutMs: Number(deviceForm.timeoutMs || 8000),
        branch: deviceForm.branch || undefined,
      }
      if (editing?._id) {
        await api.patch(`/biometric/devices/${editing._id}`, payload)
        setEditing(null)
      } else {
        await api.post('/biometric/devices', payload)
      }
      setDeviceForm((p) => ({ ...p, name: '', ip: '', port: 4370, commKey: 0, timeoutMs: 8000 }))
      loadAll()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.deviceSave'))
    }
  }

  function startEditDevice(d) {
    setEditing(d)
    setDeviceForm({
      name: d.name || '',
      ip: d.ip || '',
      port: Number(d.port || 4370),
      commKey: Number(d.commKey || 0),
      timeoutMs: Number(d.timeoutMs || 8000),
      branch: d.branch?._id || d.branch || '',
    })
  }

  function cancelEdit() {
    setEditing(null)
    setDeviceForm((p) => ({ ...p, name: '', ip: '', port: 4370, commKey: 0, timeoutMs: 8000 }))
  }

  async function deleteDevice(id) {
    if (!window.confirm(t('pages.fingerprint.confirmDeleteDevice'))) return
    setError('')
    setBusyId(id)
    try {
      await api.delete(`/biometric/devices/${id}`)
      loadAll()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.deleteDevice'))
    } finally {
      setBusyId('')
    }
  }

  async function syncNow(device, opts = {}) {
    setError('')
    const id = device?._id || device
    setBusyId(id)
    try {
      const params = {}
      if (opts.full || fullResync) params.full = 'true'
      const { data } = await api.post(`/biometric/devices/${id}/sync`, null, { params })
      if (!data.ok) throw new Error(data.error || 'Sync failed')
      toast.success(
        `${t('pages.fingerprint.alerts.syncOk')} · ` +
          `${t('pages.fingerprint.alerts.pulled')}: ${data.pulled ?? '—'} · ` +
          `${t('pages.fingerprint.alerts.inserted')}: ${data.inserted}`
      )
      // Reload devices/status, then auto-load logs/report for the same device/branch
      await loadAll()

      if (id) {
        // After a sync, default logs filter to this device and clear code/employee filters
        // so the user immediately sees the newest punches.
        setLogFilters((p) => ({ ...p, deviceId: String(id), biometricUserId: '', employeeId: '' }))
        // fire and forget; page remains usable even if logs permission is missing
        loadLogs()
      }
      const branchId = device?.branch?._id || device?.branch
      if (branchId) {
        setReport((p) => ({ ...p, branchId: String(branchId) }))
        loadBranchReport()
      }
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.sync'))
    } finally {
      setBusyId('')
    }
  }

  async function syncAll() {
    setError('')
    setSyncingAll(true)
    try {
      const params = {}
      if (fullResync) params.full = 'true'
      const { data } = await api.post('/biometric/devices/sync-all', null, { params })
      const failed = (data.devices || []).filter((d) => !d.ok)
      if (failed.length) {
        const msg = failed.map((d) => `${d.name}: ${d.error || '—'}`).join(' · ')
        toast.error(`${t('pages.fingerprint.alerts.syncAllPartial')}: ${msg}`)
      } else {
        toast.success(`${t('pages.fingerprint.alerts.syncAllOk')} · ${t('pages.fingerprint.alerts.inserted')}: ${data.totalInserted}`)
      }
      await loadAll()
      // After a bulk sync, auto refresh logs/report using current filters.
      // Clear code/employee filters on bulk sync to avoid "empty" surprises.
      setLogFilters((p) => ({ ...p, biometricUserId: '', employeeId: '' }))
      loadLogs()
      if (report.branchId) loadBranchReport()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.sync'))
    } finally {
      setSyncingAll(false)
    }
  }

  async function relinkUnmapped() {
    setError('')
    setRelinking(true)
    try {
      const { data } = await api.post('/biometric/logs/relink', { limit: 1000 })
      toast.success(
        `${t('pages.fingerprint.alerts.relinkOk')} · ` +
          `${t('pages.fingerprint.alerts.linked')}: ${data.linked} · ` +
          `${t('pages.fingerprint.alerts.scanned')}: ${data.scanned}`
      )
      loadAll()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.relink'))
    } finally {
      setRelinking(false)
    }
  }

  async function loadLogs() {
    setError('')
    setLoadingLogs(true)
    try {
      const fromD = logFilters.from ? new Date(logFilters.from) : null
      const toD = logFilters.to ? new Date(logFilters.to) : null
      if (fromD && toD && !Number.isNaN(fromD.getTime()) && !Number.isNaN(toD.getTime()) && fromD > toD) {
        setLogFilters((p) => ({ ...p, from: p.to, to: p.from }))
        setLoadingLogs(false)
        return
      }

      const params = {}
      if (logFilters.from) params.from = logFilters.from
      if (logFilters.to) params.to = logFilters.to
      if (logFilters.employeeId) params.employeeId = logFilters.employeeId
      if (logFilters.biometricUserId) params.biometricUserId = logFilters.biometricUserId
      if (logFilters.deviceId) params.deviceId = logFilters.deviceId
      params.limit = 500

      const { data } = await api.get('/biometric/logs', { params })
      setLogs(data.items || [])
      setLogPage(1)
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.logs'))
      setLogs([])
    } finally {
      setLoadingLogs(false)
    }
  }

  async function loadBranchReport() {
    if (!report.branchId) return
    setError('')
    setReport((s) => ({ ...s, loading: true }))
    try {
      const fromD = report.from ? new Date(report.from) : null
      const toD = report.to ? new Date(report.to) : null
      if (fromD && toD && !Number.isNaN(fromD.getTime()) && !Number.isNaN(toD.getTime()) && fromD > toD) {
        setReport((p) => ({ ...p, from: p.to, to: p.from, loading: false }))
        return
      }

      const params = {}
      if (report.from) params.from = report.from
      if (report.to) params.to = report.to
      if (report.limitPerEmployee) params.limitPerEmployee = report.limitPerEmployee
      const { data } = await api.get(`/biometric/reports/branch/${report.branchId}`, { params })
      setReport((s) => ({ ...s, rows: data.rows || [], meta: data, loading: false }))
      setReportPage(1)
    } catch (e2) {
      setReport((s) => ({ ...s, loading: false }))
      setError(e2?.response?.data?.error || e2?.message || t('pages.fingerprint.errors.branchReport'))
    }
  }

  const logRows = useMemo(() => {
    const items = [...(logs || [])]
    items.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    return items
  }, [logs])

  const reportRows = useMemo(() => report.rows || [], [report.rows])

  const pagedLogs = useMemo(() => {
    const pageSize = Math.max(5, Number(logPageSize) || 25)
    const page = Math.max(1, Number(logPage) || 1)
    const start = (page - 1) * pageSize
    return {
      page,
      pageSize,
      total: logRows.length,
      items: logRows.slice(start, start + pageSize),
      pages: Math.max(1, Math.ceil(logRows.length / pageSize)),
    }
  }, [logRows, logPage, logPageSize])

  const pagedReport = useMemo(() => {
    const pageSize = Math.max(5, Number(reportPageSize) || 25)
    const page = Math.max(1, Number(reportPage) || 1)
    const start = (page - 1) * pageSize
    return {
      page,
      pageSize,
      total: reportRows.length,
      items: reportRows.slice(start, start + pageSize),
      pages: Math.max(1, Math.ceil(reportRows.length / pageSize)),
    }
  }, [reportRows, reportPage, reportPageSize])
  const selectedReportBranchName = useMemo(() => {
    const b = branches.find((x) => String(x._id) === String(report.branchId))
    return b?.name || ''
  }, [branches, report.branchId])

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.fingerprint.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.fingerprint.subtitle')}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={fullResync} onChange={(e) => setFullResync(e.target.checked)} />
            {t('pages.fingerprint.actions.fullResync')}
          </label>
          <button
            onClick={syncAll}
            disabled={syncingAll || loading}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {syncingAll ? t('pages.fingerprint.actions.syncingAll') : t('pages.fingerprint.actions.syncAll')}
          </button>
          <button
            onClick={relinkUnmapped}
            disabled={relinking || loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {relinking ? t('pages.fingerprint.actions.relinking') : t('pages.fingerprint.actions.relink')}
          </button>
          <button
            onClick={loadAll}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {t('common.refresh')}
          </button>
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      ) : null}

      <div className="mt-4">
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2">
          <TabBtn active={tab === 'devices'} onClick={() => setTab('devices')}>
            {t('pages.fingerprint.sections.devices')}
          </TabBtn>
          <TabBtn active={tab === 'logs'} onClick={() => setTab('logs')}>
            {t('pages.fingerprint.sections.logs')}
          </TabBtn>
          <TabBtn active={tab === 'report'} onClick={() => setTab('report')}>
            {t('pages.fingerprint.sections.branchReport')}
          </TabBtn>
          <TabBtn active={tab === 'scheduler'} onClick={() => setTab('scheduler')}>
            {t('pages.fingerprint.scheduler.title')}
          </TabBtn>
        </div>
      </div>

      <div className="mt-4 grid gap-4">
        {tab === 'scheduler' ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">{t('pages.fingerprint.scheduler.title')}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {scheduler.schedule
                    ? t('pages.fingerprint.scheduler.cron', { schedule: scheduler.schedule })
                    : t('pages.fingerprint.scheduler.subtitle')}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(scheduler.enabled)}
                    onChange={(e) => setScheduler((s) => ({ ...s, enabled: e.target.checked }))}
                  />
                  {t('pages.fingerprint.scheduler.enable')}
                </label>
                <label className="block">
                  <div className="text-xs text-slate-600">{t('pages.fingerprint.scheduler.intervalMinutes')}</div>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    className="input !py-1.5 !text-sm"
                    style={{ width: 110 }}
                    value={scheduler.intervalMinutes}
                    onChange={(e) => setScheduler((s) => ({ ...s, intervalMinutes: Number(e.target.value || 2) }))}
                  />
                </label>
                <button
                  onClick={saveScheduler}
                  disabled={savingScheduler || loading}
                  className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingScheduler ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'devices' ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">{t('pages.fingerprint.sections.devices')}</div>
              <div className="mt-1 text-xs text-slate-500">{t('pages.fingerprint.sections.devicesHint')}</div>
            </div>
          </div>

          <form onSubmit={createOrUpdateDevice} className="mt-3 grid gap-3 md:grid-cols-6">
            <Field label={t('pages.fingerprint.fields.deviceName')} className="md:col-span-2">
              <input className="input" value={deviceForm.name} onChange={(e) => setDeviceField('name', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.branch')} className="md:col-span-2">
              <select className="input" value={deviceForm.branch} onChange={(e) => setDeviceField('branch', e.target.value)}>
                <option value="">{t('common.select')}</option>
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('pages.fingerprint.fields.ip')} className="md:col-span-2">
              <input className="input" value={deviceForm.ip} onChange={(e) => setDeviceField('ip', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.port')}>
              <input className="input" value={deviceForm.port} onChange={(e) => setDeviceField('port', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.commKey')}>
              <input className="input" type="number" value={deviceForm.commKey} onChange={(e) => setDeviceField('commKey', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.timeoutMs')}>
              <input
                className="input"
                type="number"
                value={deviceForm.timeoutMs}
                onChange={(e) => setDeviceField('timeoutMs', e.target.value)}
              />
            </Field>
            <div className="md:col-span-3" />
            <div className="flex items-end gap-2 md:col-span-3">
              <button className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50" disabled={loading}>
                {editing?._id ? t('pages.fingerprint.actions.saveEdit') : t('pages.fingerprint.actions.addDevice')}
              </button>
              {editing?._id ? (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {t('common.close')}
                </button>
              ) : null}
            </div>
          </form>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.device')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.branch')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.ipPort')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.status')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.lastError')}</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={6}>
                      {t('common.loading')}
                    </td>
                  </tr>
                ) : devices.length ? (
                  devices.map((d) => {
                    const rt = statusByDevice.get(String(d._id)) || {}
                    const online = rt.online
                    const lastErr = rt.lastError || d.lastError
                    return (
                      <tr key={d._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                        <td className="px-4 py-3 text-slate-700">{d.branch?.name || d.branch || '—'}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {d.ip}:{d.port || 4370}
                        </td>
                        <td className="px-4 py-3">
                          {online === true ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                              ● {t('pages.fingerprint.status.online')}
                            </span>
                          ) : online === false ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                              ● {t('pages.fingerprint.status.offline')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-600">
                              {t('pages.fingerprint.status.unknown')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-rose-700">{lastErr || '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => syncNow(d)}
                              disabled={busyId === d._id || syncingAll}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              {t('pages.fingerprint.actions.syncNow')}
                            </button>
                            <button
                              onClick={() => syncNow(d, { full: true })}
                              disabled={busyId === d._id || syncingAll}
                              className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                            >
                              {t('pages.fingerprint.actions.fullSync')}
                            </button>
                            <button
                              onClick={() => startEditDevice(d)}
                              disabled={busyId === d._id || syncingAll}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {t('pages.fingerprint.actions.edit')}
                            </button>
                            <button
                              onClick={() => deleteDevice(d._id)}
                              disabled={busyId === d._id || syncingAll}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              {t('pages.fingerprint.actions.delete')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={6}>
                      {t('pages.fingerprint.empty.devices')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        ) : null}

        {tab === 'logs' ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">{t('pages.fingerprint.sections.logs')}</div>
              <div className="mt-1 text-xs text-slate-500">{t('pages.fingerprint.sections.logsHint')}</div>
            </div>
            <button
              onClick={loadLogs}
              disabled={loadingLogs || loading}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loadingLogs ? t('common.loading') : t('pages.fingerprint.actions.loadLogs')}
            </button>
          </div>

          <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-4">
            <Field label={t('pages.fingerprint.fields.from')}>
              <input className="input" type="date" value={logFilters.from} onChange={(e) => setLogF('from', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.to')}>
              <input className="input" type="date" value={logFilters.to} onChange={(e) => setLogF('to', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.device')}>
              <select className="input" value={logFilters.deviceId} onChange={(e) => setLogF('deviceId', e.target.value)}>
                <option value="">{t('common.all')}</option>
                {devices.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} ({d.ip})
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('pages.fingerprint.fields.code')}>
              <input className="input" value={logFilters.biometricUserId} onChange={(e) => setLogF('biometricUserId', e.target.value)} />
            </Field>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>
              {t('common.loading') && loadingLogs ? '' : null}
              {pagedLogs.total ? `${pagedLogs.total} · page ${pagedLogs.page}/${pagedLogs.pages}` : '0'}
            </div>
            <div className="flex items-center gap-2">
              <select className="input !py-1.5 !text-xs" value={logPageSize} onChange={(e) => setLogPageSize(Number(e.target.value || 25))}>
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}/page
                  </option>
                ))}
              </select>
              <button
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                disabled={pagedLogs.page <= 1}
                onClick={() => setLogPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <button
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                disabled={pagedLogs.page >= pagedLogs.pages}
                onClick={() => setLogPage((p) => Math.min(pagedLogs.pages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.time')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.type')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.code')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.employee')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.device')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loadingLogs ? (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={5}>
                      {t('common.loading')}
                    </td>
                  </tr>
                ) : pagedLogs.items.length ? (
                  pagedLogs.items.map((x) => (
                    <tr key={x._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-700">{new Date(x.timestamp).toLocaleString()}</td>
                      <td className="px-4 py-3 text-slate-700">{x.type}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{x.deviceUserId}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {x.employee
                          ? formatEmployeePickLabel(x.employee)
                          : x.deviceUserId && employeeByPin.get(String(x.deviceUserId).trim())
                            ? formatEmployeePickLabel(employeeByPin.get(String(x.deviceUserId).trim()))
                            : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{x.device ? `${x.device.name} (${x.device.ip})` : '—'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={5}>
                      {t('pages.fingerprint.empty.logs')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        ) : null}

        {tab === 'report' ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">{t('pages.fingerprint.sections.branchReport')}</div>
              <div className="mt-1 text-xs text-slate-500">{t('pages.fingerprint.sections.branchReportHint')}</div>
            </div>
            <button
              onClick={loadBranchReport}
              disabled={report.loading || loading}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {report.loading ? t('common.loading') : t('pages.fingerprint.actions.loadReport')}
            </button>
          </div>

          <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-4">
            <Field label={t('pages.fingerprint.fields.branch')}>
              <select className="input" value={report.branchId} onChange={(e) => setReportF('branchId', e.target.value)}>
                <option value="">{t('common.select')}</option>
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('pages.fingerprint.fields.from')}>
              <input className="input" type="date" value={report.from} onChange={(e) => setReportF('from', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.to')}>
              <input className="input" type="date" value={report.to} onChange={(e) => setReportF('to', e.target.value)} />
            </Field>
            <Field label={t('pages.fingerprint.fields.limitPerEmployee')}>
              <input
                className="input"
                type="number"
                min={10}
                max={500}
                value={report.limitPerEmployee}
                onChange={(e) => setReportF('limitPerEmployee', Number(e.target.value || 50))}
              />
            </Field>
          </div>

          {report.meta?.devicesFound === 0 ? (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {t('pages.fingerprint.hints.noDevices', { branch: selectedReportBranchName || '—' })}
            </div>
          ) : null}
          {report.meta?.devicesFound > 0 && !reportRows.length && (report.meta?.available?.min || report.meta?.available?.max) ? (
            <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
              {t('pages.fingerprint.hints.noDataInRange', {
                min: report.meta?.available?.min ? new Date(report.meta.available.min).toLocaleString() : '—',
                max: report.meta?.available?.max ? new Date(report.meta.available.max).toLocaleString() : '—',
              })}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>{pagedReport.total ? `${pagedReport.total} · page ${pagedReport.page}/${pagedReport.pages}` : '0'}</div>
            <div className="flex items-center gap-2">
              <select className="input !py-1.5 !text-xs" value={reportPageSize} onChange={(e) => setReportPageSize(Number(e.target.value || 25))}>
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}/page
                  </option>
                ))}
              </select>
              <button
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                disabled={pagedReport.page <= 1}
                onClick={() => setReportPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <button
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                disabled={pagedReport.page >= pagedReport.pages}
                onClick={() => setReportPage((p) => Math.min(pagedReport.pages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.employee')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.lastPunch')}</th>
                  <th className="px-4 py-3 font-medium">In</th>
                  <th className="px-4 py-3 font-medium">Out</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.totalPunches')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.device')}</th>
                  <th className="px-4 py-3 font-medium">{t('pages.fingerprint.columns.code')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.loading ? (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={7}>
                      {t('common.loading')}
                    </td>
                  </tr>
                ) : pagedReport.items.length ? (
                  pagedReport.items.map((r) => {
                    const last = r.logs?.[r.logs.length - 1] || null
                    const counts = (r.logs || []).reduce(
                      (acc, x) => {
                        if (x.type === 'in') acc.in += 1
                        else if (x.type === 'out') acc.out += 1
                        return acc
                      },
                      { in: 0, out: 0 }
                    )
                    return (
                      <tr key={r.employee?._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{formatEmployeePickLabel(r.employee)}</div>
                          <div className="text-xs text-slate-500">{r.employee?.email || '—'}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{last ? new Date(last.timestamp).toLocaleString() : '—'}</td>
                        <td className="px-4 py-3 text-slate-700">{counts.in}</td>
                        <td className="px-4 py-3 text-slate-700">{counts.out}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{r.logs?.length || 0}</td>
                        <td className="px-4 py-3 text-slate-700">{last?.device ? `${last.device.name} (${last.device.ip})` : '—'}</td>
                        <td className="px-4 py-3 text-slate-700">{last?.deviceUserId || r.employee?.biometricUserId || '—'}</td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td className="px-4 py-4 text-slate-600" colSpan={7}>
                      {t('pages.fingerprint.empty.report')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        ) : null}
      </div>
    </div>
  )
}

function Field({ label, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <div className="text-xs font-medium text-slate-600">{label}</div>
      <div className="mt-1">{children}</div>
    </label>
  )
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
