import { useEffect, useMemo, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'

const DEFAULT_LEAVE_TYPE_OPTIONS = [
  { code: 'annual', label: 'Annual' },
  { code: 'casual', label: 'Casual' },
  { code: 'sick', label: 'Sick' },
  { code: 'unpaid', label: 'Unpaid' },
]

function toIsoDateMidday(dateStr) {
  if (!dateStr) return ''
  const d = new Date(`${dateStr}T12:00:00`)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

export function LeavesPage() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const permSet = useMemo(() => new Set(Array.isArray(user?.permissions) ? user.permissions : []), [user])
  const isApprover = useMemo(
    () => permSet.has('leaves.approve') || ['Admin', 'HR', 'Manager'].includes(user?.role),
    [user, permSet]
  )
  const isHrApprover = useMemo(
    () => ['Admin', 'HR'].includes(user?.role) || permSet.has('company.manage'),
    [user, permSet]
  )
  const showCalendar = useMemo(
    () => permSet.has('leaves.read') || ['Admin', 'HR', 'Manager', 'Employee'].includes(user?.role),
    [user, permSet]
  )
  const [items, setItems] = useState([])
  const [pending, setPending] = useState([])
  const [leaveTypeOptions, setLeaveTypeOptions] = useState(DEFAULT_LEAVE_TYPE_OPTIONS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [form, setForm] = useState({ type: 'annual', from: '', to: '', reason: '', draft: false })
  const [calMonth, setCalMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [calItems, setCalItems] = useState([])
  const [calLoading, setCalLoading] = useState(false)

  const [decisionModal, setDecisionModal] = useState(null)
  const [decisionNote, setDecisionNote] = useState('')
  const [decisionHrNote, setDecisionHrNote] = useState('')

  function setField(k, v) {
    setForm((p) => ({ ...p, [k]: v }))
  }

  async function load() {
    setError('')
    setLoading(true)
    try {
      const [a, b, typesRes] = await Promise.all([
        api.get('/leaves'),
        isApprover ? api.get('/leaves/pending') : Promise.resolve({ data: { items: [] } }),
        api.get('/leaves/types').catch(() => ({ data: { items: [] } })),
      ])
      setItems(a.data.items || [])
      setPending(b.data.items || [])
      const raw = typesRes.data?.items || []
      const opts = raw.length ? raw : DEFAULT_LEAVE_TYPE_OPTIONS
      setLeaveTypeOptions(opts)
      setForm((prev) => {
        const codes = opts.map((x) => x.code)
        if (codes.length && !codes.includes(prev.type)) return { ...prev, type: codes[0] }
        return prev
      })
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.leaves.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  async function loadCalendar() {
    if (!showCalendar || !/^\d{4}-\d{2}$/.test(calMonth)) return
    setCalLoading(true)
    setError('')
    try {
      const { data } = await api.get('/leaves/calendar', { params: { month: calMonth } })
      setCalItems(data.items || [])
    } catch (e) {
      setCalItems([])
      setError(e?.response?.data?.error || e?.message || t('pages.leaves.errors.calendar'))
    } finally {
      setCalLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isApprover])

  useEffect(() => {
    loadCalendar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calMonth, showCalendar])

  async function apply(e) {
    e.preventDefault()
    setError('')
    const from = toIsoDateMidday(form.from)
    const to = toIsoDateMidday(form.to)
    if (!from || !to) {
      setError(t('pages.leaves.errors.dates'))
      return
    }
    try {
      await api.post('/leaves', {
        type: form.type,
        from,
        to,
        reason: form.reason || undefined,
        draft: form.draft,
      })
      const firstType = leaveTypeOptions[0]?.code || 'annual'
      setForm({ type: firstType, from: '', to: '', reason: '', draft: false })
      load()
      loadCalendar()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.leaves.errors.apply'))
    }
  }

  async function submitDraft(id) {
    setError('')
    try {
      await api.post(`/leaves/${id}/submit`)
      load()
      loadCalendar()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.leaves.errors.submitDraft'))
    }
  }

  function openDecision(row, status) {
    setDecisionNote('')
    setDecisionHrNote('')
    setDecisionModal({ row, status })
  }

  async function confirmDecision() {
    if (!decisionModal) return
    setError('')
    try {
      await api.patch(`/leaves/${decisionModal.row._id}/decision`, {
        status: decisionModal.status,
        note: decisionNote || undefined,
        ...(isHrApprover ? { hrNote: decisionHrNote || undefined } : {}),
      })
      setDecisionModal(null)
      load()
      loadCalendar()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.leaves.errors.decide'))
    }
  }

  return (
    <div>
      <div className="text-xl font-semibold text-slate-900">{t('pages.leaves.title')}</div>
      <div className="mt-1 text-sm text-slate-600">{t('pages.leaves.subtitle')}</div>

      <form onSubmit={apply} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-4">
        <label className="block">
          <div className="text-sm font-medium text-slate-700">{t('pages.leaves.type')}</div>
          <select className="input" value={form.type} onChange={(e) => setField('type', e.target.value)}>
            {leaveTypeOptions.map((opt) => {
              const code = opt.code
              const i18nKey = `pages.leaves.types.${code}`
              const tr = t(i18nKey)
              const label = tr !== i18nKey ? tr : opt.label || code
              return (
                <option key={code} value={code}>
                  {label}
                </option>
              )
            })}
          </select>
        </label>
        <label className="block">
          <div className="text-sm font-medium text-slate-700">{t('pages.leaves.from')}</div>
          <input className="input" type="date" value={form.from} onChange={(e) => setField('from', e.target.value)} />
        </label>
        <label className="block">
          <div className="text-sm font-medium text-slate-700">{t('pages.leaves.to')}</div>
          <input className="input" type="date" value={form.to} onChange={(e) => setField('to', e.target.value)} />
        </label>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.draft} onChange={(e) => setField('draft', e.target.checked)} />
            {t('pages.leaves.saveAsDraft')}
          </label>
          <button className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800">
            {form.draft ? t('pages.leaves.saveDraft') : t('pages.leaves.apply')}
          </button>
        </div>
        <label className="block md:col-span-4">
          <div className="text-sm font-medium text-slate-700">{t('pages.leaves.reason')}</div>
          <input className="input" value={form.reason} onChange={(e) => setField('reason', e.target.value)} />
        </label>
      </form>

      {showCalendar ? (
        <Section title={t('pages.leaves.calendarTitle')}>
          <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-4 py-3">
            <label className="block">
              <div className="text-xs font-medium text-slate-600">{t('pages.leaves.calendarMonth')}</div>
              <input className="input" type="month" value={calMonth} onChange={(e) => setCalMonth(e.target.value)} />
            </label>
            <button
              type="button"
              onClick={loadCalendar}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              {t('common.refresh')}
            </button>
          </div>
          <SimpleTable
            loading={calLoading}
            items={calItems}
            loadingText={t('common.loading')}
            emptyText={t('pages.leaves.calendarEmpty')}
            columns={[
              ...(user?.role === 'Employee'
                ? []
                : [{ key: 'employee', label: t('pages.biometricLogs.filters.employee'), render: (x) => x.employee?.name || '—' }]),
              { key: 'type', label: t('pages.leaves.type') },
              { key: 'from', label: t('pages.leaves.from'), render: (x) => fmtDate(x.from) },
              { key: 'to', label: t('pages.leaves.to'), render: (x) => fmtDate(x.to) },
              { key: 'days', label: t('pages.leaves.days') },
              { key: 'status', label: t('pages.attendance.columns.status') },
            ]}
          />
        </Section>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      ) : null}

      {isApprover ? (
        <Section title={user?.role === 'Manager' ? t('pages.leaves.pendingTeam') : t('pages.leaves.pending')}>
          <SimpleTable
            loading={loading}
            items={pending}
            loadingText={t('common.loading')}
            emptyText={t('pages.leaves.empty')}
            columns={[
              { key: 'employee', label: t('pages.biometricLogs.filters.employee'), render: (x) => x.employee?.name || '—' },
              { key: 'type', label: t('pages.leaves.type') },
              { key: 'from', label: t('pages.leaves.from'), render: (x) => fmtDate(x.from) },
              { key: 'to', label: t('pages.leaves.to'), render: (x) => fmtDate(x.to) },
              {
                key: 'actions',
                label: '',
                render: (x) => (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openDecision(x, 'approved')}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {t('pages.leaves.approve')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecision(x, 'rejected')}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      {t('pages.leaves.reject')}
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </Section>
      ) : null}

      <Section title={t('pages.leaves.my')}>
        {!loading && !items.length ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50">
              <ClipboardList className="h-7 w-7 text-slate-500" aria-hidden />
            </div>
            <div className="text-sm font-medium text-slate-900">{t('pages.leaves.myEmptyTitle')}</div>
            <p className="max-w-md text-xs leading-relaxed text-slate-600">{t('pages.leaves.myEmptyHint')}</p>
          </div>
        ) : (
          <SimpleTable
            loading={loading}
            items={items}
            loadingText={t('common.loading')}
            emptyText={t('pages.leaves.empty')}
            columns={[
              { key: 'type', label: t('pages.leaves.type') },
              { key: 'from', label: t('pages.leaves.from'), render: (x) => fmtDate(x.from) },
              { key: 'to', label: t('pages.leaves.to'), render: (x) => fmtDate(x.to) },
              { key: 'days', label: t('pages.leaves.days') },
              { key: 'status', label: t('pages.attendance.columns.status') },
              {
                key: 'actions',
                label: '',
                render: (x) =>
                  x.status === 'draft' ? (
                    <button
                      type="button"
                      onClick={() => submitDraft(x._id)}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      {t('pages.leaves.submitDraft')}
                    </button>
                  ) : null,
              },
            ]}
          />
        )}
      </Section>

      {decisionModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="text-lg font-semibold text-slate-900">
              {decisionModal.status === 'approved' ? t('pages.leaves.approve') : t('pages.leaves.reject')}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {decisionModal.row.employee?.name} · {decisionModal.row.type}
            </p>
            <label className="mt-4 block">
              <span className="text-sm font-medium text-slate-700">{t('pages.leaves.decisionNote')}</span>
              <input className="input mt-1" value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} />
            </label>
            {isHrApprover ? (
              <label className="mt-3 block">
                <span className="text-sm font-medium text-slate-700">{t('pages.leaves.hrNote')}</span>
                <textarea
                  className="input mt-1 min-h-[4rem]"
                  value={decisionHrNote}
                  onChange={(e) => setDecisionHrNote(e.target.value)}
                  placeholder={t('pages.leaves.hrNotePh')}
                />
              </label>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                onClick={() => setDecisionModal(null)}
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                onClick={confirmDecision}
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div className="mt-6">
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">{children}</div>
    </div>
  )
}

function SimpleTable({ loading, items, columns, loadingText, emptyText }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="bg-slate-50 text-slate-600">
        <tr>
          {columns.map((c) => (
            <th key={c.key} className="px-4 py-3 font-medium">
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {loading ? (
          <tr>
            <td className="px-4 py-4 text-slate-600" colSpan={columns.length}>
              {loadingText || 'Loading...'}
            </td>
          </tr>
        ) : items.length ? (
          items.map((x) => (
            <tr key={x._id} className="hover:bg-slate-50">
              {columns.map((c) => (
                <td key={c.key} className="px-4 py-3 text-slate-700">
                  {c.render ? c.render(x) : x[c.key]}
                </td>
              ))}
            </tr>
          ))
        ) : (
          <tr>
            <td className="px-4 py-4 text-slate-600" colSpan={columns.length}>
              {emptyText || 'No items.'}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  )
}

function fmtDate(d) {
  try {
    return new Date(d).toISOString().slice(0, 10)
  } catch {
    return String(d)
  }
}
