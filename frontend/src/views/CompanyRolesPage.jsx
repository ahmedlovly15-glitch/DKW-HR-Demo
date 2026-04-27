import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useToast } from '../components/ToastProvider.jsx'
import { useTranslation } from 'react-i18next'

export function CompanyRolesPage() {
  const toast = useToast()
  const { t } = useTranslation()
  const [roles, setRoles] = useState([])
  const [users, setUsers] = useState([])
  const [allPerms, setAllPerms] = useState([])
  const [templates, setTemplates] = useState([])
  const [templateId, setTemplateId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [form, setForm] = useState({ name: '', permissions: [] })

  async function load() {
    setError('')
    setLoading(true)
    try {
      const [a, b, c, tmpl] = await Promise.all([
        api.get('/company-roles'),
        api.get('/auth/users'),
        api.get('/permissions'),
        api.get('/company-roles/templates').catch(() => ({ data: { items: [] } })),
      ])
      setRoles(a.data.items || [])
      setUsers(b.data.items || [])
      setAllPerms(c.data.all || [])
      setTemplates(tmpl.data.items || [])
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.companyRoles.errors.load'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const grouped = useMemo(() => {
    const g = {}
    for (const p of allPerms || []) {
      const [k] = String(p).split('.')
      g[k] = g[k] || []
      g[k].push(p)
    }
    for (const k of Object.keys(g)) {
      g[k].sort((a, b) => String(a).localeCompare(String(b)))
    }
    return g
  }, [allPerms])

  const sortedGroupKeys = useMemo(() => Object.keys(grouped).sort((a, b) => a.localeCompare(b)), [grouped])

  async function create(e) {
    e.preventDefault()
    setError('')
    try {
      await api.post('/company-roles', { name: form.name, permissions: form.permissions })
      toast.success(t('pages.companyRoles.toast.created'))
      setForm({ name: '', permissions: [] })
      load()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.companyRoles.errors.create'))
    }
  }

  async function remove(id) {
    setError('')
    try {
      await api.delete(`/company-roles/${id}`)
      toast.success(t('pages.companyRoles.toast.deleted'))
      load()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.companyRoles.errors.delete'))
    }
  }

  async function setUserRole(userId, roleId) {
    setError('')
    try {
      await api.patch(`/auth/users/${userId}/role`, { roleId: roleId || null })
      toast.success(t('pages.companyRoles.toast.userUpdated'))
      load()
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.companyRoles.errors.updateUser'))
    }
  }

  function togglePerm(p) {
    setForm((prev) => {
      const s = new Set(prev.permissions)
      if (s.has(p)) s.delete(p)
      else s.add(p)
      return { ...prev, permissions: Array.from(s) }
    })
  }

  function groupLabel(key) {
    return t(`pages.companyRoles.permGroups.${key}`, { defaultValue: key })
  }

  const totalPerms = allPerms?.length ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">{t('pages.companyRoles.title')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('pages.companyRoles.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/15"
        >
          {t('common.refresh')}
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-300/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">{error}</div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 shadow-lg backdrop-blur-md [-webkit-backdrop-filter:blur(12px)]">
          <h2 className="text-sm font-semibold text-white">{t('pages.companyRoles.createRole')}</h2>
          <form onSubmit={create} className="mt-4 space-y-4">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">{t('pages.companyRoles.name')}</span>
              <input
                className="input mt-1"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                autoComplete="off"
              />
            </label>

            {templates.length ? (
              <label className="block">
                <span className="text-xs font-medium text-slate-600">{t('pages.companyRoles.templateLabel')}</span>
                <select
                  className="input mt-1"
                  value={templateId}
                  onChange={(e) => {
                    const id = e.target.value
                    setTemplateId(id)
                    const tmpl = templates.find((x) => x.id === id)
                    if (tmpl?.permissions) {
                      setForm((p) => ({ ...p, permissions: [...tmpl.permissions] }))
                    }
                  }}
                >
                  <option value="">{t('pages.companyRoles.templateNone')}</option>
                  {templates.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-400">{t('pages.companyRoles.templateHint')}</p>
              </label>
            ) : null}

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{t('pages.companyRoles.permsLabel')}</span>
                <span className="text-xs text-slate-400">
                  {t('pages.companyRoles.selectedSummary', { count: form.permissions.length, total: totalPerms })}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">{t('pages.companyRoles.permHint')}</p>

              <div className="mt-3 max-h-[min(22rem,55vh)] overflow-y-auto rounded-xl border border-white/10 bg-black/20 px-3 py-3">
                <div className="space-y-5">
                  {sortedGroupKeys.map((k) => {
                    const perms = grouped[k] || []
                    return (
                      <div key={k}>
                        <div className="border-b border-white/10 pb-1 text-xs font-semibold text-slate-700">{groupLabel(k)}</div>
                        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                          {perms.map((p) => (
                            <li key={p}>
                              <label className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-0.5 hover:bg-white/[0.04]">
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/35 bg-white/10 text-sky-500 focus:ring-sky-400/50"
                                  checked={form.permissions.includes(p)}
                                  onChange={() => togglePerm(p)}
                                />
                                <span className="break-all text-xs leading-snug text-slate-800">{p}</span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-white/15 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20 sm:w-auto sm:px-6"
            >
              {t('pages.companyRoles.create')}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 shadow-lg backdrop-blur-md [-webkit-backdrop-filter:blur(12px)]">
          <h2 className="text-sm font-semibold text-white">{t('pages.companyRoles.existingRoles')}</h2>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">{t('common.loading')}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {roles.map((r) => (
                <li
                  key={r._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/15 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-white">{r.name}</div>
                    <div className="text-xs text-slate-400">{t('pages.companyRoles.permCount', { count: (r.permissions || []).length })}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(r._id)}
                    className="shrink-0 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/25"
                  >
                    {t('pages.companyRoles.delete')}
                  </button>
                </li>
              ))}
              {!roles.length ? <li className="text-sm text-slate-500">{t('pages.companyRoles.emptyRoles')}</li> : null}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 shadow-lg backdrop-blur-md [-webkit-backdrop-filter:blur(12px)]">
        <h2 className="text-sm font-semibold text-white">{t('pages.companyRoles.assignSection')}</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('pages.companyRoles.columns.name')}
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('pages.companyRoles.columns.email')}
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('pages.companyRoles.columns.builtinRole')}
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t('pages.companyRoles.columns.customRole')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {(users || []).map((u) => (
                <tr key={u._id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3 font-medium text-white">{u.name}</td>
                  <td className="px-4 py-3 text-slate-700">{u.email}</td>
                  <td className="px-4 py-3 text-slate-700">{u.role}</td>
                  <td className="px-4 py-3">
                    <select
                      className="input !py-1.5 !text-xs"
                      value={u.roleId?._id || u.roleId || ''}
                      onChange={(e) => setUserRole(u._id, e.target.value)}
                    >
                      <option value="">—</option>
                      {roles.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
              {!users.length ? (
                <tr>
                  <td className="px-4 py-4 text-slate-500" colSpan={4}>
                    {t('pages.companyRoles.emptyUsers')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
