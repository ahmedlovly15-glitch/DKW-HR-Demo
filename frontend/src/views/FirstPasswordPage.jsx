import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useAuth } from '../providers/AuthProvider'
import { LanguageSelect } from '../components/LanguageSelect.jsx'

export function FirstPasswordPage() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const { user, setUserFields } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    if (newPassword.length < 6) {
      setError(t('pages.auth.firstPassword.errors.short'))
      return
    }
    if (newPassword !== confirm) {
      setError(t('pages.auth.firstPassword.errors.mismatch'))
      return
    }
    setLoading(true)
    try {
      await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      })
      setUserFields({ mustChangePassword: false })
      nav('/', { replace: true })
    } catch (e2) {
      setError(e2?.response?.data?.error || e2?.message || t('pages.auth.firstPassword.errors.save'))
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
              <div className="text-xl font-semibold text-slate-900">{t('pages.auth.firstPassword.title')}</div>
              <div className="mt-1 text-sm text-slate-600">
                {t('pages.auth.firstPassword.subtitle', { name: user?.name || '' })}
              </div>
            </div>
            <LanguageSelect className="input !w-auto !shrink-0 !py-2 !text-sm" />
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.firstPassword.current')}</div>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="input mt-1"
                autoComplete="current-password"
                required
              />
            </label>
            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.firstPassword.new')}</div>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input mt-1"
                autoComplete="new-password"
                required
                minLength={6}
              />
            </label>
            <label className="block">
              <div className="text-sm font-medium text-slate-700">{t('pages.auth.firstPassword.confirm')}</div>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="input mt-1"
                autoComplete="new-password"
                required
                minLength={6}
              />
            </label>

            {error ? <div className="glass-alert rounded-2xl px-3 py-2 text-sm">{error}</div> : null}

            <button type="submit" disabled={loading} className="btn-glass-primary w-full disabled:opacity-50">
              {loading ? t('common.loading') : t('pages.auth.firstPassword.submit')}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
