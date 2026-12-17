from datetime import date
from math import ceil
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.errors import AppError
from app.models import Course, Department, Student
from app.schemas import StudentIn, StudentOut, StudentPage
from app.utils import like_pattern

router = APIRouter(prefix="/students", tags=["Students"])

SORT_COLUMNS = {
    "full_name": Student.full_name,
    "admission_date": Student.admission_date,
    "student_id": Student.student_id,
    "created_at": Student.created_at,
}


def _load(db: Session, pk: int) -> Student:
    student = db.scalar(
        select(Student)
        .options(joinedload(Student.course), joinedload(Student.department))
        .where(Student.id == pk)
    )
    if not student:
        raise AppError(404, "Student not found.")
    return student


def _validate(db: Session, data: StudentIn, exclude_id: int | None = None) -> None:
    errors: list[tuple[str, str]] = []
    for field, label in (("student_id", "student ID"), ("email", "email address")):
        column = getattr(Student, field)
        stmt = select(Student.id).where(func.lower(column) == getattr(data, field).lower())
        if exclude_id:
            stmt = stmt.where(Student.id != exclude_id)
        if db.scalar(stmt):
            errors.append((field, f"A student with this {label} already exists."))
    if errors:
        raise AppError(409, "This student is already registered.", errors)

    department = db.get(Department, data.department_id)
    course = db.get(Course, data.course_id)
    if not department:
        errors.append(("department_id", "Selected department does not exist."))
    if not course:
        errors.append(("course_id", "Selected course does not exist."))
    elif department and course.department_id != department.id:
        errors.append(("course_id", "Selected course does not belong to the selected department."))
    if errors:
        raise AppError(422, "Please correct the highlighted fields.", errors)


@router.get("", response_model=StudentPage, summary="Search, filter, sort and page through students")
def list_students(
    q: str | None = Query(None, max_length=100, description="Matches name, student ID or email"),
    course_id: int | None = Query(None, gt=0),
    department_id: int | None = Query(None, gt=0),
    status_: Literal["active", "inactive"] | None = Query(None, alias="status"),
    sort_by: Literal["full_name", "admission_date", "student_id", "created_at"] = "full_name",
    order: Literal["asc", "desc"] = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    filters = []
    if q:
        like = like_pattern(q)
        filters.append(
            or_(
                Student.full_name.ilike(like, escape="\\"),
                Student.student_id.ilike(like, escape="\\"),
                Student.email.ilike(like, escape="\\"),
            )
        )
    if course_id:
        filters.append(Student.course_id == course_id)
    if department_id:
        filters.append(Student.department_id == department_id)
    if status_:
        filters.append(Student.status == status_)

    total = db.scalar(select(func.count()).select_from(Student).where(*filters)) or 0
    column = SORT_COLUMNS[sort_by]
    primary = column.asc() if order == "asc" else column.desc()
    items = (
        db.scalars(
            select(Student)
            .options(joinedload(Student.course), joinedload(Student.department))
            .where(*filters)
            .order_by(primary, Student.id)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .unique()
        .all()
    )
    return StudentPage(
        items=items, total=total, page=page, page_size=page_size, pages=max(1, ceil(total / page_size))
    )


@router.post("", response_model=StudentOut, status_code=status.HTTP_201_CREATED, summary="Add a student")
def create_student(data: StudentIn, db: Session = Depends(get_db)):
    _validate(db, data)
    student = Student(**data.model_dump())
    db.add(student)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "This student is already registered.", [("student_id", "Student ID or email already exists.")])
    return _load(db, student.id)


@router.get("/{pk}", response_model=StudentOut, summary="Get one student")
def get_student(pk: int, db: Session = Depends(get_db)):
    return _load(db, pk)


@router.put("/{pk}", response_model=StudentOut, summary="Update a student")
def update_student(pk: int, data: StudentIn, db: Session = Depends(get_db)):
    student = _load(db, pk)
    _validate(db, data, exclude_id=pk)
    for key, value in data.model_dump().items():
        setattr(student, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "This student is already registered.", [("student_id", "Student ID or email already exists.")])
    db.expire_all()
    return _load(db, pk)


@router.delete("/{pk}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a student")
def delete_student(pk: int, db: Session = Depends(get_db)):
    student = _load(db, pk)
    db.delete(student)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
