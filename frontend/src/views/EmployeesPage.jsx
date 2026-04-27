import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'
import { useToast } from '../components/ToastProvider.jsx'

export function EmployeesPage() {
  const { t } = useTranslation()
  const toast = useToast()
  const [items, setItems] = useState([])
  const [q, setQ] = useState('')
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [page, setPage] = useState(1)
  const [limit] = useState(25)
  const [total, setTotal] = useState(0)
  const [fpTarget, setFpTarget] = useState(null)
  const [importBusy, setImportBusy] = useState(false)
  const [importNotice, setImportNotice] = useState(null)
  const [importErrs, setImportErrs] = useState([])
  const xlsxInputRef = useRef(null)
  const defaultImportPwd = '0000'

  async function load() {
    setError('')
    setLoading(true)
    try {
      const params = { page, limit }
      if (q) params.q = q
      const { data } = await api.get('/employees', { params })
      setItems(data.items || [])
      setTotal(data.total || 0)
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.employees.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  async function loadBranches() {
    try {
      const { data } = await api.get('/branches')
      setBranches(data.items || [])
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    load()
    loadBranches()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  function employeeStatusLabel(status) {
    if (status === 'Active') return t('pages.employees.statusOption.active')
    if (status === 'Inactive') return t('pages.employees.statusOption.inactive')
    return status || '—'
  }

  async function onPickXlsx(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setImportNotice(null)
    setImportErrs([])
    setImportBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', f)
      const { data } = await api.post('/employees/import-fingerprint-xlsx', fd, { timeout: 120000 })
      const msg = t('pages.employees.importXlsx.done', {
        created: data.created ?? 0,
        updated: data.updated ?? 0,
        skipped: data.skipped ?? 0,
      })
      setImportNotice({ ok: true, text: msg })
      setImportErrs(Array.isArray(data.errors) ? data.errors : [])
      toast.success(msg)
      await load()
      await loadBranches()
    } catch (e2) {
      const err = e2?.response?.data?.error || e2?.message || 'Import failed'
      toast.error(err)
      setImportNotice({ ok: false, text: err })
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.employees.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.employees.subtitle')}</div>
          <p className="mt-2 max-w-2xl text-xs text-white/65">
            {t('pages.employees.importXlsx.hint', { pwd: defaultImportPwd })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={xlsxInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={onPickXlsx}
          />
          <button
            type="button"
            disabled={importBusy}
            onClick={() => xlsxInputRef.current?.click()}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15 disabled:opacity-50"
          >
            {importBusy ? t('pages.employees.importXlsx.running') : t('pages.employees.importXlsx.button')}
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20"
          >
            {t('pages.employees.addEmployee')}
          </button>
        </div>
      </div>

      {importNotice ? (
        <div
          className={
            importNotice.ok
              ? 'mt-3 rounded-lg border border-emerald-200/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100'
              : 'mt-3 rounded-lg border border-rose-200/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-100'
          }
        >
          {importNotice.text}
        </div>
      ) : null}
      {importErrs.length ? (
        <div className="mt-2 rounded-lg border border-amber-200/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-50">
          <div className="font-semibold text-amber-100">{t('pages.employees.importXlsx.errorsTitle')}</div>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {importErrs.slice(0, 8).map((er, i) => (
              <li key={i}>
                {er.sheet != null ? `[${er.sheet}] ` : ''}
                {er.pin != null ? `${er.pin}: ` : ''}
                {er.message || String(er)}
              </li>
            ))}
          </ul>
          {importErrs.length > 8 ? <div className="mt-1 text-white/60">{t('pages.employees.importXlsx.errorsMore')}</div> : null}
        </div>
      ) : null}

      <div className="mt-4 flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="input max-w-md"
          placeholder={t('pages.employees.searchPlaceholder')}
        />
        <button
          onClick={() => {
            setPage(1)
            load()
          }}
          className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15"
        >
          {t('common.search')}
        </button>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="mt-4 overflow-hidden rounded-xl border border-white/15 bg-white/[0.04] backdrop-blur-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.code')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.name')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.hireDate')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.biometric')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.branch')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.department')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.salary')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.columns.status')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.employees.viewProfile')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={9}>
                  {t('common.loading')}
                </td>
              </tr>
            ) : items.length ? (
              items.map((e) => (
                <tr key={e._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-700">{e.employeeCode || e.biometricUserId || '—'}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{e.name}</td>
                  <td className="px-4 py-3 text-slate-700">{e.hireDate ? new Date(e.hireDate).toISOString().slice(0, 10) : '—'}</td>
                  <td className="px-4 py-3 text-slate-700">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-[3rem]">{e.biometricUserId || '—'}</span>
                      <button
                        type="button"
                        onClick={() => setFpTarget(e)}
                        className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-xs font-semibold text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15"
                      >
                        {t('pages.employees.fingerprint.manage')}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{e.branch?.name || '—'}</td>
                  <td className="px-4 py-3 text-slate-700">{e.department?.name || '—'}</td>
                  <td className="px-4 py-3 text-slate-700">{e.salary}</td>
                  <td className="px-4 py-3 text-slate-700">{employeeStatusLabel(e.status)}</td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/employees/profile/${e._id}`}
                      className="text-sm font-semibold text-sky-200 underline decoration-white/30 hover:decoration-white/60"
                    >
                      {t('pages.employees.viewProfile')}
                    </Link>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={9}>
                  {t('pages.employees.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-white/70">
          {total ? <span>{t('pages.employees.totalListed', { count: total })}</span> : <span>—</span>}
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15 disabled:opacity-50"
          >
            {t('pages.employees.pagination.prev')}
          </button>
          <div className="text-sm font-semibold text-white/90">{t('pages.employees.pagination.page', { page })}</div>
          <button
            disabled={page * limit >= total}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15 disabled:opacity-50"
          >
            {t('pages.employees.pagination.next')}
          </button>
        </div>
      </div>

      {showAdd ? (
        <AddEmployeeModal
          branches={branches}
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false)
            load()
          }}
        />
      ) : null}

      {fpTarget ? (
        <ManageFingerprintModal
          employee={fpTarget}
          onClose={() => setFpTarget(null)}
          onSaved={() => {
            setFpTarget(null)
            load()
          }}
        />
      ) : null}
    </div>
  )
}

function ManageFingerprintModal({ employee, onClose, onSaved }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [value, setValue] = useState(employee.biometricUserId || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function onSave(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.patch(`/employees/${employee._id}`, { biometricUserId: value.trim() || null })
      toast.success(t('pages.employees.fingerprint.saved'))
      onSaved()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.employees.fingerprint.errors.save'))
    } finally {
      setLoading(false)
    }
  }

  async function onRemove() {
    if (!window.confirm(t('pages.employees.fingerprint.confirmRemove'))) return
    setError('')
    setLoading(true)
    try {
      await api.patch(`/employees/${employee._id}`, { biometricUserId: null })
      toast.success(t('pages.employees.fingerprint.removed'))
      onSaved()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.employees.fingerprint.errors.save'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-md rounded-2xl p-5 shadow-xl ring-1 ring-white/15">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-white">{t('pages.employees.fingerprint.editTitle')}</div>
            <div className="mt-1 text-sm text-white/80">{employee.name}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-sm text-white/80 hover:bg-white/10"
          >
            {t('common.close')}
          </button>
        </div>
        <p className="mt-3 text-xs text-white/65">{t('pages.employees.fingerprint.hint')}</p>
        <form onSubmit={onSave} className="mt-4 grid gap-3">
          <label className="block">
            <span className="text-sm font-medium text-white/85">{t('pages.employees.modal.biometricCode')}</span>
            <input
              className="input mt-1"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t('pages.employees.modal.biometricPlaceholder')}
              autoComplete="off"
            />
          </label>
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
            >
              {loading ? t('common.saving') : t('pages.employees.fingerprint.save')}
            </button>
            <button
              type="button"
              disabled={loading || (!employee.biometricUserId && !value.trim())}
              onClick={onRemove}
              className="rounded-xl border border-rose-300/40 bg-rose-500/15 px-4 py-2.5 text-sm font-semibold text-rose-100 ring-1 ring-rose-300/30 hover:bg-rose-500/25 disabled:opacity-40"
            >
              {t('pages.employees.fingerprint.remove')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function AddEmployeeModal({ branches, onClose, onCreated }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [form, setForm] = useState({
    employeeCode: '',
    branch: '',
    name: '',
    phone: '',
    position: '',
    hireDate: '',
    biometricUserId: '',
    salary: '',
    status: 'Active',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function setField(k, v) {
    setForm((p) => ({ ...p, [k]: v }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/employees', {
        ...form,
        employeeCode: form.employeeCode || undefined,
        branch: form.branch || undefined,
        hireDate: form.hireDate || undefined,
        biometricUserId: form.biometricUserId || undefined,
      })
      toast.success(t('common.saved'))
      onCreated()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.employees.modal.errors.create'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-5 shadow-xl ring-1 ring-white/15">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-white">{t('pages.employees.modal.title')}</div>
            <div className="mt-1 text-sm text-white/70">{t('pages.employees.modal.subtitle')}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-sm text-white/80 hover:bg-white/10"
          >
            {t('common.close')}
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('pages.employees.modal.employeeCode')}>
              <input className="input" value={form.employeeCode} onChange={(e) => setField('employeeCode', e.target.value)} />
            </Field>
            <Field label={t('pages.employees.modal.branch')}>
              <select className="input" value={form.branch} onChange={(e) => setField('branch', e.target.value)}>
                <option value="">—</option>
                {(branches || []).map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label={t('pages.employees.modal.name')}>
            <input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('pages.employees.modal.phone')}>
              <input className="input" value={form.phone} onChange={(e) => setField('phone', e.target.value)} />
            </Field>
            <Field label={t('pages.employees.modal.position')}>
              <input className="input" value={form.position} onChange={(e) => setField('position', e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('pages.employees.modal.hireDate')}>
              <input
                className="input"
                type="date"
                value={form.hireDate}
                onChange={(e) => setField('hireDate', e.target.value)}
              />
            </Field>
            <Field label={t('pages.employees.modal.biometricCode')}>
              <input
                className="input"
                value={form.biometricUserId}
                onChange={(e) => setField('biometricUserId', e.target.value)}
                placeholder={t('pages.employees.modal.biometricPlaceholder')}
              />
            </Field>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('pages.employees.modal.salary')}>
              <input className="input" value={form.salary} onChange={(e) => setField('salary', e.target.value)} />
            </Field>
            <Field label={t('pages.employees.modal.status')}>
              <select className="input" value={form.status} onChange={(e) => setField('status', e.target.value)}>
                <option value="Active">{t('pages.employees.statusOption.active')}</option>
                <option value="Inactive">{t('pages.employees.statusOption.inactive')}</option>
              </select>
            </Field>
          </div>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
          ) : null}

          <button
            disabled={loading}
            className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
          >
            {loading ? t('pages.employees.modal.creating') : t('common.create')}
          </button>
        </form>
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="text-sm font-medium text-white/85">{label}</div>
      <div className="mt-1">{children}</div>
    </label>
  )
}

