from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.errors import register_error_handlers
from app.routers import courses, dashboard, departments, students

app = FastAPI(
    title="Student Management System API",
    version="1.0.0",
    description="REST API for managing students, courses and departments.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)
register_error_handlers(app)

for r in (dashboard.router, students.router, courses.router, departments.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health", tags=["System"], summary="Check that the API and database are reachable")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}
