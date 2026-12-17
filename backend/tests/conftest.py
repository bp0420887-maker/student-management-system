"""Test setup.

The tests run against a SEPARATE PostgreSQL database (TEST_DATABASE_URL) whose tables are
emptied before every test. The application's own database is never touched.
"""
import os
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _read_dotenv() -> dict[str, str]:
    values = {}
    env_file = BACKEND_DIR / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                values[key.strip()] = value.strip()
    return values


_dotenv = _read_dotenv()
TEST_URL = os.environ.get("TEST_DATABASE_URL") or _dotenv.get("TEST_DATABASE_URL")
APP_URL = os.environ.get("DATABASE_URL") or _dotenv.get("DATABASE_URL")

if not TEST_URL:
    raise RuntimeError("Set TEST_DATABASE_URL (see backend/.env.example) before running the tests.")
if TEST_URL == APP_URL:
    raise RuntimeError("TEST_DATABASE_URL must differ from DATABASE_URL: tests delete all rows.")

# Must happen before the app is imported so that the app connects to the test database.
os.environ["DATABASE_URL"] = TEST_URL
os.environ["ALEMBIC_DATABASE_URL"] = TEST_URL

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.database import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _migrate():
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    command.upgrade(cfg, "head")


@pytest.fixture(autouse=True)
def _clean_tables():
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE students, courses, departments RESTART IDENTITY CASCADE"))
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def make_department(client):
    counter = {"n": 0}

    def _make(name=None, code=None):
        counter["n"] += 1
        n = counter["n"]
        r = client.post("/api/departments", json={"name": name or f"Department {n}", "code": code or f"D{n:02d}"})
        assert r.status_code == 201, r.text
        return r.json()

    return _make


@pytest.fixture()
def make_course(client, make_department):
    counter = {"n": 0}

    def _make(department_id=None, name=None, code=None):
        counter["n"] += 1
        n = counter["n"]
        if department_id is None:
            department_id = make_department()["id"]
        r = client.post(
            "/api/courses",
            json={
                "name": name or f"Course {n}",
                "code": code or f"C{n:02d}",
                "department_id": department_id,
                "duration_years": 4,
            },
        )
        assert r.status_code == 201, r.text
        return r.json()

    return _make


@pytest.fixture()
def student_payload(make_course):
    """A valid student payload whose department/course exist in the test database."""
    course = make_course()

    def _payload(**overrides):
        data = {
            "student_id": "STU-001",
            "full_name": "Test Student",
            "email": "test.student@example.com",
            "phone": "+91 98765 43210",
            "gender": "Female",
            "date_of_birth": "2004-05-14",
            "address": "12 Sample Street, Bengaluru",
            "department_id": course["department_id"],
            "course_id": course["id"],
            "academic_year": "2025-2026",
            "admission_date": "2025-06-20",
            "status": "active",
        }
        data.update(overrides)
        return data

    _payload.course = course
    return _payload
