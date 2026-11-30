import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './ProtectedRoute.jsx'
import { Shell } from '../components/Shell.jsx'
import { useTranslation } from 'react-i18next'

const LoginPage = lazy(() => import('../views/LoginPage.jsx').then((m) => ({ default: m.LoginPage })))
const FirstPasswordPage = lazy(() =>
  import('../views/FirstPasswordPage.jsx').then((m) => ({ default: m.FirstPasswordPage }))
)
const RegisterPage = lazy(() => import('../views/RegisterPage.jsx').then((m) => ({ default: m.RegisterPage })))
const DashboardPage = lazy(() => import('../views/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage })))
const EmployeesPage = lazy(() => import('../views/EmployeesPage.jsx').then((m) => ({ default: m.EmployeesPage })))
const DepartmentsPage = lazy(() => import('../views/DepartmentsPage.jsx').then((m) => ({ default: m.DepartmentsPage })))
const AttendancePage = lazy(() => import('../views/AttendancePage.jsx').then((m) => ({ default: m.AttendancePage })))
const LeavesPage = lazy(() => import('../views/LeavesPage.jsx').then((m) => ({ default: m.LeavesPage })))
const PayrollPage = lazy(() => import('../views/PayrollPage.jsx').then((m) => ({ default: m.PayrollPage })))
const FingerprintPage = lazy(() =>
  import('../views/FingerprintPage.jsx').then((m) => ({ default: m.FingerprintPage }))
)
const PermissionsPage = lazy(() => import('../views/PermissionsPage.jsx').then((m) => ({ default: m.PermissionsPage })))
const BranchesPage = lazy(() => import('../views/BranchesPage.jsx').then((m) => ({ default: m.BranchesPage })))
const SettingsPage = lazy(() => import('../views/SettingsPage.jsx').then((m) => ({ default: m.SettingsPage })))
const AdvancesPage = lazy(() => import('../views/AdvancesPage.jsx').then((m) => ({ default: m.AdvancesPage })))
const CompanyRolesPage = lazy(() => import('../views/CompanyRolesPage.jsx').then((m) => ({ default: m.CompanyRolesPage })))
const AuditLogsPage = lazy(() => import('../views/AuditLogsPage.jsx').then((m) => ({ default: m.AuditLogsPage })))
const EmployeeProfilePage = lazy(() =>
  import('../views/EmployeeProfilePage.jsx').then((m) => ({ default: m.EmployeeProfilePage }))
)
const ScratchPage = lazy(() => import('../views/ScratchPage.jsx').then((m) => ({ default: m.ScratchPage })))
const ScratchDeskPage = lazy(() => import('../views/ScratchDeskPage.jsx').then((m) => ({ default: m.ScratchDeskPage })))
const ScratchResultsPage = lazy(() =>
  import('../views/ScratchResultsPage.jsx').then((m) => ({ default: m.ScratchResultsPage }))
)

function RouteFallback() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-[40vh] items-center justify-center bg-[#1a1a2e] text-sm text-slate-300">
      {t('common.loading')}
    </div>
  )
}

export function AppRouter() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/scratch" element={<ScratchPage />} />
        <Route path="/scratch-desk" element={<ScratchDeskPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/first-password" element={<FirstPasswordPage />} />
          <Route element={<Shell />}>
            <Route index element={<DashboardPage />} />
            <Route path="/employees/profile/:id" element={<EmployeeProfilePage />} />
            <Route
              element={<ProtectedRoute roles={['Admin', 'HR', 'Manager']} permission="employees.read" />}
            >
              <Route path="/employees" element={<EmployeesPage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin', 'HR']} permission="departments.read" />}>
              <Route path="/branches" element={<BranchesPage />} />
              <Route path="/departments" element={<DepartmentsPage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin', 'HR']} permission="biometric.devices.manage" />}>
              <Route path="/fingerprint" element={<FingerprintPage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin']} permission="roles.manage" />}>
              <Route path="/permissions" element={<PermissionsPage />} />
              <Route path="/company-roles" element={<CompanyRolesPage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin', 'HR']} permission="audit.read" />}>
              <Route path="/audit-logs" element={<AuditLogsPage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin', 'HR']} permission="company.manage" />}>
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin', 'HR']} permission="attendance.read" />}>
              <Route path="/attendance" element={<AttendancePage />} />
            </Route>
            <Route element={<ProtectedRoute roles={['Admin', 'HR', 'SuperAdmin']} />}>
              <Route path="/scratch-results" element={<ScratchResultsPage />} />
            </Route>
            <Route path="/leaves" element={<LeavesPage />} />
            <Route path="/payroll" element={<PayrollPage />} />
            <Route path="/advances" element={<AdvancesPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
