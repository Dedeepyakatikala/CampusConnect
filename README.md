# Hyundai CampusConnect

Responsive React + TypeScript frontend and FastAPI backend for campus recruitment management.

## Features

- Persistent students, colleges, drives, test scores, and interview progression
- Student and college CSV import with preview, templates, and row-level results
- Search, filters, sorting, pagination, and filtered CSV exports
- Sample data seeding tops up colleges and drives to 30 each and applicants to 30 per pipeline stage
- Resume upload support
- Online-test mark-range filter
- Direct dashboard access without a login page
- JWT-protected recruitment APIs
- 30-second refresh polling from the frontend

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
| `CORS_ORIGINS` | `https://campusconnect-web-kq7a.onrender.com` |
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

Set `CORS_ORIGINS` on Render to the exact public frontend origin. The current Render frontend origin is included in the backend defaults; add any other deployed frontend origins as comma-separated values.

## Persistent uploads

The included file storage is local disk and is suitable for local development or a Render disk. Render ephemeral filesystem storage is not permanent, and the free tier has no attached persistent disk. For permanent resume storage on free tiers, use Cloudinary or Supabase Storage and set the returned public URL in `resume_url`; the current upload implementation does not require an external account for local testing.

## Access

The dashboard opens directly without a login page. It creates a local demo JWT session for API requests; the backend routes remain JWT-protected. The current demo login accepts any non-empty email/password pair and does not provide a real user directory or role-specific authorization. Do not expose sensitive production data with this demo authentication; connect a real identity provider and role policy before production use. Set `JWT_SECRET` to a long random environment secret in every deployed environment.

## CSV imports

Student template columns: `name,email,phone,college,department,graduation_year`.
College template columns: `name,location,tier,contact` (`tier` is optional).
The import screens preview the first rows; after confirmation, the API returns each source row number with its success or validation reason. Existing records and duplicates within the upload are rejected explicitly.

## Database backup

```powers
$env:DATABASE_URL="postgresql://..."
pg_dump "$env:DATABASE_URL" --format=custom --file=campusconnect.backup
pg_restore --clean --dbname="$env:DATABASE_URL" campusconnect.backup
```

For SQLite local development, stop the backend and copy `backend/campus.db` to a safe location. Restore by stopping the backend and replacing that file with the backup copy. Also back up the configured upload directory if resume files must be retained.
