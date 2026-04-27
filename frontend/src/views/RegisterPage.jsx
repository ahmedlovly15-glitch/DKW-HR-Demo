import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'
import { LanguageSelect } from '../components/LanguageSelect.jsx'

export function RegisterPage() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const { registerCompany } = useAuth()
  const [form, setForm] = useState({ companyName: '', adminName: '', adminEmail: '', password: '' })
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
      await registerCompany(form)
      nav('/')
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.auth.register.errors.register'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app-shell min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-md items-center px-4">
        <div className="glass-panel auth-surface w-full p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xl font-semibold text-slate-900">{t('pages.auth.register.title')}</div>
              <div className="mt-1 text-sm text-slate-600">{t('pages.auth.register.subtitle')}</div>
            </div>
            <LanguageSelect className="input !w-auto !shrink-0 !py-2 !text-sm" />
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.register.companyName')}</div>
              <input
                value={form.companyName}
                onChange={(e) => setField('companyName', e.target.value)}
                className="input mt-1"
              />
            </label>

            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.register.adminName')}</div>
              <input
                value={form.adminName}
                onChange={(e) => setField('adminName', e.target.value)}
                className="input mt-1"
              />
            </label>

            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.register.adminEmail')}</div>
              <input
                value={form.adminEmail}
                onChange={(e) => setField('adminEmail', e.target.value)}
                className="input mt-1"
              />
            </label>

            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.register.password')}</div>
              <input
                value={form.password}
                onChange={(e) => setField('password', e.target.value)}
                type="password"
                className="input mt-1"
              />
            </label>

            {error ? (
              <div className="glass-alert rounded-2xl px-3 py-2 text-sm">
                {error}
              </div>
            ) : null}

            <button
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? t('common.loading') : t('pages.auth.register.submit')}
            </button>
          </form>

          <div className="mt-4 text-sm text-slate-600">
            {t('pages.auth.register.haveAccount')}{' '}
            <Link className="font-medium text-indigo-300 underline hover:text-indigo-200" to="/login">
              {t('pages.auth.register.loginCta')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

