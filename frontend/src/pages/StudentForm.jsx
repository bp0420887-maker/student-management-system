import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../api.js'
import { todayISO } from '../format.js'
import { academicYearOptions, validateStudent } from '../validation.js'
import { useToast } from '../components/Toasts.jsx'
import { EmptyState, Field, LoadError, PageHeader, Spinner } from '../components/ui.jsx'

const EMPTY = {
  student_id: '', full_name: '', email: '', phone: '', gender: '', date_of_birth: '', address: '',
  department_id: '', course_id: '', academic_year: '', admission_date: '', status: 'active',
}

export default function StudentForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const toast = useToast()

  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [departments, setDepartments] = useState([])
  const [courses, setCourses] = useState([])
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setLoadError('')
    const jobs = [api.departments.list(), api.courses.list()]
    if (editing) jobs.push(api.students.get(id))
    Promise.all(jobs)
      .then(([d, c, s]) => {
        if (cancelled) return
        setDepartments(d)
        setCourses(c)
        if (s) {
          setValues({
            student_id: s.student_id, full_name: s.full_name, email: s.email, phone: s.phone, gender: s.gender,
            date_of_birth: s.date_of_birth, address: s.address, department_id: String(s.department.id),
            course_id: String(s.course.id), academic_year: s.academic_year, admission_date: s.admission_date,
            status: s.status,
          })
        }
        setReady(true)
      })
      .catch((e) => !cancelled && setLoadError(e.message))
    return () => { cancelled = true }
  }, [id, editing])

  const set = (name) => (e) => {
    const value = e.target.value
    setValues((v) => {
      const next = { ...v, [name]: value }
      if (name === 'department_id') next.course_id = ''
      return next
    })
    setErrors((er) => ({ ...er, [name]: undefined }))
  }

  const courseOptions = useMemo(
    () => courses.filter((c) => String(c.department_id) === values.department_id),
    [courses, values.department_id],
  )
  const years = useMemo(() => academicYearOptions(values.academic_year), [values.academic_year])
  const today = todayISO()

  const submit = async (e) => {
    e.preventDefault()
    const found = validateStudent(values)
    setErrors(found)
    if (Object.keys(found).length) {
      toast.error('Please correct the highlighted fields.')
      return
    }
    const payload = {
      ...values,
      student_id: values.student_id.trim(), full_name: values.full_name.trim(), email: values.email.trim(),
      phone: values.phone.trim(), address: values.address.trim(),
      department_id: Number(values.department_id), course_id: Number(values.course_id),
    }
    setSaving(true)
    try {
      const saved = editing ? await api.students.update(id, payload) : await api.students.create(payload)
      toast.success(editing ? `${saved.full_name} was updated.` : `${saved.full_name} was added.`)
      navigate(`/students/${saved.id}`)
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loadError) return <LoadError message={loadError} />
  if (!ready) return <Spinner label={editing ? 'Loading student…' : 'Loading form…'} />

  if (!editing && (departments.length === 0 || courses.length === 0)) {
    return (
      <>
        <PageHeader title="Add student" />
        <section className="panel">
          <EmptyState
            title={departments.length === 0 ? 'Add a department first' : 'Add a course first'}
            action={
              <Link className="btn btn-primary" to={departments.length === 0 ? '/departments' : '/courses'}>
                {departments.length === 0 ? 'Go to departments' : 'Go to courses'}
              </Link>
            }
          >
            Every student belongs to a department and a course, so one of each must exist before you can add a student.
          </EmptyState>
        </section>
      </>
    )
  }

  const cls = (name) => `form-control ${errors[name] ? 'is-invalid' : ''}`
  const sel = (name) => `form-select ${errors[name] ? 'is-invalid' : ''}`
  const common = (name) => ({ id: name, value: values[name], onChange: set(name), 'aria-invalid': Boolean(errors[name]), 'aria-describedby': errors[name] ? `${name}-error` : undefined })

  return (
    <>
      <PageHeader title={editing ? 'Edit student' : 'Add student'} subtitle={editing ? values.full_name : 'Fields marked * are required.'} />
      <form className="panel" onSubmit={submit} noValidate>
        <div className="form-section">
          <h2>Personal information</h2>
          <div className="row">
            <div className="col-md-6"><Field id="student_id" label="Student ID" required error={errors.student_id} hint="Unique admission number, e.g. 2025/CSE/014">
              <input className={cls('student_id')} {...common('student_id')} maxLength={30} autoComplete="off" /></Field></div>
            <div className="col-md-6"><Field id="full_name" label="Full name" required error={errors.full_name}>
              <input className={cls('full_name')} {...common('full_name')} maxLength={120} /></Field></div>
            <div className="col-md-6"><Field id="gender" label="Gender" required error={errors.gender}>
              <select className={sel('gender')} {...common('gender')}>
                <option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option>
              </select></Field></div>
            <div className="col-md-6"><Field id="date_of_birth" label="Date of birth" required error={errors.date_of_birth}>
              <input type="date" className={cls('date_of_birth')} {...common('date_of_birth')} max={today} /></Field></div>
          </div>
        </div>

        <div className="form-section">
          <h2>Contact information</h2>
          <div className="row">
            <div className="col-md-6"><Field id="email" label="Email address" required error={errors.email}>
              <input type="email" className={cls('email')} {...common('email')} maxLength={254} /></Field></div>
            <div className="col-md-6"><Field id="phone" label="Phone number" required error={errors.phone} hint="Digits, spaces, brackets and hyphens; may start with +">
              <input type="tel" className={cls('phone')} {...common('phone')} maxLength={20} /></Field></div>
            <div className="col-12"><Field id="address" label="Address" required error={errors.address}>
              <textarea rows={3} className={cls('address')} {...common('address')} maxLength={500} /></Field></div>
          </div>
        </div>

        <div className="form-section">
          <h2>Academic details</h2>
          <div className="row">
            <div className="col-md-6"><Field id="department_id" label="Department" required error={errors.department_id}>
              <select className={sel('department_id')} {...common('department_id')}>
                <option value="">Select department</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></Field></div>
            <div className="col-md-6"><Field id="course_id" label="Course" required error={errors.course_id}
              hint={values.department_id && courseOptions.length === 0 ? 'This department has no courses yet. Add one on the Courses page.' : undefined}>
              <select className={sel('course_id')} {...common('course_id')} disabled={!values.department_id}>
                <option value="">{values.department_id ? 'Select course' : 'Select a department first'}</option>
                {courseOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></Field></div>
            <div className="col-md-4"><Field id="academic_year" label="Academic year" required error={errors.academic_year}>
              <select className={sel('academic_year')} {...common('academic_year')}>
                <option value="">Select year</option>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select></Field></div>
            <div className="col-md-4"><Field id="admission_date" label="Admission date" required error={errors.admission_date}>
              <input type="date" className={cls('admission_date')} {...common('admission_date')} /></Field></div>
            <div className="col-md-4"><Field id="status" label="Status" required error={errors.status}>
              <select className={sel('status')} {...common('status')}>
                <option value="active">Active</option><option value="inactive">Inactive</option>
              </select></Field></div>
          </div>
        </div>

        <div className="form-actions">
          <Link to={editing ? `/students/${id}` : '/students'} className="btn btn-outline-secondary">Cancel</Link>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {editing ? 'Save changes' : 'Add student'}
          </button>
        </div>
      </form>
    </>
  )
}
