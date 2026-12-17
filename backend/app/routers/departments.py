from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.errors import AppError
from app.models import Course, Department, Student
from app.schemas import DepartmentIn, DepartmentOut
from app.utils import like_pattern

router = APIRouter(prefix="/departments", tags=["Departments"])


def _counts(db: Session, dept_id: int) -> tuple[int, int]:
    courses = db.scalar(select(func.count()).select_from(Course).where(Course.department_id == dept_id))
    students = db.scalar(select(func.count()).select_from(Student).where(Student.department_id == dept_id))
    return courses or 0, students or 0


def _out(dept: Department, courses: int, students: int) -> DepartmentOut:
    out = DepartmentOut.model_validate(dept)
    out.course_count, out.student_count = courses, students
    return out


def _get_or_404(db: Session, dept_id: int) -> Department:
    dept = db.get(Department, dept_id)
    if not dept:
        raise AppError(404, "Department not found.")
    return dept


def _check_unique(db: Session, data: DepartmentIn, exclude_id: int | None = None) -> None:
    errors = []
    for field, value in (("name", data.name), ("code", data.code)):
        column = getattr(Department, field)
        stmt = select(Department.id).where(func.lower(column) == value.lower())
        if exclude_id:
            stmt = stmt.where(Department.id != exclude_id)
        if db.scalar(stmt):
            errors.append((field, f"A department with this {field} already exists."))
    if errors:
        raise AppError(409, "This department already exists.", errors)


@router.get("", response_model=list[DepartmentOut], summary="List departments")
def list_departments(q: str | None = Query(None, max_length=100), db: Session = Depends(get_db)):
    course_count = (
        select(func.count(Course.id)).where(Course.department_id == Department.id).scalar_subquery()
    )
    student_count = (
        select(func.count(Student.id)).where(Student.department_id == Department.id).scalar_subquery()
    )
    stmt = select(Department, course_count, student_count).order_by(Department.name)
    if q:
        like = like_pattern(q)
        stmt = stmt.where(Department.name.ilike(like, escape="\\") | Department.code.ilike(like, escape="\\"))
    return [_out(d, c, s) for d, c, s in db.execute(stmt).all()]


@router.post("", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED, summary="Create a department")
def create_department(data: DepartmentIn, db: Session = Depends(get_db)):
    _check_unique(db, data)
    dept = Department(**data.model_dump())
    db.add(dept)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "This department already exists.")
    return _out(dept, 0, 0)


@router.get("/{dept_id}", response_model=DepartmentOut, summary="Get one department")
def get_department(dept_id: int, db: Session = Depends(get_db)):
    dept = _get_or_404(db, dept_id)
    return _out(dept, *_counts(db, dept_id))


@router.put("/{dept_id}", response_model=DepartmentOut, summary="Update a department")
def update_department(dept_id: int, data: DepartmentIn, db: Session = Depends(get_db)):
    dept = _get_or_404(db, dept_id)
    _check_unique(db, data, exclude_id=dept_id)
    for key, value in data.model_dump().items():
        setattr(dept, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "This department already exists.")
    return _out(dept, *_counts(db, dept_id))


@router.delete("/{dept_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a department")
def delete_department(dept_id: int, db: Session = Depends(get_db)):
    dept = _get_or_404(db, dept_id)
    courses, students = _counts(db, dept_id)
    if courses or students:
        raise AppError(
            409,
            f"Cannot delete {dept.name}: it still has {courses} course(s) and {students} student(s). "
            "Remove or reassign them first.",
        )
    db.delete(dept)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
