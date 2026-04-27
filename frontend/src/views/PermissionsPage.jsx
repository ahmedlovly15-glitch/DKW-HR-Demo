import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useTranslation } from 'react-i18next'

const ROLES = ['Admin', 'HR', 'Manager', 'Employee']

export function PermissionsPage() {
  const { t } = useTranslation()
  const [all, setAll] = useState([])
  const [roles, setRoles] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const { data } = await api.get('/permissions')
      setAll(data.all || [])
      setRoles(data.roles || {})
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.permissions.errors.load'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  const grouped = useMemo(() => {
    const groups = {}
    for (const p of all) {
      const [g] = p.split('.')
      groups[g] = groups[g] || []
      groups[g].push(p)
    }
    return groups
  }, [all])

  function toggle(role, perm) {
    setRoles((prev) => {
      const current = new Set(prev[role] || [])
      if (current.has(perm)) current.delete(perm)
      else current.add(perm)
      return { ...prev, [role]: Array.from(current) }
    })
  }

  async function save() {
    setError('')
    setSaving(true)
    try {
      await api.put('/permissions', { roles })
      await load()
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('pages.permissions.errors.save'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.permissions.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.permissions.subtitle')}</div>
        </div>
        <button
          onClick={save}
          disabled={saving || loading}
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? t('common.saving') : t('common.save')}
        </button>
      </div>

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      ) : null}

      {loading ? (
        <div className="mt-6 text-sm text-slate-600">{t('common.loading')}</div>
      ) : (
        <div className="mt-6 space-y-6">
          {Object.entries(grouped).map(([group, perms]) => (
            <div key={group} className="rounded-xl border border-slate-200">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">
                {group.toUpperCase()}
              </div>
              <div className="overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t('pages.permissions.permission')}</th>
                      {ROLES.map((r) => (
                        <th key={r} className="px-4 py-3 font-medium">
                          {r}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {perms.map((perm) => (
                      <tr key={perm} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{perm}</td>
                        {ROLES.map((r) => (
                          <td key={r} className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={(roles[r] || []).includes(perm)}
                              onChange={() => toggle(r, perm)}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

