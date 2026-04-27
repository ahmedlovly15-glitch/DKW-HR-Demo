# نشر ديمو على Render + MongoDB Atlas (Deploy تلقائي)

الهدف: نسخة Demo شغالة على الإنترنت، ومع كل تعديل تعمل `git push` يتعمل Deploy تلقائي.

## 1) تجهيز MongoDB Atlas

- **Network Access**: Add IP → اختر **Allow access from anywhere (0.0.0.0/0)** (للديمو فقط).
- **Database user**: استخدم user موجود أو أنشئ واحد.
- خُد **Connection string** من:
  - Connect → Drivers → Node.js
- اختار اسم DB مثل: `hrms_demo`

مثال (لا تضعه في Git):

`mongodb+srv://<user>:<password>@<cluster-host>/hrms_demo?retryWrites=true&w=majority`

## 2) ارفع المشروع على GitHub

من داخل مجلد `hrms-production`:

```bash
git init
git add .
git commit -m "init demo"
git branch -M main
git remote add origin https://github.com/<USER>/DKW-HR-Demo.git
git push -u origin main
```

## 3) Render Blueprint (render.yaml)

المشروع يحتوي ملف `render.yaml` جاهز.

على Render:
- New → **Blueprint**
- اختر repo
- Render سيعمل Service للـ Backend و Service للـ Frontend

### 3.1) Secrets المطلوبة للـ Backend (API)

داخل Service: `dkw-hr-demo-api` → Environment:

- `MONGO_URI` (من Atlas)
- `JWT_SECRET` (قيمة قوية)
- `CORS_ORIGIN` (هتضيفه بعد ما تعرف رابط الواجهة)

### 3.2) إعداد الـ Frontend (WEB)

داخل Service: `dkw-hr-demo-web` → Environment:

- `VITE_API_URL` = رابط الـ Backend + `/api`
  - مثال: `https://dkw-hr-demo-api.onrender.com/api`

## 4) ضبط CORS بعد ما الواجهة تطلع

بعد ما Render يطلع رابط الواجهة:
- انسخه (مثلاً `https://dkw-hr-demo-web.onrender.com`)
- ارجع للـ API service وضع:
  - `CORS_ORIGIN=https://dkw-hr-demo-web.onrender.com`

## 5) اختبار سريع

- Backend health:
  - افتح: `<API_URL>/api/health`
- Frontend:
  - افتح رابط الواجهة وسجّل دخول.

## 6) تحديثات لاحقة

أي تعديل:
- `git push`
→ Render يعمل Deploy تلقائي للـ services.

