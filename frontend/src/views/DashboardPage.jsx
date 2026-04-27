import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar } from 'react-chartjs-2'
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import { api } from '../lib/api'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend)

ChartJS.defaults.color = '#cbd5e1'
ChartJS.defaults.borderColor = 'rgba(255, 255, 255, 0.12)'
ChartJS.defaults.font.family =
  "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, 'Apple Color Emoji', 'Segoe UI Emoji'"

export function DashboardPage() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const [stats, setStats] = useState(null)
  const [kpis, setKpis] = useState(null)
  const [meEmp, setMeEmp] = useState(null)
  const [meDaily, setMeDaily] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    if (user?.role === 'Employee') {
      Promise.all([
        api.get('/employees/me'),
        api.get('/dashboard/me-daily').catch(() => ({ data: null })),
      ])
        .then(([r, d]) => {
          if (!alive) return
          setMeEmp(r.data.item)
          setMeDaily(d.data || null)
        })
        .catch((e) => alive && setError(e?.response?.data?.error || e?.message || t('pages.dashboard.errors.loadProfile')))
      return () => {
        alive = false
      }
    }

    api
      .get('/dashboard/stats')
      .then((r) => alive && setStats(r.data))
      .catch((e) => alive && setError(e?.response?.data?.error || e?.message || t('pages.dashboard.errors.loadStats')))
    api
      .get('/reports/kpis')
      .then((r) => alive && setKpis(r.data))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [user?.role, t])

  const chart = useMemo(() => {
    const s = stats || {}
    return {
      labels: [
        t('pages.dashboard.metrics.employees'),
        t('pages.dashboard.metrics.active'),
        t('pages.dashboard.metrics.pendingLeaves'),
        t('pages.dashboard.metrics.todayAttendance'),
      ],
      datasets: [
        {
          label: t('pages.dashboard.chartDatasetLabel'),
          data: [s.employeesCount || 0, s.activeEmployeesCount || 0, s.pendingLeavesCount || 0, s.todayAttendance || 0],
          backgroundColor: ['#6366f1', '#8b5cf6', '#38bdf8', '#a78bfa'],
        },
      ],
    }
  }, [stats, t])

  if (user?.role === 'Employee') {
    const ta = meDaily?.todayAttendance
    return (
      <div>
        <div className="flex items-end justify-between">
          <div>
            <div className="text-xl font-semibold text-slate-900">{t('pages.dashboard.myTitle')}</div>
            <div className="mt-1 text-sm text-slate-600">{t('pages.dashboard.mySubtitle')}</div>
          </div>
        </div>

        {error ? (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {meDaily ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <EmpCard
              label={t('pages.dashboard.todayStatus')}
              value={ta?.status || (ta?.checkInAt ? t('pages.dashboard.checkedIn') : t('pages.dashboard.noAttendanceYet'))}
            />
            <EmpCard label={t('pages.dashboard.pendingLeavesCount')} value={meDaily.pendingLeaves ?? 0} />
            <EmpCard label={t('pages.dashboard.draftLeavesCount')} value={meDaily.draftLeaves ?? 0} />
            <EmpCard label={t('pages.dashboard.pendingAdvancesCount')} value={meDaily.pendingAdvances ?? 0} />
          </div>
        ) : null}

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="text-sm font-medium text-slate-700">{t('pages.dashboard.employment')}</div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Card label={t('pages.employees.columns.name')} value={meEmp?.name || user?.name || '—'} dark={false} />
              <Card
                label={t('pages.employees.columns.code')}
                value={meEmp?.employeeCode || meEmp?.biometricUserId || '—'}
                dark={false}
              />
              <Card
                label={t('pages.employees.columns.hireDate')}
                value={meEmp?.hireDate ? new Date(meEmp.hireDate).toISOString().slice(0, 10) : '—'}
                dark={false}
              />
              <Card label={t('pages.employees.modal.biometricCode')} value={meEmp?.biometricUserId || '—'} dark={false} />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="text-sm font-medium text-slate-700">{t('pages.dashboard.department')}</div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Card label={t('pages.employees.columns.department')} value={meEmp?.department?.name || '—'} dark={false} />
              <Card label={t('pages.employees.modal.position')} value={meEmp?.position || '—'} dark={false} />
              <Card label={t('pages.employees.columns.status')} value={meEmp?.status || '—'} dark={false} />
              <Card label={t('pages.employees.columns.salary')} value={meEmp?.salary ?? '—'} dark={false} />
            </div>
          </div>
        </div>

        {meDaily?.recentLeaves?.length ? (
          <div className="mt-6 rounded-xl border border-slate-200 p-4">
            <div className="text-sm font-semibold text-slate-900">{t('pages.dashboard.recentLeaves')}</div>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {meDaily.recentLeaves.map((row) => (
                <li key={`${row._id || row.from}-${row.type}`} className="flex flex-wrap gap-2 py-2 text-slate-700">
                  <span className="font-medium">{row.type}</span>
                  <span>
                    {row.from ? new Date(row.from).toISOString().slice(0, 10) : '—'} →{' '}
                    {row.to ? new Date(row.to).toISOString().slice(0, 10) : '—'}
                  </span>
                  <span className="text-slate-500">{row.status}</span>
                </li>
              ))}
            </ul>
            <Link to="/leaves" className="mt-2 inline-block text-sm font-semibold text-indigo-700 hover:underline">
              {t('pages.dashboard.goToLeaves')}
            </Link>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xl font-semibold text-slate-900">{t('pages.dashboard.title')}</div>
          <div className="mt-1 text-sm text-slate-600">{t('pages.dashboard.subtitle')}</div>
        </div>
      </div>

      {error ? (
        <div className="glass-alert mt-4 rounded-2xl px-3 py-2 text-sm">{error}</div>
      ) : null}

      {stats && (stats.unmappedPunchCount7d > 0 || stats.biometricDevicesWithErrors > 0) ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {stats.unmappedPunchCount7d > 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                {t('pages.dashboard.alerts.unmappedTitle')}
              </div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{stats.unmappedPunchCount7d}</div>
              <p className="mt-1 text-xs text-slate-600">{t('pages.dashboard.alerts.unmappedHint')}</p>
              <Link
                to="/fingerprint"
                className="mt-2 inline-block text-sm font-semibold text-indigo-700 hover:underline"
              >
                {t('pages.dashboard.alerts.openUnmapped')}
              </Link>
            </div>
          ) : null}
          {stats.biometricDevicesWithErrors > 0 ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-rose-900">
                {t('pages.dashboard.alerts.deviceErrorsTitle')}
              </div>
              <div className="mt-1 text-2xl font-semibold text-slate-900">{stats.biometricDevicesWithErrors}</div>
              <p className="mt-1 text-xs text-slate-600">{t('pages.dashboard.alerts.deviceErrorsHint')}</p>
              <Link
                to="/fingerprint"
                className="mt-2 inline-block text-sm font-semibold text-indigo-700 hover:underline"
              >
                {t('pages.dashboard.alerts.openDevices')}
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-sm font-medium text-slate-800">{t('pages.dashboard.sections.overview')}</div>
          <div className="mt-3">
            <Bar data={chart} options={{ responsive: true, plugins: { legend: { display: false } } }} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-sm font-medium text-slate-800">{t('pages.dashboard.sections.counts')}</div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Card label={t('pages.dashboard.metrics.employees')} value={stats?.employeesCount ?? '—'} />
            <Card label={t('pages.dashboard.metrics.active')} value={stats?.activeEmployeesCount ?? '—'} />
            <Card label={t('pages.dashboard.metrics.pendingLeaves')} value={stats?.pendingLeavesCount ?? '—'} />
            <Card label={t('pages.dashboard.metrics.todayAttendance')} value={stats?.todayAttendance ?? '—'} />
          </div>
        </div>

        {kpis ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-2">
            <div className="text-sm font-medium text-slate-800">{t('pages.dashboard.kpisTitle', { month: kpis.month })}</div>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Card label={t('pages.dashboard.kpiLate')} value={kpis.attendance?.lateMinutes ?? 0} />
              <Card label={t('pages.dashboard.kpiOvertime')} value={kpis.attendance?.overtimeMinutes ?? 0} />
              <Card label={t('pages.dashboard.kpiEarlyLeave')} value={kpis.attendance?.earlyLeaveMinutes ?? 0} />
              <Card label={t('pages.dashboard.kpiWorked')} value={kpis.attendance?.workedMinutes ?? 0} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function Card({ label, value, dark = true }) {
  return (
    <div className={dark ? 'rounded-xl border border-slate-100 bg-slate-50 p-3' : 'rounded-lg border border-slate-100 bg-slate-50/80 p-3'}>
      <div
        className={`text-xs font-medium uppercase tracking-wide ${dark ? 'text-slate-600' : 'text-slate-600'}`}
      >
        {label}
      </div>
      <div className={`mt-1 text-2xl font-semibold ${dark ? 'text-slate-900' : 'text-slate-900'}`}>{value}</div>
    </div>
  )
}

function EmpCard({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-600">{label}</div>
      <div className="mt-1 text-xl font-semibold text-slate-900">{value}</div>
    </div>
  )
}
