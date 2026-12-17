"""Initial schema: departments, courses, students

Revision ID: 0001
Revises:
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "departments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("code", sa.String(10), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("name", name="uq_departments_name"),
        sa.UniqueConstraint("code", name="uq_departments_code"),
    )
    op.create_table(
        "courses",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("code", sa.String(15), nullable=False),
        sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("duration_years", sa.Integer(), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("code", name="uq_courses_code"),
        sa.CheckConstraint("duration_years BETWEEN 1 AND 8", name="ck_courses_duration"),
    )
    op.create_index("ix_courses_department_id", "courses", ["department_id"])
    op.create_table(
        "students",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("student_id", sa.String(30), nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("gender", sa.String(10), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=False),
        sa.Column("address", sa.Text(), nullable=False),
        sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("course_id", sa.Integer(), sa.ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("academic_year", sa.String(9), nullable=False),
        sa.Column("admission_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(10), server_default="active", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("student_id", name="uq_students_student_id"),
        sa.UniqueConstraint("email", name="uq_students_email"),
        sa.CheckConstraint("gender IN ('Male', 'Female', 'Other')", name="ck_students_gender"),
        sa.CheckConstraint("status IN ('active', 'inactive')", name="ck_students_status"),
    )
    op.create_index("ix_students_full_name", "students", ["full_name"])
    op.create_index("ix_students_department_id", "students", ["department_id"])
    op.create_index("ix_students_course_id", "students", ["course_id"])
    op.create_index("ix_students_admission_date", "students", ["admission_date"])
    op.create_index("ix_students_status", "students", ["status"])


def downgrade() -> None:
    op.drop_table("students")
    op.drop_table("courses")
    op.drop_table("departments")
