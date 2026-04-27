import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'

export function BranchesPage() {
  const { t } = useTranslation()
  const [items, setItems] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState(null)

  async function load() {
    setError('')
    setLoading(true)
    try {
      const { data } = await api.get('/branches')
      setItems(data.items || [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.branches.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  async function loadEmployees() {
    try {
      const { data } = await api.get('/employees', { params: { limit: 200, page: 1 } })
      setEmployees(data.items || [])
    } catch {
      setEmployees([])
    }
  }

  useEffect(() => {
    load()
    loadEmployees()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.branches.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.branches.subtitle')}</div>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20"
        >
          {t('pages.branches.addBranch')}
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
              <th className="px-4 py-3 font-medium">{t('pages.branches.columns.name')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.branches.columns.address')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.branches.columns.manager')}</th>
              <th className="px-4 py-3 font-medium w-28" />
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
              items.map((b) => (
                <tr key={b._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{b.name}</td>
                  <td className="px-4 py-3 text-slate-700">{b.address || '—'}</td>
                  <td className="px-4 py-3 text-slate-700">{b.manager?.name || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setEditing(b)}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
                    >
                      {t('pages.branches.editBranch')}
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={4}>
                  {t('pages.branches.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAdd ? (
        <AddBranchModal
          employees={employees}
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false)
            load()
          }}
        />
      ) : null}

      {editing ? (
        <EditBranchModal
          branch={editing}
          employees={employees}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            load()
          }}
        />
      ) : null}
    </div>
  )
}

function AddBranchModal({ employees, onClose, onCreated }) {
  const { t } = useTranslation()
  const [form, setForm] = useState({ name: '', address: '', manager: '' })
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
      const payload = { name: form.name, address: form.address || undefined }
      if (form.manager) payload.manager = form.manager
      await api.post('/branches', payload)
      onCreated()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.branches.errors.create'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-5 shadow-xl ring-1 ring-white/15">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-white">{t('pages.branches.modal.title')}</div>
            <div className="mt-1 text-sm text-slate-600">{t('pages.branches.modal.subtitle')}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-sm text-slate-700 hover:bg-white/10"
          >
            {t('common.close')}
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <Field label={t('pages.branches.modal.name')}>
            <input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} />
          </Field>
          <Field label={t('pages.branches.modal.address')}>
            <input className="input" value={form.address} onChange={(e) => setField('address', e.target.value)} />
          </Field>
          <Field label={t('pages.branches.modal.manager')}>
            <select className="input" value={form.manager} onChange={(e) => setField('manager', e.target.value)}>
              <option value="">{t('pages.branches.modal.managerNone')}</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.name}
                </option>
              ))}
            </select>
            <div className="mt-1 text-xs text-slate-500">{t('pages.branches.modal.managerOptional')}</div>
          </Field>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
          ) : null}

          <button
            disabled={loading}
            className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
          >
            {loading ? t('pages.branches.modal.creating') : t('common.create')}
          </button>
        </form>
      </div>
    </div>
  )
}

function EditBranchModal({ branch, employees, onClose, onSaved }) {
  const { t } = useTranslation()
  const mid = branch.manager?._id || branch.manager || ''
  const ap = branch.attendancePolicy || {}
  const hasPolicy = ap && (ap.workStartHour != null || ap.graceMinutes != null || ap.expectedMinutesPerDay != null)
  const [form, setForm] = useState({ name: branch.name || '', address: branch.address || '', manager: mid ? String(mid) : '' })
  const [usePolicy, setUsePolicy] = useState(Boolean(hasPolicy))
  const initialTime = `${String(Number(ap.workStartHour ?? 9)).padStart(2, '0')}:${String(Number(ap.workStartMinute ?? 0)).padStart(2, '0')}`
  const [policy, setPolicy] = useState({
    workStartTime: initialTime,
    graceHours: Math.round(((Number(ap.graceMinutes ?? 15) / 60) * 100)) / 100,
    expectedHoursPerDay: Math.round(((Number(ap.expectedMinutesPerDay ?? 480) / 60) * 10)) / 10,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function setField(k, v) {
    setForm((p) => ({ ...p, [k]: v }))
  }

  function setPol(k, v) {
    setPolicy((p) => ({ ...p, [k]: v }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const body = {
        name: form.name,
        address: form.address || '',
        manager: form.manager || null,
      }
      if (usePolicy) {
        const raw = String(policy.workStartTime || '').trim()
        const m = /^(\d{1,2}):(\d{2})$/.exec(raw)
        const workStartHour = m ? Math.max(0, Math.min(23, Number(m[1]) || 0)) : 9
        const workStartMinute = m ? Math.max(0, Math.min(59, Number(m[2]) || 0)) : 0
        body.attendancePolicy = {
          workStartHour,
          workStartMinute,
          graceMinutes: Math.max(0, Math.round((Number(policy.graceHours) || 0) * 60)),
          expectedMinutesPerDay: Math.max(0, Math.round((Number(policy.expectedHoursPerDay) || 0) * 60)),
        }
      } else {
        body.attendancePolicy = null
      }
      await api.patch(`/branches/${branch._id}`, body)
      onSaved()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.branches.errors.update'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-5 shadow-xl ring-1 ring-white/15">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-white">{t('pages.branches.editModal.title')}</div>
            <div className="mt-1 text-sm text-slate-600">{t('pages.branches.editModal.subtitle')}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-sm text-slate-700 hover:bg-white/10"
          >
            {t('common.close')}
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <Field label={t('pages.branches.modal.name')}>
            <input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} />
          </Field>
          <Field label={t('pages.branches.modal.address')}>
            <input className="input" value={form.address} onChange={(e) => setField('address', e.target.value)} />
          </Field>
          <Field label={t('pages.branches.modal.manager')}>
            <select className="input" value={form.manager} onChange={(e) => setField('manager', e.target.value)}>
              <option value="">{t('pages.branches.modal.managerNone')}</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </Field>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input type="checkbox" checked={usePolicy} onChange={(e) => setUsePolicy(e.target.checked)} />
            {t('pages.branches.editModal.overrideAttendance')}
          </label>
          {usePolicy ? (
            <div className="grid gap-3 rounded-xl border border-white/10 bg-black/20 p-3 md:grid-cols-2">
              <Field label={t('pages.settings.workStartTime')}>
                <input className="input" type="time" value={policy.workStartTime} onChange={(e) => setPol('workStartTime', e.target.value)} />
              </Field>
              <Field label={t('pages.settings.graceHours')}>
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="0.25"
                  max={24}
                  value={policy.graceHours}
                  onChange={(e) => setPol('graceHours', e.target.value)}
                />
              </Field>
              <Field label={t('pages.settings.expectedHoursPerDay')}>
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="0.5"
                  max={24}
                  value={policy.expectedHoursPerDay}
                  onChange={(e) => setPol('expectedHoursPerDay', e.target.value)}
                />
              </Field>
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
          ) : null}

          <button
            disabled={loading}
            className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
          >
            {loading ? t('pages.branches.editModal.saving') : t('common.save')}
          </button>
        </form>
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="text-sm font-medium text-slate-800">{label}</div>
      <div className="mt-1">{children}</div>
    </label>
  )
}
