import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'
import { LanguageSelect } from '../components/LanguageSelect.jsx'

export function LoginPage() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const { login } = useAuth()
  const [fingerprintPin, setFingerprintPin] = useState('')
  const [password, setPassword] = useState('0000')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login({
        fingerprintPin: fingerprintPin.trim(),
        password,
      })
      nav('/')
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.auth.login.errors.login'))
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
              <div className="text-xl font-semibold text-slate-900">{t('pages.auth.login.title')}</div>
              <div className="mt-1 text-sm text-slate-600">{t('pages.auth.login.subtitle')}</div>
            </div>
            <LanguageSelect className="input !w-auto !shrink-0 !py-2 !text-sm" />
          </div>

          <p className="mt-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs leading-relaxed text-slate-600">
            {t('pages.auth.login.bootstrapHint')}
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.login.fingerprintPin')}</div>
              <input
                value={fingerprintPin}
                onChange={(e) => setFingerprintPin(e.target.value)}
                className="input mt-1"
                placeholder={t('pages.auth.login.fingerprintPinPh')}
                inputMode="numeric"
                autoComplete="off"
                name="fingerprintPin"
                required
              />
              <div className="mt-1 text-xs text-slate-500">{t('pages.auth.login.fingerprintHint')}</div>
            </label>

            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.login.password')}</div>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                className="input mt-1"
                placeholder="0000"
                autoComplete="current-password"
                required
              />
            </label>

            {error ? (
              <div className="glass-alert rounded-2xl px-3 py-2 text-sm">
                {error}
              </div>
            ) : null}

            <div className="grid gap-2 md:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setFingerprintPin('1000')
                  setPassword('0000')
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                {t('pages.auth.login.demoFill')}
              </button>
              <button
                disabled={loading}
                className="btn-glass-primary w-full disabled:opacity-50"
              >
                {loading ? t('common.loading') : t('pages.auth.login.submit')}
              </button>
            </div>
          </form>

          <div className="mt-4 text-sm text-slate-600">
            {t('pages.auth.login.noAccount')}{' '}
            <Link className="font-medium text-indigo-300 underline hover:text-indigo-200" to="/register">
              {t('pages.auth.login.registerCta')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
