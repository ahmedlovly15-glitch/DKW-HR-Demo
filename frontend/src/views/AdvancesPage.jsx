import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'

export function AdvancesPage() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const permSet = useMemo(() => new Set(Array.isArray(user?.permissions) ? user.permissions : []), [user])
  const isApprover = useMemo(
    () => permSet.has('advances.approve') || ['Admin', 'HR'].includes(user?.role),
    [user, permSet]
  )
  const canRequestAdvance = useMemo(() => Boolean(user?.employee), [user])

  const [my, setMy] = useState([])
  const [pending, setPending] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const [form, setForm] = useState({ amount: '', reason: '' })
  const [decision, setDecision] = useState({ installmentsCount: 3, startMonth: new Date().toISOString().slice(0, 7) })

  function setF(k, v) {
    setForm((p) => ({ ...p, [k]: v }))
  }
  function setD(k, v) {
    setDecision((p) => ({ ...p, [k]: v }))
  }

  async function load() {
    setError('')
    setLoading(true)
    try {
      const [a, b] = await Promise.all([
        api.get('/advances/me'),
        isApprover ? api.get('/advances/pending') : Promise.resolve({ data: { items: [] } }),
      ])
      setMy(a.data.items || [])
      setPending(b.data.items || [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.advances.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isApprover, user?.employee])

  async function submit(e) {
    e.preventDefault()
    setError('')
    try {
      await api.post('/advances', { amount: Number(form.amount), reason: form.reason || undefined })
      setForm({ amount: '', reason: '' })
      load()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.advances.errors.create'))
    }
  }

  async function decide(id, status) {
    setError('')
    setBusyId(id)
    try {
      await api.patch(`/advances/${id}/decision`, {
        status,
        installmentsCount: Number(decision.installmentsCount || 1),
        startMonth: decision.startMonth || undefined,
      })
      load()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.advances.errors.decide'))
    } finally {
      setBusyId('')
    }
  }

  return (
    <div>
      <div className="text-xl font-semibold text-slate-900">{t('pages.advances.title')}</div>
      <div className="mt-1 text-sm text-slate-600">
        {isApprover ? t('pages.advances.subtitleApprover') : t('pages.advances.subtitleMe')}
      </div>

      {canRequestAdvance ? (
        <form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-4">
          <label className="block">
            <div className="text-sm font-medium text-slate-700">{t('pages.advances.amount')}</div>
            <input className="input" value={form.amount} onChange={(e) => setF('amount', e.target.value)} placeholder="1000" />
          </label>
          <label className="block md:col-span-3">
            <div className="text-sm font-medium text-slate-700">{t('pages.advances.reason')}</div>
            <input className="input" value={form.reason} onChange={(e) => setF('reason', e.target.value)} />
          </label>
          <div className="md:col-span-4">
            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 md:w-auto"
            >
              {t('pages.advances.submit')}
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      ) : null}

      {isApprover ? (
        <div className="mt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="text-sm font-semibold text-slate-900">{t('pages.advances.pending')}</div>
            <div className="flex items-end gap-2">
              <label className="block">
                <div className="text-xs font-medium text-slate-600">{t('pages.advances.startMonth')}</div>
                <input className="input" value={decision.startMonth} onChange={(e) => setD('startMonth', e.target.value)} placeholder="YYYY-MM" />
              </label>
              <label className="block">
                <div className="text-xs font-medium text-slate-600">{t('pages.advances.count')}</div>
                <input className="input" value={decision.installmentsCount} onChange={(e) => setD('installmentsCount', e.target.value)} />
              </label>
            </div>
          </div>

          <Table
            loading={loading}
            emptyText={t('pages.advances.empty')}
            items={pending}
            columns={[
              { key: 'employee', label: t('pages.biometricLogs.filters.employee'), render: (x) => x.employee?.name || '—' },
              { key: 'amount', label: t('pages.advances.amount') },
              { key: 'reason', label: t('pages.advances.reason') },
              { key: 'status', label: t('pages.payroll.status') },
              {
                key: 'actions',
                label: '',
                render: (x) => (
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === x._id}
                      onClick={() => decide(x._id, 'approved')}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {t('pages.advances.approve')}
                    </button>
                    <button
                      disabled={busyId === x._id}
                      onClick={() => decide(x._id, 'rejected')}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      {t('pages.advances.reject')}
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      ) : null}

      <div className="mt-6">
        <div className="text-sm font-semibold text-slate-900">{t('pages.advances.my')}</div>
        <Table
          loading={loading}
          emptyText={t('pages.advances.empty')}
          items={my}
          columns={[
            { key: 'createdAt', label: 'Date', render: (x) => new Date(x.createdAt).toISOString().slice(0, 10) },
            { key: 'amount', label: t('pages.advances.amount') },
            { key: 'status', label: t('pages.payroll.status') },
            { key: 'installments', label: t('pages.advances.installments'), render: (x) => (x.installments?.length ? x.installments.length : '—') },
          ]}
        />
      </div>
    </div>
  )
}

function Table({ loading, items, columns, emptyText }) {
  const { t } = useTranslation()
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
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
                {t('common.loading')}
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
    </div>
  )
}
