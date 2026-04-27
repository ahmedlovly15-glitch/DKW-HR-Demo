import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { User, Fingerprint, Briefcase, UserCircle2, Scale, CalendarDays, ShieldAlert, Save, Paperclip } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../providers/AuthProvider'
import { useToast } from '../components/ToastProvider.jsx'
import { employeeDocPublicUrl } from '../lib/backendOrigin.js'

const watermarkUrl = `${import.meta.env.BASE_URL}company-watermark.png`

function leaveRowLabel(row, t) {
  if (row.label) return row.label
  const key = String(row.key || '').replace(/^custom:/, '')
  const i18nKey = `pages.employeeProfile.leaveTypes.${key}`
  const tr = t(i18nKey)
  return tr !== i18nKey ? tr : key
}

function formatDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toISOString().slice(0, 10)
  } catch {
    return '—'
  }
}

export function EmployeeProfilePage() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { user } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [managers, setManagers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [forbidden, setForbidden] = useState(false)
  const [saving, setSaving] = useState(false)
  const [docLabel, setDocLabel] = useState('')
  const [docUploading, setDocUploading] = useState(false)
  const loadGenRef = useRef(0)

  const [form, setForm] = useState({
    name: '',
    biometricUserId: '',
    position: '',
    manager: '',
    dateOfBirth: '',
    annualLeaveAdjustmentDays: '0',
    annualExtraDays: '0',
    casualExtraDays: '0',
    sickEntitledDays: '',
  })

  const load = useCallback(async () => {
    const gen = ++loadGenRef.current
    setError('')
    setForbidden(false)
    setLoading(true)
    try {
      const { data: res } = await api.get(`/employees/profile/${id}`)
      if (gen !== loadGenRef.current) return
      setData(res)
      const it = res.item
      const credits = it.leaveHrCredits || {}
      setForm({
        name: it.name || '',
        biometricUserId: it.biometricUserId || '',
        position: it.position || '',
        manager: it.manager?._id ? String(it.manager._id) : it.manager ? String(it.manager) : '',
        dateOfBirth: it.dateOfBirth ? formatDate(it.dateOfBirth) : '',
        annualLeaveAdjustmentDays: String(it.annualLeaveAdjustmentDays ?? 0),
        annualExtraDays: String(credits.annualExtraDays ?? 0),
        casualExtraDays: String(credits.casualExtraDays ?? 0),
        sickEntitledDays:
          credits.sickEntitledDays != null && credits.sickEntitledDays !== '' ? String(credits.sickEntitledDays) : '',
      })
      if (res.access?.canEdit) {
        try {
          const { data: empList } = await api.get('/employees', { params: { limit: 200, page: 1 } })
          if (gen !== loadGenRef.current) return
          setManagers(empList.items || [])
        } catch {
          if (gen !== loadGenRef.current) return
          setManagers([])
        }
      }
    } catch (e) {
      if (gen !== loadGenRef.current) return
      const status = e?.response?.status
      if (status === 403) {
        setForbidden(true)
      } else if (status === 404) {
        let msg404 = t('pages.employeeProfile.errors.route404')
        try {
          const { data: h } = await api.get('/health')
          const isHrms = String(h?.name || '').toLowerCase().includes('hrms-production')
          if (h?.ok === true && !isHrms) {
            msg404 = t('pages.employeeProfile.errors.wrongBackend')
          }
        } catch {
          /* ignore health probe */
        }
        setError(msg404)
      } else {
        setError(e?.response?.data?.error || e?.message || t('pages.employeeProfile.errors.load'))
      }
      setData(null)
    } finally {
      if (gen === loadGenRef.current) setLoading(false)
    }
  }, [id, t])

  useEffect(() => {
    load()
  }, [load])

  const leaveRows = data?.leave?.rows || []
  const law = data?.leave?.law
  const canEdit = Boolean(data?.access?.canEdit)
  const showAdjustment = Boolean(data?.access?.includeSensitive)
  const showHrCredits = canEdit

  const extendedReasonLabel = useMemo(() => {
    const r = law?.extendedReason
    if (!r) return null
    return t(`pages.employeeProfile.law.reasons.${r}`, { defaultValue: r })
  }, [law?.extendedReason, t])

  async function onSave(e) {
    e.preventDefault()
    if (!canEdit) return
    setSaving(true)
    try {
      const payload = {
        name: form.name,
        biometricUserId: form.biometricUserId || null,
        position: form.position || null,
        manager: form.manager || null,
        dateOfBirth: form.dateOfBirth || null,
      }
      if (showAdjustment) payload.annualLeaveAdjustmentDays = Number(form.annualLeaveAdjustmentDays) || 0
      if (showHrCredits) {
        payload.leaveHrCredits = {
          annualExtraDays: Number(form.annualExtraDays) || 0,
          casualExtraDays: Number(form.casualExtraDays) || 0,
          sickEntitledDays: form.sickEntitledDays === '' ? null : Number(form.sickEntitledDays),
        }
      }
      await api.patch(`/employees/profile/${id}`, payload)
      toast.success(t('pages.employeeProfile.saved'))
      load()
    } catch (e2) {
      toast.error(e2?.response?.data?.error || e2?.message || t('pages.employeeProfile.errors.save'))
    } finally {
      setSaving(false)
    }
  }

  async function onUploadDoc(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !canEdit) return
    setDocUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      if (docLabel.trim()) fd.append('label', docLabel.trim())
      await api.post(`/employees/${id}/documents`, fd)
      toast.success(t('pages.employeeProfile.documents.uploaded'))
      setDocLabel('')
      load()
    } catch (e2) {
      toast.error(e2?.response?.data?.error || e2?.message || t('pages.employeeProfile.documents.errors.upload'))
    } finally {
      setDocUploading(false)
    }
  }

  async function onRemoveDoc(storedName) {
    if (!canEdit || !storedName) return
    if (!window.confirm(t('pages.employeeProfile.documents.confirmRemove'))) return
    try {
      await api.delete(`/employees/${id}/documents/${encodeURIComponent(storedName)}`)
      toast.success(t('pages.employeeProfile.documents.removed'))
      load()
    } catch (e2) {
      toast.error(e2?.response?.data?.error || e2?.message || t('pages.employeeProfile.documents.errors.remove'))
    }
  }

  if (forbidden) {
    return (
      <div className="relative isolate min-h-[50vh]">
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 -z-10 bg-center bg-no-repeat"
          style={{
            backgroundImage: `url('${watermarkUrl}')`,
            backgroundSize: 'min(90vw, 720px)',
            opacity: 0.1,
          }}
        />
        <div className="glass-alert flex items-start gap-3 rounded-2xl p-5">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-200" aria-hidden />
          <div>
            <div className="text-lg font-semibold">{t('pages.employeeProfile.unauthorized.title')}</div>
            <p className="mt-1 text-sm text-slate-700">{t('pages.employeeProfile.unauthorized.body')}</p>
            <Link to="/" className="mt-3 inline-block text-sm font-semibold text-sky-200 underline">
              {t('pages.employeeProfile.unauthorized.back')}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative isolate min-h-[60vh]">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-center bg-no-repeat"
        style={{
          backgroundImage: `url('${watermarkUrl}')`,
          backgroundSize: 'min(92vw, 800px)',
          opacity: 0.1,
        }}
      />

      <div className="relative z-0 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{t('pages.employeeProfile.title')}</h1>
            <p className="mt-1 text-sm text-slate-600">{t('pages.employeeProfile.subtitle')}</p>
          </div>
          {user?.employee && String(user.employee) === String(id) ? (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/15">
              {t('pages.employeeProfile.badge.self')}
            </span>
          ) : null}
        </div>

        {error ? (
          <div className="glass-alert rounded-xl px-4 py-3 text-sm">{error}</div>
        ) : null}

        {loading ? (
          <div className="glass-card rounded-2xl p-8 text-center text-slate-600">{t('common.loading')}</div>
        ) : data ? (
          <>
            <section
              className="rounded-2xl border border-white/20 bg-white/10 p-5 shadow-xl backdrop-blur-[12px] [-webkit-backdrop-filter:blur(12px)]"
              style={{ boxShadow: '0 18px 60px rgba(0, 0, 0, 0.35)' }}
            >
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <User className="h-5 w-5 text-slate-700" aria-hidden />
                {t('pages.employeeProfile.section.profile')}
              </h2>
              {canEdit ? (
                <form onSubmit={onSave} className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="block md:col-span-2">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <User className="h-4 w-4 opacity-80" aria-hidden />
                      {t('pages.employeeProfile.fields.name')}
                    </span>
                    <input className="input mt-1" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
                  </label>
                  <label className="block">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <Fingerprint className="h-4 w-4 opacity-80" aria-hidden />
                      {t('pages.employeeProfile.fields.fingerprint')}
                    </span>
                    <input
                      className="input mt-1"
                      value={form.biometricUserId}
                      onChange={(e) => setForm((p) => ({ ...p, biometricUserId: e.target.value }))}
                      placeholder={t('pages.employeeProfile.placeholders.fingerprint')}
                    />
                  </label>
                  <label className="block">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <Briefcase className="h-4 w-4 opacity-80" aria-hidden />
                      {t('pages.employeeProfile.fields.jobTitle')}
                    </span>
                    <input className="input mt-1" value={form.position} onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))} />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <UserCircle2 className="h-4 w-4 opacity-80" aria-hidden />
                      {t('pages.employeeProfile.fields.manager')}
                    </span>
                    <select className="input mt-1" value={form.manager} onChange={(e) => setForm((p) => ({ ...p, manager: e.target.value }))}>
                      <option value="">{t('pages.employeeProfile.placeholders.noManager')}</option>
                      {managers
                        .filter((m) => String(m._id) !== String(id))
                        .map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <CalendarDays className="h-4 w-4 opacity-80" aria-hidden />
                      {t('pages.employeeProfile.fields.dateOfBirth')}
                    </span>
                    <input
                      className="input mt-1"
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(e) => setForm((p) => ({ ...p, dateOfBirth: e.target.value }))}
                    />
                    <span className="mt-1 block text-xs text-slate-500">{t('pages.employeeProfile.hints.dobLaw')}</span>
                  </label>
                  {showAdjustment ? (
                    <label className="block">
                      <span className="text-sm font-medium text-slate-800">{t('pages.employeeProfile.fields.adjustment')}</span>
                      <input
                        className="input mt-1"
                        type="number"
                        step="0.5"
                        value={form.annualLeaveAdjustmentDays}
                        onChange={(e) => setForm((p) => ({ ...p, annualLeaveAdjustmentDays: e.target.value }))}
                      />
                      <span className="mt-1 block text-xs text-slate-500">{t('pages.employeeProfile.hints.adjustment')}</span>
                    </label>
                  ) : null}
                  {showHrCredits ? (
                    <>
                      <label className="block">
                        <span className="text-sm font-medium text-slate-800">{t('pages.employeeProfile.fields.annualExtraDays')}</span>
                        <input
                          className="input mt-1"
                          type="number"
                          min={0}
                          step="0.5"
                          value={form.annualExtraDays}
                          onChange={(e) => setForm((p) => ({ ...p, annualExtraDays: e.target.value }))}
                        />
                        <span className="mt-1 block text-xs text-slate-500">{t('pages.employeeProfile.hints.annualExtra')}</span>
                      </label>
                      <label className="block">
                        <span className="text-sm font-medium text-slate-800">{t('pages.employeeProfile.fields.casualExtraDays')}</span>
                        <input
                          className="input mt-1"
                          type="number"
                          min={0}
                          step="0.5"
                          value={form.casualExtraDays}
                          onChange={(e) => setForm((p) => ({ ...p, casualExtraDays: e.target.value }))}
                        />
                        <span className="mt-1 block text-xs text-slate-500">{t('pages.employeeProfile.hints.casualExtra')}</span>
                      </label>
                      <label className="block md:col-span-2">
                        <span className="text-sm font-medium text-slate-800">{t('pages.employeeProfile.fields.sickEntitledDays')}</span>
                        <input
                          className="input mt-1"
                          type="number"
                          min={0}
                          step="0.5"
                          value={form.sickEntitledDays}
                          onChange={(e) => setForm((p) => ({ ...p, sickEntitledDays: e.target.value }))}
                          placeholder={t('pages.employeeProfile.placeholders.sickEntitledOptional')}
                        />
                        <span className="mt-1 block text-xs text-slate-500">{t('pages.employeeProfile.hints.sickEntitled')}</span>
                      </label>
                    </>
                  ) : null}
                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" aria-hidden />
                      {saving ? t('common.saving') : t('common.save')}
                    </button>
                  </div>
                </form>
              ) : (
                <dl className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <User className="h-3.5 w-3.5" aria-hidden />
                      {t('pages.employeeProfile.fields.name')}
                    </dt>
                    <dd className="mt-1 text-base font-medium">{data.item.name}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <Fingerprint className="h-3.5 w-3.5" aria-hidden />
                      {t('pages.employeeProfile.fields.fingerprint')}
                    </dt>
                    <dd className="mt-1 text-base font-medium">{data.item.biometricUserId || '—'}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden />
                      {t('pages.employeeProfile.fields.jobTitle')}
                    </dt>
                    <dd className="mt-1 text-base font-medium">{data.item.position || '—'}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <UserCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {t('pages.employeeProfile.fields.manager')}
                    </dt>
                    <dd className="mt-1 text-base font-medium">{data.item.manager?.name || '—'}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                      {t('pages.employeeProfile.fields.hireDate')}
                    </dt>
                    <dd className="mt-1 text-base font-medium">{formatDate(data.item.hireDate)}</dd>
                  </div>
                  {data.item.dateOfBirth ? (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {t('pages.employeeProfile.fields.dateOfBirth')}
                      </dt>
                      <dd className="mt-1 text-base font-medium">{formatDate(data.item.dateOfBirth)}</dd>
                    </div>
                  ) : null}
                </dl>
              )}
            </section>

            <section
              className="rounded-2xl border border-white/20 bg-white/10 p-5 shadow-xl backdrop-blur-[12px] [-webkit-backdrop-filter:blur(12px)]"
              style={{ boxShadow: '0 18px 60px rgba(0, 0, 0, 0.35)' }}
            >
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Scale className="h-5 w-5 text-slate-700" aria-hidden />
                {t('pages.employeeProfile.section.leaves')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{t('pages.employeeProfile.law.disclaimer')}</p>

              {law ? (
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                  <span className="rounded-lg bg-white/10 px-2 py-1 ring-1 ring-white/10">
                    {t('pages.employeeProfile.law.serviceYear')}: {formatDate(law.serviceYear?.start)} → {formatDate(law.serviceYear?.end)}
                  </span>
                  <span className="rounded-lg bg-white/10 px-2 py-1 ring-1 ring-white/10">
                    {t('pages.employeeProfile.law.tier')}: {law.baseTierDays}
                    {law.extendedAnnual ? ` → ${law.annualEntitlementDays}` : ''}
                    {extendedReasonLabel ? ` (${extendedReasonLabel})` : ''}
                  </span>
                  {law.adjustmentDays ? (
                    <span className="rounded-lg bg-amber-500/15 px-2 py-1 ring-1 ring-amber-400/30">
                      {t('pages.employeeProfile.law.hrAdjustment', { days: law.adjustmentDays })}
                    </span>
                  ) : null}
                  {law.hrAnnualExtra ? (
                    <span className="rounded-lg bg-sky-500/15 px-2 py-1 ring-1 ring-sky-400/25">
                      {t('pages.employeeProfile.law.hrAnnualExtra', { days: law.hrAnnualExtra })}
                    </span>
                  ) : null}
                  {law.hrCasualExtra ? (
                    <span className="rounded-lg bg-sky-500/15 px-2 py-1 ring-1 ring-sky-400/25">
                      {t('pages.employeeProfile.law.hrCasualExtra', { days: law.hrCasualExtra })}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-4 overflow-x-auto rounded-xl border border-white/15 bg-white/[0.06]">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/5 text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 font-semibold">{t('pages.employeeProfile.table.type')}</th>
                      <th className="px-4 py-3 font-semibold">{t('pages.employeeProfile.table.entitled')}</th>
                      <th className="px-4 py-3 font-semibold">{t('pages.employeeProfile.table.used')}</th>
                      <th className="px-4 py-3 font-semibold">{t('pages.employeeProfile.table.remaining')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {leaveRows.map((row) => (
                      <tr key={row.key} className="hover:bg-white/[0.04]">
                        <td className="px-4 py-3 font-medium">{leaveRowLabel(row, t)}</td>
                        <td className="px-4 py-3 text-slate-800">{row.entitled == null ? '—' : row.entitled}</td>
                        <td className="px-4 py-3 text-slate-800">{row.used}</td>
                        <td className="px-4 py-3 text-slate-800">{row.remaining == null ? '—' : row.remaining}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-slate-500">{t('pages.employeeProfile.law.casualNote')}</p>
            </section>

            <section
              className="rounded-2xl border border-white/20 bg-white/10 p-5 shadow-xl backdrop-blur-[12px] [-webkit-backdrop-filter:blur(12px)]"
              style={{ boxShadow: '0 18px 60px rgba(0, 0, 0, 0.35)' }}
            >
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Paperclip className="h-5 w-5 text-slate-700" aria-hidden />
                {t('pages.employeeProfile.section.documents')}
              </h2>
              {canEdit ? (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label className="min-w-[160px] flex-1">
                    <span className="text-xs font-medium text-slate-600">{t('pages.employeeProfile.documents.label')}</span>
                    <input
                      className="input mt-1"
                      value={docLabel}
                      onChange={(e) => setDocLabel(e.target.value)}
                      placeholder={t('pages.employeeProfile.documents.labelPh')}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold ring-1 ring-white/20 backdrop-blur hover:bg-white/20">
                    <input type="file" className="hidden" onChange={onUploadDoc} disabled={docUploading} />
                    {docUploading ? t('common.loading') : t('pages.employeeProfile.documents.choose')}
                  </label>
                </div>
              ) : null}
              <ul className="mt-4 space-y-2">
                {(data.item.fileAttachments || []).length ? (
                  (data.item.fileAttachments || []).map((a) => (
                    <li
                      key={a.storedName}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/15 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <a
                          href={employeeDocPublicUrl(a.storedName)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-sky-200 hover:underline"
                        >
                          {a.label || a.originalName || a.storedName}
                        </a>
                        <div className="text-xs text-slate-400">
                          {a.uploadedAt ? new Date(a.uploadedAt).toLocaleString() : ''}
                        </div>
                      </div>
                      {canEdit ? (
                        <button
                          type="button"
                          className="shrink-0 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/25"
                          onClick={() => onRemoveDoc(a.storedName)}
                        >
                          {t('pages.employeeProfile.documents.remove')}
                        </button>
                      ) : null}
                    </li>
                  ))
                ) : (
                  <li className="text-sm text-slate-500">{t('pages.employeeProfile.documents.empty')}</li>
                )}
              </ul>
            </section>
          </>
        ) : null}
      </div>
    </div>
  )
}
