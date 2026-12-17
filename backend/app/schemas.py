import re
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationInfo, field_validator

PHONE_RE = re.compile(r"^\+?[0-9][0-9 ()\-]{5,18}[0-9]$")
STUDENT_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9/_-]{2,29}$")
CODE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{1,14}$")
YEAR_RE = re.compile(r"^(\d{4})-(\d{4})$")


class Base(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, from_attributes=True)


# ---------- Departments ----------
class DepartmentIn(Base):
    name: str = Field(min_length=2, max_length=100)
    code: str = Field(min_length=2, max_length=10)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("code")
    @classmethod
    def _code(cls, v: str) -> str:
        if not CODE_RE.match(v):
            raise ValueError("Code may contain only letters, numbers, hyphens and underscores.")
        return v.upper()

    @field_validator("description")
    @classmethod
    def _blank_description(cls, v: str | None) -> str | None:
        return v or None


class DepartmentBrief(Base):
    id: int
    name: str
    code: str


class DepartmentOut(DepartmentBrief):
    description: str | None
    course_count: int = 0
    student_count: int = 0
    created_at: datetime


# ---------- Courses ----------
class CourseIn(Base):
    name: str = Field(min_length=2, max_length=120)
    code: str = Field(min_length=2, max_length=15)
    department_id: int = Field(gt=0)
    duration_years: int = Field(ge=1, le=8)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("code")
    @classmethod
    def _code(cls, v: str) -> str:
        if not CODE_RE.match(v):
            raise ValueError("Code may contain only letters, numbers, hyphens and underscores.")
        return v.upper()

    @field_validator("description")
    @classmethod
    def _blank_description(cls, v: str | None) -> str | None:
        return v or None


class CourseBrief(Base):
    id: int
    name: str
    code: str


class CourseOut(CourseBrief):
    description: str | None
    duration_years: int
    department_id: int
    department: DepartmentBrief
    student_count: int = 0
    created_at: datetime


# ---------- Students ----------
class StudentIn(Base):
    student_id: str = Field(min_length=3, max_length=30)
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str
    gender: Literal["Male", "Female", "Other"]
    date_of_birth: date
    address: str = Field(min_length=5, max_length=500)
    department_id: int = Field(gt=0)
    course_id: int = Field(gt=0)
    academic_year: str
    admission_date: date
    status: Literal["active", "inactive"] = "active"

    @field_validator("student_id")
    @classmethod
    def _student_id(cls, v: str) -> str:
        if not STUDENT_ID_RE.match(v):
            raise ValueError(
                "Student ID must be 3-30 characters: letters, numbers, '-', '_' or '/'."
            )
        return v.upper()

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return v.lower()

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not PHONE_RE.match(v):
            raise ValueError("Enter a valid phone number, e.g. +91 98765 43210.")
        return v

    @field_validator("academic_year")
    @classmethod
    def _year(cls, v: str) -> str:
        m = YEAR_RE.match(v)
        if not m or int(m.group(2)) != int(m.group(1)) + 1:
            raise ValueError("Academic year must look like 2025-2026 (consecutive years).")
        return v

    @field_validator("date_of_birth")
    @classmethod
    def _dob(cls, v: date) -> date:
        if v >= date.today():
            raise ValueError("Date of birth must be in the past.")
        if v.year < 1900:
            raise ValueError("Date of birth must be 1900 or later.")
        return v

    @field_validator("admission_date")
    @classmethod
    def _admission(cls, v: date, info: ValidationInfo) -> date:
        dob = info.data.get("date_of_birth")
        if dob and v <= dob:
            raise ValueError("Admission date must be after the date of birth.")
        return v


class StudentOut(Base):
    id: int
    student_id: str
    full_name: str
    email: str
    phone: str
    gender: str
    date_of_birth: date
    address: str
    academic_year: str
    admission_date: date
    status: str
    department: DepartmentBrief
    course: CourseBrief
    created_at: datetime
    updated_at: datetime


class StudentPage(BaseModel):
    items: list[StudentOut]
    total: int
    page: int
    page_size: int
    pages: int


# ---------- Dashboard ----------
class DepartmentCount(BaseModel):
    department: str
    code: str
    count: int


class DashboardStats(BaseModel):
    total_students: int
    active_students: int
    inactive_students: int
    total_courses: int
    total_departments: int
    recently_added_count: int
    recent_window_days: int
    recent_students: list[StudentOut]
    students_by_department: list[DepartmentCount]
