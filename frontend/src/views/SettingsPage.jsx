import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'

export function SettingsPage() {
  const { t } = useTranslation()
  const [item, setItem] = useState(null)
  const [form, setForm] = useState({
    workStartTime: '09:00',
    graceHours: 0.25,
    expectedHoursPerDay: 8,
    payrollWorkingDaysPerMonth: 22,
    payrollRateBasis: 'scheduled',
    payrollOvertimeMultiplier: 1.5,
    payrollLateMultiplier: 1,
    payrollEarlyLeaveMultiplier: 1,
    advancesMaxAmount: 0,
    advancesMaxActive: 0,
  })
  const [customLeaveTypes, setCustomLeaveTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')

  function setField(k, v) {
    setForm((p) => ({ ...p, [k]: v }))
  }

  const load = useCallback(async () => {
    setError('')
    setOk('')
    setLoading(true)
    try {
      const { data } = await api.get('/settings')
      setItem(data.item || null)
      const a = data.item?.attendance || {}
      const adv = data.item?.advances || {}
      const h = Number(a.workStartHour ?? 9)
      const m = Number(a.workStartMinute ?? 0)
      const time = `${String(Number.isFinite(h) ? h : 9).padStart(2, '0')}:${String(Number.isFinite(m) ? m : 0).padStart(2, '0')}`
      setForm({
        workStartTime: time,
        graceHours: Math.round(((Number(a.graceMinutes ?? 15) / 60) * 100)) / 100,
        expectedHoursPerDay: Math.round(((Number(a.expectedMinutesPerDay ?? 480) / 60) * 10)) / 10,
        payrollWorkingDaysPerMonth: a.payrollWorkingDaysPerMonth ?? 22,
        payrollRateBasis: a.payrollRateBasis ?? 'scheduled',
        payrollOvertimeMultiplier: a.payrollOvertimeMultiplier ?? 1.5,
        payrollLateMultiplier: a.payrollLateMultiplier ?? 1,
        payrollEarlyLeaveMultiplier: a.payrollEarlyLeaveMultiplier ?? 1,
        advancesMaxAmount: adv.maxAmountPerRequest ?? 0,
        advancesMaxActive: adv.maxActivePerEmployee ?? 0,
      })
      const lt = data.item?.leave?.customTypes
      setCustomLeaveTypes(Array.isArray(lt) ? lt.map((x) => ({ code: x.code || '', label: x.label || '' })) : [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.settings.errors.load'))
    } finally {
      setLoading(false)
    }
  }, [t])

  async function save(e) {
    e.preventDefault()
    setError('')
    setOk('')
    setSaving(true)
    try {
      const t0 = String(form.workStartTime || '').trim()
      const m = /^(\d{1,2}):(\d{2})$/.exec(t0)
      const workStartHour = m ? Math.max(0, Math.min(23, Number(m[1]) || 0)) : 9
      const workStartMinute = m ? Math.max(0, Math.min(59, Number(m[2]) || 0)) : 0
      const payload = {
        attendance: {
          workStartHour,
          workStartMinute,
          graceMinutes: Math.max(0, Math.round((Number(form.graceHours) || 0) * 60)),
          expectedMinutesPerDay: Math.max(0, Math.round((Number(form.expectedHoursPerDay) || 0) * 60)),
          payrollWorkingDaysPerMonth: Math.max(1, Number(form.payrollWorkingDaysPerMonth) || 22),
          payrollRateBasis: String(form.payrollRateBasis || 'scheduled'),
          payrollOvertimeMultiplier: Math.max(0, Number(form.payrollOvertimeMultiplier) || 0),
          payrollLateMultiplier: Math.max(0, Number(form.payrollLateMultiplier) || 0),
          payrollEarlyLeaveMultiplier: Math.max(0, Number(form.payrollEarlyLeaveMultiplier) || 0),
        },
        leave: {
          customTypes: customLeaveTypes
            .map((x) => ({ code: String(x.code || '').trim(), label: String(x.label || '').trim() }))
            .filter((x) => x.code && x.label),
        },
        advances: {
          maxAmountPerRequest: Math.max(0, Number(form.advancesMaxAmount) || 0),
          maxActivePerEmployee: Math.max(0, Number(form.advancesMaxActive) || 0),
        },
      }
      const { data } = await api.put('/settings', payload)
      setItem(data.item || null)
      setOk(t('pages.settings.saved'))
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.settings.errors.save'))
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    load()
  }, [load])

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.settings.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.settings.subtitle')}</div>
        </div>
        <button
          type="button"
          onClick={load}
          className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15"
        >
          {t('common.refresh')}
        </button>
      </div>

      {error ? (
        <div className="glass-alert mt-4 rounded-xl px-3 py-2 text-sm">{error}</div>
      ) : null}
      {ok ? (
        <div className="mt-4 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">
          {ok}
        </div>
      ) : null}

      <div className="mt-6 glass-card rounded-2xl p-5 md:p-6">
        {loading ? (
          <div className="text-sm text-slate-600">{t('common.loading')}</div>
        ) : (
          <form onSubmit={save} className="grid gap-5">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t('pages.settings.workStartTime')}>
                <input className="input" type="time" value={form.workStartTime} onChange={(e) => setField('workStartTime', e.target.value)} />
              </Field>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t('pages.settings.graceHours')}>
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="0.25"
                  max={24}
                  value={form.graceHours}
                  onChange={(e) => setField('graceHours', e.target.value)}
                />
              </Field>
              <Field label={t('pages.settings.expectedHoursPerDay')}>
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="0.5"
                  max={24}
                  value={form.expectedHoursPerDay}
                  onChange={(e) => setField('expectedHoursPerDay', e.target.value)}
                />
              </Field>
            </div>

            <div className="text-xs text-slate-500">
              {t('pages.settings.summaryLine', {
                time: form.workStartTime,
                grace: form.graceHours,
              })}
            </div>

            <div className="border-t border-white/10 pt-5">
              <div className="text-sm font-semibold text-slate-900">{t('pages.settings.payrollPolicyTitle')}</div>
              <p className="mt-1 text-xs text-slate-500">{t('pages.settings.payrollPolicyHint')}</p>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <Field label={t('pages.settings.payrollWorkingDaysPerMonth')}>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={31}
                    value={form.payrollWorkingDaysPerMonth}
                    onChange={(e) => setField('payrollWorkingDaysPerMonth', e.target.value)}
                  />
                </Field>
                <Field label={t('pages.settings.payrollRateBasis')}>
                  <select
                    className="input"
                    value={form.payrollRateBasis}
                    onChange={(e) => setField('payrollRateBasis', e.target.value)}
                  >
                    <option value="scheduled">{t('pages.settings.payrollRateBasisOptions.scheduled')}</option>
                    <option value="punchDays">{t('pages.settings.payrollRateBasisOptions.punchDays')}</option>
                    <option value="workedMinutes">{t('pages.settings.payrollRateBasisOptions.workedMinutes')}</option>
                  </select>
                </Field>
                <Field label={t('pages.settings.payrollOvertimeMultiplier')}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.1"
                    value={form.payrollOvertimeMultiplier}
                    onChange={(e) => setField('payrollOvertimeMultiplier', e.target.value)}
                  />
                </Field>
                <Field label={t('pages.settings.payrollLateMultiplier')}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.1"
                    value={form.payrollLateMultiplier}
                    onChange={(e) => setField('payrollLateMultiplier', e.target.value)}
                  />
                </Field>
                <Field label={t('pages.settings.payrollEarlyLeaveMultiplier')}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.1"
                    value={form.payrollEarlyLeaveMultiplier}
                    onChange={(e) => setField('payrollEarlyLeaveMultiplier', e.target.value)}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-white/10 pt-5">
              <div className="text-sm font-semibold text-slate-900">{t('pages.settings.advancesTitle')}</div>
              <p className="mt-1 text-xs text-slate-500">{t('pages.settings.advancesHint')}</p>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <Field label={t('pages.settings.advancesMaxAmount')}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.advancesMaxAmount}
                    onChange={(e) => setField('advancesMaxAmount', e.target.value)}
                  />
                </Field>
                <Field label={t('pages.settings.advancesMaxActive')}>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={form.advancesMaxActive}
                    onChange={(e) => setField('advancesMaxActive', e.target.value)}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-white/10 pt-5">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{t('pages.settings.leaveTypesTitle')}</div>
                  <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
                    {t('pages.settings.leaveTypesHint')}
                  </p>
                </div>
                <button
                  type="button"
                  className="mt-2 inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15 sm:mt-0"
                  onClick={() => setCustomLeaveTypes((p) => [...p, { code: '', label: '' }])}
                >
                  <Plus className="h-4 w-4 opacity-90" aria-hidden />
                  {t('pages.settings.addLeaveType')}
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {customLeaveTypes.length ? (
                  customLeaveTypes.map((row, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-white/15 bg-white/[0.06] p-4 ring-1 ring-white/10 backdrop-blur-sm [-webkit-backdrop-filter:blur(8px)]"
                    >
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end lg:gap-4">
                        <label className="block sm:col-span-1 lg:col-span-4">
                          <span className="text-xs font-medium text-slate-600">{t('pages.settings.leaveTypeCode')}</span>
                          <input
                            className="input mt-1.5 text-sm"
                            value={row.code}
                            onChange={(e) => {
                              const v = e.target.value
                              setCustomLeaveTypes((p) => p.map((r, i) => (i === idx ? { ...r, code: v } : r)))
                            }}
                            placeholder="study"
                            dir="ltr"
                            autoComplete="off"
                          />
                        </label>
                        <label className="block sm:col-span-1 lg:col-span-5">
                          <span className="text-xs font-medium text-slate-600">{t('pages.settings.leaveTypeLabel')}</span>
                          <input
                            className="input mt-1.5 text-sm"
                            value={row.label}
                            onChange={(e) => {
                              const v = e.target.value
                              setCustomLeaveTypes((p) => p.map((r, i) => (i === idx ? { ...r, label: v } : r)))
                            }}
                            placeholder={t('pages.settings.leaveTypeLabelPh')}
                            autoComplete="off"
                          />
                        </label>
                        <div className="flex sm:col-span-2 lg:col-span-3 lg:pb-0.5">
                          <button
                            type="button"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2.5 text-sm font-semibold text-rose-100 ring-1 ring-rose-400/20 hover:bg-rose-500/25 lg:w-full"
                            onClick={() => setCustomLeaveTypes((p) => p.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
                            {t('pages.settings.removeLeaveType')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed border-white/20 bg-white/[0.03] px-4 py-8 text-center text-sm text-slate-400">
                    {t('pages.settings.leaveTypesEmpty')}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-white/15 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
              >
                {saving ? t('common.saving') : t('common.save')}
              </button>
              <div className="font-mono text-[11px] leading-snug text-slate-400 break-all sm:max-w-[min(100%,24rem)] sm:text-end">
                {t('pages.settings.settingsId')}: {item?._id || '—'}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="text-sm font-medium text-slate-700">{label}</div>
      <div className="mt-1">{children}</div>
    </label>
  )
}

