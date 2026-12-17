# Student Management System

A full-stack administration app for managing students, courses and departments.

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, React Router, Bootstrap 5 (+ custom CSS) |
| Backend | Python, FastAPI, SQLAlchemy 2 (ORM), Pydantic v2, Alembic migrations |
| Database | PostgreSQL |

**Why this stack:** FastAPI validates input automatically and publishes Swagger docs; SQLAlchemy sends
parameterized queries (protection against SQL injection); Alembic keeps the schema versioned; PostgreSQL
enforces foreign keys, unique and check constraints; React + Vite gives a fast single-page UI.

The application starts with an **empty database**. No sample or seed data exists anywhere; every record is created
through the interface. There is no login screen, because the task does not require authentication.

## Project structure

```
student-management-system/
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── .env.example            <- copy to .env (never commit .env)
│   ├── alembic.ini
│   ├── alembic/versions/0001_initial_schema.py   <- database schema
│   ├── app/
│   │   ├── main.py             FastAPI app, CORS, routers
│   │   ├── config.py           settings from environment variables
│   │   ├── database.py         engine + session
│   │   ├── models.py           SQLAlchemy tables
│   │   ├── schemas.py          request/response validation
│   │   ├── errors.py           safe, consistent error responses
│   │   └── routers/            students, courses, departments, dashboard
│   └── tests/                  pytest suite (runs on a separate test database)
└── frontend/
    ├── package.json, vite.config.js, index.html, .env.example
    └── src/
        ├── api.js, validation.js, format.js, styles.css, App.jsx, main.jsx
        ├── components/         Layout, Modal, ConfirmDialog, Toasts, ui
        ├── pages/              Dashboard, Students, StudentForm, StudentProfile, Courses, Departments
        └── __tests__/          validation unit tests + UI<->API integration test
```

## Database design

```
departments 1 ──< courses 1 ──< students >── 1 departments
```

* `departments` — id, name (unique), code (unique), description, created_at
* `courses` — id, name, code (unique), department_id → departments, duration_years (1–8), description, created_at
* `students` — id, student_id (unique), full_name, email (unique), phone, gender, date_of_birth, address,
  department_id → departments, course_id → courses, academic_year, admission_date, status, created_at, updated_at

Foreign keys use `ON DELETE RESTRICT`: a course or department that is still referenced cannot be deleted. Check
constraints limit `gender` to Male/Female/Other and `status` to active/inactive. The API additionally requires that a
student's course belongs to the student's department.

## 1. Prerequisites (Windows)

Install: **Python 3.11 or newer**, **Node.js 20 or newer (LTS)**, and **PostgreSQL 15 or newer**
(https://www.postgresql.org/download/windows/ — remember the password you set for the `postgres` user).

Check in PowerShell:

```powershell
python --version
node --version
psql --version
```

If `psql` is not found, use its full path in the commands below, e.g.
`& "C:\Program Files\PostgreSQL\16\bin\psql.exe"`.

## 2. Create the databases

Run from any directory. Enter the `postgres` password when asked. Choose your own password instead of `ChangeMe123`
(use letters and digits only, to keep the connection URL simple).

```powershell
psql -U postgres -c "CREATE USER sms_user WITH PASSWORD 'ChangeMe123';"
psql -U postgres -c "CREATE DATABASE student_management OWNER sms_user;"
psql -U postgres -c "CREATE DATABASE student_management_test OWNER sms_user;"
```

`student_management` is the real application database. `student_management_test` is used only by automated tests.

## 3. Backend setup

All commands run from the `backend` folder:

```powershell
cd student-management-system\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
notepad .env          # replace CHANGE_ME with your sms_user password (both URLs)
alembic upgrade head  # creates the tables
```

Start the API (from `backend`, with the virtual environment active):

```powershell
uvicorn app.main:app --reload --port 8000
```

* API: http://localhost:8000/api
* Swagger UI (interactive API documentation): http://localhost:8000/docs
* Health check: http://localhost:8000/api/health

## 4. Frontend setup

Open a **second** PowerShell window. From the `frontend` folder:

```powershell
cd student-management-system\frontend
npm install
npm run dev
```

Open http://localhost:5173. If your API is not on port 8000, copy `.env.example` to `.env` and change `VITE_API_URL`.

**First use:** add a department → add a course → add students. The dashboard shows a checklist while it is empty.

## 5. API summary

| Method & path | Purpose |
|---------------|---------|
| `GET /api/dashboard/stats` | Totals, active/inactive, courses, recently added (7 days), recent students, students per department |
| `GET /api/students` | List with `q`, `course_id`, `department_id`, `status`, `sort_by` (`full_name`, `admission_date`, `student_id`, `created_at`), `order`, `page`, `page_size` |
| `POST /api/students` · `GET/PUT/DELETE /api/students/{id}` | Create, read, update, delete a student |
| `GET/POST /api/courses` · `GET/PUT/DELETE /api/courses/{id}` | Courses (list supports `q`, `department_id`) |
| `GET/POST /api/departments` · `GET/PUT/DELETE /api/departments/{id}` | Departments |

Status codes: 200/201/204 success, 404 not found, 409 duplicate or record in use, 422 validation error.
Errors look like `{"detail": "...", "errors": [{"field": "email", "message": "..."}]}`.

## 6. Running the tests

**Backend (pytest)** — from `backend`, virtual environment active. Uses `TEST_DATABASE_URL` and **empties its tables
before each test**, so it refuses to run if that URL equals `DATABASE_URL`:

```powershell
python -m pytest
```

**Frontend unit tests** — from `frontend`:

```powershell
npm test
```

**Frontend ↔ backend integration test** (renders the real UI and talks to a real API and PostgreSQL). It needs a second
API instance connected to the *test* database. Run `python -m pytest` once first (it migrates the test database).

Window 1 — from `backend`:

```powershell
$env:DATABASE_URL = "postgresql+psycopg://sms_user:ChangeMe123@localhost:5432/student_management_test"
uvicorn app.main:app --port 8001
```

Window 2 — from `frontend`:

```powershell
$env:VITE_API_URL = "http://localhost:8001/api"
npm test
```

The integration test stops with an error if the target database already contains data, and it deletes what it creates.
Without `VITE_API_URL` it is reported as *skipped*.

## 7. Troubleshooting

| Problem | Fix |
|---------|-----|
| `Activate.ps1 cannot be loaded because running scripts is disabled` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, then activate again |
| `psql` is not recognised | Add `C:\Program Files\PostgreSQL\16\bin` to PATH, or call `psql.exe` by full path |
| `password authentication failed for user "sms_user"` | The password in `backend\.env` differs from the one used in `CREATE USER`. Fix `.env` or run `ALTER USER sms_user WITH PASSWORD '...'` |
| `database "student_management" does not exist` | Run the three `CREATE ...` commands in section 2 |
| `relation "students" does not exist` | Run `alembic upgrade head` from `backend` |
| `ValidationError ... database_url Field required` | `backend\.env` is missing. Copy `.env.example` to `.env` |
| Password contains `@`, `:` or `/` | URL-encode it in the URL (`@` → `%40`) or choose a simpler password |
| Browser shows "Cannot reach the server" | Backend is not running on port 8000, or `VITE_API_URL` is wrong |
| Browser console shows a CORS error | Add your frontend address to `CORS_ORIGINS` in `backend\.env` and restart the API |
| `Port 8000 is already in use` | Start with `--port 8010` and set `VITE_API_URL=http://localhost:8010/api` |
| `Port 5173 is already in use` | Close the other Vite window (the port is fixed so CORS settings stay valid) |
| Tests: `TEST_DATABASE_URL must differ from DATABASE_URL` | Give the two variables different database names |
