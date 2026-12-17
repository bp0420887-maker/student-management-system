from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.errors import AppError
from app.models import Course, Department, Student
from app.schemas import CourseIn, CourseOut
from app.utils import like_pattern

router = APIRouter(prefix="/courses", tags=["Courses"])


def _out(course: Course, students: int) -> CourseOut:
    out = CourseOut.model_validate(course)
    out.student_count = students
    return out


def _student_count(db: Session, course_id: int) -> int:
    return db.scalar(select(func.count()).select_from(Student).where(Student.course_id == course_id)) or 0


def _get_or_404(db: Session, course_id: int) -> Course:
    course = db.scalar(select(Course).options(joinedload(Course.department)).where(Course.id == course_id))
    if not course:
        raise AppError(404, "Course not found.")
    return course


def _validate(db: Session, data: CourseIn, exclude_id: int | None = None) -> None:
    errors = []
    if not db.get(Department, data.department_id):
        errors.append(("department_id", "Selected department does not exist."))
    stmt = select(Course.id).where(func.lower(Course.code) == data.code.lower())
    if exclude_id:
        stmt = stmt.where(Course.id != exclude_id)
    if db.scalar(stmt):
        errors.append(("code", "A course with this code already exists."))
    if errors:
        status_code = 409 if any(f == "code" for f, _ in errors) else 422
        raise AppError(status_code, "Course could not be saved.", errors)


@router.get("", response_model=list[CourseOut], summary="List courses")
def list_courses(
    q: str | None = Query(None, max_length=100),
    department_id: int | None = Query(None, gt=0),
    db: Session = Depends(get_db),
):
    student_count = select(func.count(Student.id)).where(Student.course_id == Course.id).scalar_subquery()
    stmt = (
        select(Course, student_count)
        .options(joinedload(Course.department))
        .order_by(Course.name)
    )
    if department_id:
        stmt = stmt.where(Course.department_id == department_id)
    if q:
        like = like_pattern(q)
        stmt = stmt.where(Course.name.ilike(like, escape="\\") | Course.code.ilike(like, escape="\\"))
    return [_out(c, n) for c, n in db.execute(stmt).unique().all()]


@router.post("", response_model=CourseOut, status_code=status.HTTP_201_CREATED, summary="Create a course")
def create_course(data: CourseIn, db: Session = Depends(get_db)):
    _validate(db, data)
    course = Course(**data.model_dump())
    db.add(course)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "A course with this code already exists.", [("code", "This code is already in use.")])
    return _out(_get_or_404(db, course.id), 0)


@router.get("/{course_id}", response_model=CourseOut, summary="Get one course")
def get_course(course_id: int, db: Session = Depends(get_db)):
    return _out(_get_or_404(db, course_id), _student_count(db, course_id))


@router.put("/{course_id}", response_model=CourseOut, summary="Update a course")
def update_course(course_id: int, data: CourseIn, db: Session = Depends(get_db)):
    course = _get_or_404(db, course_id)
    _validate(db, data, exclude_id=course_id)
    students = _student_count(db, course_id)
    if students and data.department_id != course.department_id:
        raise AppError(
            409,
            "This course cannot move to another department while students are enrolled in it.",
            [("department_id", f"{students} student(s) are enrolled in this course.")],
        )
    for key, value in data.model_dump().items():
        setattr(course, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "A course with this code already exists.", [("code", "This code is already in use.")])
    db.expire(course)
    return _out(_get_or_404(db, course_id), students)


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a course")
def delete_course(course_id: int, db: Session = Depends(get_db)):
    course = _get_or_404(db, course_id)
    students = _student_count(db, course_id)
    if students:
        raise AppError(
            409,
            f"Cannot delete {course.name}: {students} student(s) are enrolled in it. "
            "Reassign or remove those students first.",
        )
    db.delete(course)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
