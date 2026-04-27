# HRMS Production (MERN)

Production-ready starter HR Management System.

## Tech
- Frontend: React (Vite) + TailwindCSS
- Backend: Node.js + Express
- DB: MongoDB (Mongoose)
- Auth: JWT + RBAC (Admin/HR/Employee)
- Uploads: Multer (optional)
- Charts: Chart.js
- Payslips: PDFKit (PDF files served from `/uploads`)

## Folder structure
- `backend/` Express API (`/api/...`)
- `frontend/` React app

## Run with Docker (recommended)
From `hrms-production/`:

```bash
docker compose up -d --build
```

- Frontend: `http://127.0.0.1:5173`
- Backend: `http://127.0.0.1:5002/api/health`

## Setup (local)

### 1) Backend
Open a terminal:

```bash
cd backend
copy .env.example .env
npm install
```

Make sure MongoDB is running, then seed:

```bash
npm run seed
```

Run API:

```bash
npm run dev
```

API health: `http://127.0.0.1:5000/api/health`  
Swagger: `http://127.0.0.1:5000/api/docs`

Seeded users:
- Admin: `admin@hrms.local` / `Admin123!`
- HR: `hr@hrms.local` / `Hr123456!`
- Employee: `employee@hrms.local` / `Emp123456!`

### 2) Frontend
In another terminal:

```bash
cd frontend
copy .env.example .env
npm install
npm run dev
```

Frontend: `http://127.0.0.1:5173`

## Notes
- For production, lock down role assignment at `POST /api/auth/register` (currently accepts `role` for convenience).
- Uploaded files are saved under `backend/src/uploads` and served at `http://127.0.0.1:5000/uploads/...`

