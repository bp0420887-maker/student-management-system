from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Course, Department, Student
from app.schemas import DashboardStats, DepartmentCount, StudentOut

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

RECENT_DAYS = 7


@router.get("/stats", response_model=DashboardStats, summary="Dashboard statistics (all computed from the database)")
def stats(db: Session = Depends(get_db)):
    since = datetime.now(timezone.utc) - timedelta(days=RECENT_DAYS)
    total, active, inactive, recent = db.execute(
        select(
            func.count(Student.id),
            func.coalesce(func.sum(case((Student.status == "active", 1), else_=0)), 0),
            func.coalesce(func.sum(case((Student.status == "inactive", 1), else_=0)), 0),
            func.coalesce(func.sum(case((Student.created_at >= since, 1), else_=0)), 0),
        )
    ).one()
    total_courses = db.scalar(select(func.count(Course.id))) or 0
    total_departments = db.scalar(select(func.count(Department.id))) or 0

    recent_students = (
        db.scalars(
            select(Student)
            .options(joinedload(Student.course), joinedload(Student.department))
            .order_by(Student.created_at.desc(), Student.id.desc())
            .limit(5)
        )
        .unique()
        .all()
    )
    by_department = db.execute(
        select(Department.name, Department.code, func.count(Student.id))
        .outerjoin(Student, Student.department_id == Department.id)
        .group_by(Department.id)
        .order_by(func.count(Student.id).desc(), Department.name)
    ).all()

    return DashboardStats(
        total_students=total,
        active_students=int(active),
        inactive_students=int(inactive),
        total_courses=total_courses,
        total_departments=total_departments,
        recently_added_count=int(recent),
        recent_window_days=RECENT_DAYS,
        recent_students=[StudentOut.model_validate(s) for s in recent_students],
        students_by_department=[DepartmentCount(department=n, code=c, count=k) for n, c, k in by_department],
    )
