import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { ageFrom, formatDate, formatDateTime } from '../format.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useToast } from '../components/Toasts.jsx'
import { Avatar, EmptyState, LoadError, Spinner, StatusBadge } from '../components/ui.jsx'

const Row = ({ label, children }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
)

export default function StudentProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [student, setStudent] = useState(null)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let cancelled = false
    setStudent(null)
    setError(null)
    api.students.get(id).then((s) => !cancelled && setStudent(s)).catch((e) => !cancelled && setError(e))
    return () => { cancelled = true }
  }, [id])

  const remove = async () => {
    setDeleting(true)
    try {
      await api.students.remove(id)
      toast.success(`${student.full_name} was deleted.`)
      navigate('/students')
    } catch (e) {
      toast.error(e.message)
      setDeleting(false)
    }
  }

  if (error?.status === 404)
    return (
      <section className="panel">
        <EmptyState title="Student not found" action={<Link to="/students" className="btn btn-primary">Back to students</Link>}>
          This record may have been deleted.
        </EmptyState>
      </section>
    )
  if (error) return <LoadError message={error.message} />
  if (!student) return <Spinner label="Loading profile…" />

  const age = ageFrom(student.date_of_birth)
  return (
    <>
      <p className="mb-2"><Link to="/students">← All students</Link></p>
      <section className="panel">
        <div className="profile-hero">
          <Avatar name={student.full_name} size={64} />
          <div className="flex-grow-1">
            <h1>{student.full_name}</h1>
            <div className="text-secondary mono">{student.student_id}</div>
          </div>
          <StatusBadge status={student.status} />
          <div className="d-flex gap-2">
            <Link to={`/students/${student.id}/edit`} className="btn btn-primary">Edit profile</Link>
            <button className="btn btn-outline-danger" onClick={() => setConfirming(true)}>Delete</button>
          </div>
        </div>
      </section>

      <div className="profile-grid">
        <section className="panel">
          <div className="panel-head"><h2>Personal information</h2></div>
          <dl className="dl panel-body">
            <Row label="Full name">{student.full_name}</Row>
            <Row label="Student ID">{student.student_id}</Row>
            <Row label="Gender">{student.gender}</Row>
            <Row label="Date of birth">{formatDate(student.date_of_birth)}{age !== null && ` (${age} years)`}</Row>
            <Row label="Address"><span style={{ whiteSpace: 'pre-line' }}>{student.address}</span></Row>
          </dl>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Contact information</h2></div>
          <dl className="dl panel-body">
            <Row label="Email"><a href={`mailto:${student.email}`}>{student.email}</a></Row>
            <Row label="Phone"><a href={`tel:${student.phone.replace(/[^+\d]/g, '')}`}>{student.phone}</a></Row>
          </dl>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Course and department</h2></div>
          <dl className="dl panel-body">
            <Row label="Course">{student.course.name} <span className="text-secondary">({student.course.code})</span></Row>
            <Row label="Department">{student.department.name} <span className="text-secondary">({student.department.code})</span></Row>
            <Row label="Academic year">{student.academic_year}</Row>
            <Row label="Current status"><StatusBadge status={student.status} /></Row>
          </dl>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Admission information</h2></div>
          <dl className="dl panel-body">
            <Row label="Admission date">{formatDate(student.admission_date)}</Row>
            <Row label="Record created">{formatDateTime(student.created_at)}</Row>
            <Row label="Last updated">{formatDateTime(student.updated_at)}</Row>
          </dl>
        </section>
      </div>

      {confirming && (
        <ConfirmDialog
          title="Delete student?"
          message={`This permanently deletes ${student.full_name} (${student.student_id}). This cannot be undone.`}
          confirmLabel="Delete student"
          busy={deleting}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  )
}
