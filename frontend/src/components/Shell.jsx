import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'
import { LanguageSelect } from './LanguageSelect.jsx'
import { NotificationBell } from './NotificationBell.jsx'

const SIDEBAR_OPEN_KEY = 'hrms.sidebar.openGroups.v1'

const navGroups = [
  {
    id: 'overview',
    titleKey: 'nav.groups.overview',
    items: [{ to: '/', key: 'nav.dashboard' }],
  },
  {
    id: 'administration',
    titleKey: 'nav.groups.administration',
    items: [
      { to: '/permissions', key: 'nav.permissions', roles: ['Admin'], perm: 'roles.manage' },
      { to: '/company-roles', key: 'nav.companyRoles', roles: ['Admin'], perm: 'roles.manage' },
      { to: '/audit-logs', key: 'nav.auditLogs', roles: ['Admin', 'HR'], perm: 'audit.read' },
      { to: '/settings', key: 'nav.settings', roles: ['Admin', 'HR'], perm: 'company.manage' },
      { to: '/scratch-results', key: 'nav.scratchResults', roles: ['Admin', 'HR', 'SuperAdmin'] },
    ],
  },
  {
    id: 'organization',
    titleKey: 'nav.groups.organization',
    items: [
      { to: '/branches', key: 'nav.branches', roles: ['Admin', 'HR'], perm: 'departments.read' },
      { to: '/departments', key: 'nav.departments', roles: ['Admin', 'HR'], perm: 'departments.read' },
    ],
  },
  {
    id: 'attendanceBio',
    titleKey: 'nav.groups.attendanceBio',
    items: [
      { to: '/fingerprint', key: 'nav.fingerprint', roles: ['Admin', 'HR'], perm: 'biometric.devices.manage' },
      { to: '/attendance', key: 'nav.attendance', roles: ['Admin', 'HR'], perm: 'attendance.read' },
    ],
  },
  {
    id: 'workforce',
    titleKey: 'nav.groups.workforce',
    items: [
      { to: '/employees', key: 'nav.employees', roles: ['Admin', 'HR', 'Manager'], perm: 'employees.read' },
      { to: '/leaves', key: 'nav.leaves' },
    ],
  },
  {
    id: 'compensation',
    titleKey: 'nav.groups.compensation',
    items: [
      { to: '/advances', key: 'nav.advances' },
      {
        to: '/payroll',
        key: 'nav.payroll',
        roles: ['Admin', 'HR', 'Manager', 'Employee'],
        perm: 'payroll.read',
      },
    ],
  },
]

function pathMatchesNav(to, pathname) {
  if (to === '/') return pathname === '/' || pathname === ''
  if (to === '/employees') return pathname === '/employees'
  return pathname === to || pathname.startsWith(`${to}/`)
}

function navItemVisible(n, role, permSet) {
  if (!n.perm && !n.roles?.length) return true
  const roleOk = n.roles?.length ? n.roles.includes(role) : false
  const permOk = n.perm ? permSet.has(n.perm) : false
  if (n.perm && n.roles?.length) return roleOk || permOk
  if (n.perm) return permOk
  return roleOk
}

export function Shell() {
  const { user, logout } = useAuth()
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const watermarkUrl = `${import.meta.env.BASE_URL}company-watermark.png`
  const isRtl = i18n.dir() === 'rtl'

  const visibleGroups = useMemo(() => {
    const role = user?.role
    const permSet = new Set(Array.isArray(user?.permissions) ? user.permissions : [])
    return navGroups
      .map((g) => {
        let items = g.items.filter((n) => navItemVisible(n, role, permSet))
        if (g.id === 'overview' && user?.employee) {
          const empId = typeof user.employee === 'object' ? user.employee._id || user.employee.id : user.employee
          if (empId) {
            items = [...items, { to: `/employees/profile/${empId}`, key: 'nav.myProfile' }]
          }
        }
        return { ...g, items }
      })
      .filter((g) => g.items.length > 0)
  }, [user])

  const defaultOpen = useMemo(() => {
    const o = {}
    for (const g of visibleGroups) o[g.id] = true
    return o
  }, [visibleGroups])

  const [openByGroup, setOpenByGroup] = useState(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_OPEN_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : null
    } catch {
      return null
    }
  })

  const mergedOpen = useMemo(() => ({ ...defaultOpen, ...(openByGroup || {}) }), [defaultOpen, openByGroup])

  const setGroupOpen = useCallback(
    (groupId, open) => {
      setOpenByGroup((prev) => {
        const base = { ...defaultOpen, ...(prev || {}) }
        const next = { ...base, [groupId]: open }
        try {
          localStorage.setItem(SIDEBAR_OPEN_KEY, JSON.stringify(next))
        } catch {
          /* ignore */
        }
        return next
      })
    },
    [defaultOpen]
  )

  useEffect(() => {
    const path = location.pathname || '/'
    setOpenByGroup((prev) => {
      const base = { ...defaultOpen, ...(prev || {}) }
      let changed = false
      for (const g of visibleGroups) {
        const hasActive = g.items.some((n) => pathMatchesNav(n.to, path))
        if (hasActive && base[g.id] !== true) {
          base[g.id] = true
          changed = true
        }
      }
      if (!changed) return prev
      try {
        localStorage.setItem(SIDEBAR_OPEN_KEY, JSON.stringify(base))
      } catch {
        /* ignore */
      }
      return base
    })
  }, [location.pathname, visibleGroups, defaultOpen])

  const linkClass = ({ isActive }) =>
    `rounded-xl px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-white/15 text-white shadow-[0_0_20px_rgba(255,255,255,0.08)] ring-1 ring-white/20'
        : 'text-white/80 hover:bg-white/10 hover:text-white'
    }`

  return (
    <div className="app-shell min-h-screen">
      <div className="relative z-[1] mx-auto max-w-7xl px-4 py-4 md:py-5">
        <header className="glass-panel mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:mb-5 md:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={watermarkUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-xl border border-white/20 bg-white/10 object-contain p-0.5 shadow-lg"
              draggable={false}
            />
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold text-white drop-shadow-sm">{t('app.name')}</div>
              <div className="truncate text-sm text-white/70">
                {user?.name} · <span className="font-medium text-white">{user?.role}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user?.role && user.role !== 'SuperAdmin' ? <NotificationBell /> : null}
            <LanguageSelect className="lang-select-header" />
            <button
              type="button"
              onClick={logout}
              className="btn-glass-ghost px-3 py-2 text-sm"
            >
              {t('common.logout')}
            </button>
          </div>
        </header>

        <div className="flex min-h-[calc(100vh-8rem)] flex-col gap-4 md:flex-row md:gap-5">
          <aside className="glass-panel w-full shrink-0 p-3 md:w-[280px] md:p-4">
            <nav
              className="flex max-h-[min(70vh,520px)] flex-col gap-2 overflow-y-auto md:max-h-none md:overflow-visible"
              aria-label={t('app.name')}
            >
              {visibleGroups.map((g, idx) => {
                const open = mergedOpen[g.id] !== false
                const path = location.pathname || '/'
                const groupHasActive = g.items.some((n) => pathMatchesNav(n.to, path))
                return (
                  <div key={g.id} className={idx === 0 ? '' : 'border-t border-white/10 pt-2'}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-start text-[11px] font-semibold uppercase tracking-wide text-white/55 transition hover:bg-white/10 hover:text-white/90"
                      aria-expanded={open}
                      aria-controls={`nav-group-${g.id}`}
                      id={`nav-group-${g.id}-btn`}
                      onClick={() => setGroupOpen(g.id, !open)}
                    >
                      <span className="truncate">{t(g.titleKey)}</span>
                      <svg
                        className={`h-4 w-4 shrink-0 text-white/40 transition-transform ${
                          open ? (isRtl ? 'rotate-90' : '-rotate-180') : ''
                        }`}
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        aria-hidden
                      >
                        <path
                          fillRule="evenodd"
                          d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                    <div
                      id={`nav-group-${g.id}`}
                      role="region"
                      aria-labelledby={`nav-group-${g.id}-btn`}
                      hidden={!open}
                      className={open ? 'mt-1 flex flex-col gap-0.5' : 'hidden'}
                    >
                      {g.items.map((n) => (
                        <NavLink key={n.to} to={n.to} end={n.to === '/'} className={linkClass}>
                          <span className="flex items-center gap-2">
                            {groupHasActive && pathMatchesNav(n.to, path) ? (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" aria-hidden />
                            ) : (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-transparent" aria-hidden />
                            )}
                            <span className="truncate">{t(n.key)}</span>
                          </span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                )
              })}
            </nav>
          </aside>

          <main className="glass-panel app-main-glass min-h-[50vh] flex-1 p-4 md:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
