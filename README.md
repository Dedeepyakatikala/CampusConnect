# Hyundai CampusConnect

Responsive React + TypeScript frontend and FastAPI backend for campus recruitment management.

## Features

- Persistent students, colleges, drives, test scores, and interview progression
- CSV student import
- Resume upload support
- Online-test mark-range filter
- Protected API routes with JWT authentication
- Any valid email/password pair can create a local demo session
- 5-second live polling from the frontend

## Local development

Frontend:

```powers
cd frontend
npm install
cp .env.example .env
npm run dev
```

Backend:

```powers
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
set DATABASE_URL=sqlite:///./campus.db
set JWT_SECRET=replace-with-a-long-random-secret
set CORS_ORIGINS=http://localhost:5173
uvicorn app.main:app --reload --port 8000
```

Open `http://localhost:5173`.

## Production environment variables

### Frontend (Vercel)

| Variable | Example |
|---|---|
| `VITE_API_URL` | `https://campusconnect-api.onrender.com` |

### Backend (Render)

| Variable | Example |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `JWT_SECRET` | long random secret |
| `CORS_ORIGINS` | `https://your-project.vercel.app` |
| `UPLOAD_DIR` | `/tmp/uploads` or persistent disk path |

Neon PostgreSQL connection strings must use `postgresql://` or `postgres://`.

## Deploy database

1. Create a free Neon PostgreSQL project.
2. Copy the pooled connection string.
3. Set it as `DATABASE_URL` on Render.
4. Use `/health` to verify database deployment.

## Deploy backend

1. Push this repository to GitHub.
2. In Render, create a Web Service from the repository.
3. Set the root directory to `backend`.
4. Choose Docker.
5. Add `DATABASE_URL`, `JWT_SECRET`, and `CORS_ORIGINS`.
6. Render provides the public backend HTTPS URL.

## Deploy frontend

1. Import the repository into Vercel.
2. Set the root directory to `frontend`.
3. Set `VITE_API_URL` to the public Render URL.
4. Deploy.

Vercel will provide the public HTTPS frontend URL. Update `CORS_ORIGINS` on Render to that exact URL.

## Persistent uploads

The included file storage is local disk and is suitable for local development or a Render disk. Render ephemeral filesystem storage is not permanent, and the free tier has no attached persistent disk. For permanent resume storage on free tiers, use Cloudinary or Supabase Storage and set the returned public URL in `resume_url`; the current upload implementation does not require an external account for local testing.

## Authentication

The requested demo login accepts any non-empty email/password combination and returns a JWT. This should not be used for sensitive production data; replace it with administrator/password validation when a real user directory is required.

## Database backup

```powers
$env:DATABASE_URL="postgresql://..."
pg_dump "$env:DATABASE_URL" --format=custom --file=campusconnect.backup
pg_restore --clean --dbname="$env:DATABASE_URL" campusconnect.backup
```
