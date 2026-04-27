import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'

export function DepartmentsPage() {
  const { t } = useTranslation()
  const [items, setItems] = useState([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deletingId, setDeletingId] = useState('')

  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const { data } = await api.get('/departments')
      setItems(data.items || [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.departments.errors.load'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  async function create() {
    if (!name.trim()) return
    setError('')
    try {
      await api.post('/departments', {
        name: name.trim(),
        description: description.trim() || undefined,
      })
      setName('')
      setDescription('')
      load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.departments.errors.create'))
    }
  }

  async function remove(dept) {
    if (!dept?._id) return
    if (!window.confirm(t('pages.departments.confirmDelete'))) return
    setError('')
    setDeletingId(dept._id)
    try {
      await api.delete(`/departments/${dept._id}`)
      load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.departments.errors.delete'))
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div>
      <div className="text-xl font-semibold text-slate-900">{t('pages.departments.title')}</div>
      <div className="mt-1 text-sm text-slate-600">{t('pages.departments.subtitle')}</div>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input max-w-xs"
          placeholder={t('pages.departments.newPlaceholder')}
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="input max-w-md flex-1"
          placeholder={t('pages.departments.newDescriptionPlaceholder')}
        />
        <button
          onClick={create}
          className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20"
        >
          {t('pages.departments.create')}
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
              <th className="px-4 py-3 font-medium">{t('pages.departments.columns.name')}</th>
              <th className="px-4 py-3 font-medium">{t('pages.departments.columns.description')}</th>
              <th className="px-4 py-3 font-medium w-40 text-end">{t('pages.departments.columns.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={3}>
                  {t('common.loading')}
                </td>
              </tr>
            ) : items.length ? (
              items.map((d) => (
                <tr key={d._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                  <td className="px-4 py-3 text-slate-700">{d.description || t('pages.departments.noDescription')}</td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(d)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
                      >
                        {t('pages.departments.edit')}
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === d._id}
                        onClick={() => remove(d)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50"
                      >
                        {t('pages.departments.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-4 py-4 text-slate-600" colSpan={3}>
                  {t('pages.departments.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing ? (
        <EditDepartmentModal
          department={editing}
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

function EditDepartmentModal({ department, onClose, onSaved }) {
  const { t } = useTranslation()
  const [form, setForm] = useState({
    name: department.name || '',
    description: department.description || '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function setField(k, v) {
    setForm((p) => ({ ...p, [k]: v }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) return
    setError('')
    setLoading(true)
    try {
      await api.patch(`/departments/${department._id}`, {
        name: form.name.trim(),
        description: form.description.trim(),
      })
      onSaved()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.departments.errors.update'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-5 shadow-xl ring-1 ring-white/15">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-white">{t('pages.departments.editModal.title')}</div>
            <div className="mt-1 text-sm text-slate-600">{t('pages.departments.editModal.subtitle')}</div>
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
          <Field label={t('pages.departments.editModal.name')}>
            <input
              className="input"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              autoFocus
            />
          </Field>
          <Field label={t('pages.departments.editModal.description')}>
            <input
              className="input"
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
            />
          </Field>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
          ) : null}

          <button
            disabled={loading}
            className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 disabled:opacity-50"
          >
            {loading ? t('pages.departments.editModal.saving') : t('common.save')}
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
