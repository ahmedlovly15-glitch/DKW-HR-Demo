# HRMS – خريطة ربط (Frontend ↔ Backend ↔ DB)

هذا الملف يشرح “مين بينادي مين” داخل النظام: صفحات الواجهة (React) ↔ مسارات الـ API (Express) ↔ Models (MongoDB/Mongoose) ↔ الصلاحيات (RBAC).

## 1) التشغيل والبيئة

- **Frontend (Vite)**: `http://localhost:5173`
- **Backend (Express)**: `http://127.0.0.1:5002`
- **Swagger**: `http://127.0.0.1:5002/api/docs`
- **Health**: `GET /api/health`

في وضع التطوير، الواجهة تستخدم `baseURL = /api` مع proxy في Vite، وبالتالي أي نداء `api.get('/employees')` يذهب تلقائيًا إلى `http://127.0.0.1:5002/api/employees`.

## 2) الشكل العام (High-level)

```text
[Browser]
  |
  |  React (Routes/Views) -> axios (baseURL=/api) -> Vite proxy
  v
[Backend Express /api/*]
  |
  |  Auth Middleware (JWT) + Tenant (Company) + RBAC (Role/Permissions)
  v
[Controllers] -> [Services] -> [Mongoose Models] -> [MongoDB]
```

## 3) Routing – صفحات الواجهة (Frontend)

المسارات الأساسية موجودة في: `frontend/src/routes/AppRouter.jsx`

| Route (UI) | View | حماية الوصول |
|---|---|---|
| `/login` | `LoginPage` | مفتوح |
| `/register` | `RegisterPage` | مفتوح |
| `/` | `DashboardPage` | لازم تسجيل دخول |
| `/employees` | `EmployeesPage` | Admin/HR/Manager + `employees.read` |
| `/employees/profile/:id` | `EmployeeProfilePage` | لازم تسجيل دخول |
| `/departments` | `DepartmentsPage` | Admin/HR + `departments.read` |
| `/branches` | `BranchesPage` | Admin/HR + `departments.read` |
| `/attendance` | `AttendancePage` | Admin/HR + `attendance.read` |
| `/leaves` | `LeavesPage` | لازم تسجيل دخول |
| `/payroll` | `PayrollPage` | لازم تسجيل دخول |
| `/advances` | `AdvancesPage` | لازم تسجيل دخول |
| `/fingerprint` | `FingerprintPage` | Admin/HR + `biometric.devices.manage` |
| `/permissions` | `PermissionsPage` | Admin + `roles.manage` |
| `/company-roles` | `CompanyRolesPage` | Admin + `roles.manage` |
| `/audit-logs` | `AuditLogsPage` | Admin/HR + `audit.read` |
| `/settings` | `SettingsPage` | Admin/HR + `company.manage` |

## 4) Routing – مسارات الـ API (Backend)

تجميع المسارات موجود في: `backend/src/app.js`

| Base Path | Route file | نطاق وظيفي |
|---|---|---|
| `/api/auth` | `routes/authRoutes.js` | تسجيل/دخول/JWT/مستخدمين |
| `/api/employees` | `routes/employeeRoutes.js` | إدارة الموظفين |
| `/api/employees/profile` | `routes/employeeProfileRoutes.js` | “عرض الموظف” (Profile) |
| `/api/departments` | `routes/departmentRoutes.js` | الأقسام |
| `/api/branches` | `routes/branchRoutes.js` | الفروع |
| `/api/attendance` | `routes/attendanceRoutes.js` | حضور/انصراف + تقارير |
| `/api/leaves` | `routes/leaveRoutes.js` | الإجازات |
| `/api/payroll` | `routes/payrollRoutes.js` | الرواتب |
| `/api/dashboard` | `routes/dashboardRoutes.js` | لوحة التحكم |
| `/api/reports` | `routes/reportsRoutes.js` | تقارير/KPIs |
| `/api/notifications` | `routes/notificationRoutes.js` | إشعارات |
| `/api/biometric` | `routes/biometricRoutes.js` | أجهزة بصمة + Sync |
| `/api/settings` | `routes/settingsRoutes.js` | إعدادات الشركة |
| `/api/permissions` | `routes/permissionsRoutes.js` | صلاحيات/قوائم |
| `/api/company-roles` | `routes/companyRoleRoutes.js` | أدوار مخصصة داخل الشركة |
| `/api/audit-logs` | `routes/auditRoutes.js` | تدقيق (Audit) |
| `/api/dev` | `routes/devRoutes.js` | أدوات تطوير (قد تُعطّل في الإنتاج) |

## 5) Models (MongoDB Collections)

الموديلات موجودة في: `backend/src/models/*`

| Model | الغرض |
|---|---|
| `User` | حساب دخول + Role + ربط بموظف |
| `Company` | الشركة (Tenant) |
| `Employee` | ملف الموظف |
| `Department` | قسم |
| `Branch` | فرع |
| `Attendance` | سجل يومي مُعالج (check-in/out, status, late) |
| `AttendanceLog` | “بصمات خام” (punch logs) من الأجهزة/الإدخال |
| `Leave` | طلبات الإجازات |
| `Payroll` | مسيرات/رواتب |
| `Advance` | سلف/قروض |
| `Notification` | إشعارات |
| `AuditLog` | سجل تدقيق |
| `RolePermissions` | صلاحيات الأدوار الافتراضية داخل شركة |
| `CompanyRole` | تعريفات أدوار مخصصة |
| `CompanySettings` | إعدادات الشركة |
| `BiometricDevice` | أجهزة البصمة |

## 6) RBAC – الأدوار والصلاحيات

مفاتيح الصلاحيات: `backend/src/utils/permissions.js`

- أدوار Built-in: `Admin`, `HR`, `Manager`, `Employee`, `SuperAdmin`
- كل API مهم غالبًا يستخدم:
  - `protect` (JWT)
  - `requireTenant` (تحديد company)
  - `requireRole(...)` و/أو `requirePermission(...)`

ملاحظة عملية:
- **Employee** (الموظف) غالبًا يكون له “Self-service” على بياناته فقط (حسب كل route).

## 7) الحضور والانصراف – تدفق البيانات (Flow)

### 7.1 تسجيل حركة بصمة (Raw log)

**Endpoint**: `POST /api/attendance/device-log`

يمر على `logs[]` ثم:

```text
AttendanceController.deviceLog
  -> find employee (deviceUserId/email)
  -> applyPunch(...)
      -> يكتب في AttendanceLog
      -> يحدّث/ينشئ Attendance لليوم (ملخص اليوم)
```

### 7.2 عرض حضور موظف

**Endpoint**: `GET /api/attendance?employeeId=...`

- Admin/HR: يقدر يحدد `employeeId`
- Employee: يعرض حضوره هو فقط (بدون employeeId)
- الفلترة بالمدى: `from=YYYY-MM-DD` و `to=YYYY-MM-DD` على حقل `Attendance.day`

### 7.3 إعادة حساب الشهر من الـ logs

**Endpoint**: `POST /api/attendance/recalc` مع:

```json
{ "month": "YYYY-MM", "employeeId": "optional" }
```

## 8) “عرض الموظف” – إيه اللي بيرتبط بإيه؟

صفحة: `EmployeeProfilePage` تعرض عادةً:

- بيانات الموظف الأساسية (`Employee`)
- الملخصات/الإحصائيات (لو موجودة)
- حضور وانصراف (من `Attendance` أو تقارير شهرية)
- رواتب/سلف/إجازات حسب الصلاحيات

القاعدة: “عرض الموظف” غالبًا يجمع بيانات من عدة endpoints، لذلك أي “لا يوجد سجلات” قد يكون:
- فعلاً لا توجد بيانات في DB لنفس الفترة/الشهر
- أو 403/401 بسبب Role/Permission
- أو فلترة الشهر/التاريخ خطأ

## 9) Checklist سريع لو بيانات الحضور لا تظهر

- هل في `AttendanceLog` حركات بالفعل؟ (بصمات خام)
- هل تم تشغيل `recalc` للشهر؟
- هل الموظف لديه `biometricUserId` أو ربط صحيح؟
- هل الواجهة تطلب الشهر الصحيح؟
- هل المستخدم الحالي لديه صلاحية قراءة الحضور؟

---

**مخرجات هذا المستند**: استخدم الملف مع `HRMS_Map.pdf` (المُولّد تلقائيًا) للمشاركة/الطباعة.

