import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../api.js'
import { validateCourse } from '../validation.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { useToast } from '../components/Toasts.jsx'
import { EmptyState, Field, LoadError, PageHeader, Spinner } from '../components/ui.jsx'

const BLANK = { name: '', code: '', department_id: '', duration_years: '4', description: '' }

function CourseModal({ course, departments, onClose, onSaved }) {
  const toast = useToast()
  const editing = Boolean(course)
  const [values, setValues] = useState(
    editing
      ? { name: course.name, code: course.code, department_id: String(course.department_id), duration_years: String(course.duration_years), description: course.description || '' }
      : BLANK,
  )
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => { setValues((v) => ({ ...v, [k]: e.target.value })); setErrors((er) => ({ ...er, [k]: undefined })) }
  const props = (k) => ({ id: `course-${k}`, value: values[k], onChange: set(k), className: `form-control ${errors[k] ? 'is-invalid' : ''}` })

  const submit = async (e) => {
    e.preventDefault()
    const found = validateCourse(values)
    setErrors(found)
    if (Object.keys(found).length) return
    const payload = {
      name: values.name.trim(), code: values.code.trim(), department_id: Number(values.department_id),
      duration_years: Number(values.duration_years), description: values.description.trim() || null,
    }
    setSaving(true)
    try {
      const saved = editing ? await api.courses.update(course.id, payload) : await api.courses.create(payload)
      toast.success(editing ? `${saved.name} was updated.` : `${saved.name} was added.`)
      onSaved()
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={editing ? 'Edit course' : 'Add course'}
      onClose={saving ? () => {} : onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="course-form" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {editing ? 'Save changes' : 'Add course'}
          </button>
        </>
      }
    >
      <form id="course-form" onSubmit={submit} noValidate>
        <Field id="course-name" label="Course name" required error={errors.name}><input {...props('name')} maxLength={120} /></Field>
        <div className="row">
          <div className="col-sm-6"><Field id="course-code" label="Course code" required error={errors.code} hint="Letters, numbers, - and _"><input {...props('code')} maxLength={15} /></Field></div>
          <div className="col-sm-6"><Field id="course-duration_years" label="Duration (years)" required error={errors.duration_years}>
            <input {...props('duration_years')} type="number" min="1" max="8" /></Field></div>
        </div>
        <Field id="course-department_id" label="Department" required error={errors.department_id}>
          <select {...props('department_id')} className={`form-select ${errors.department_id ? 'is-invalid' : ''}`}>
            <option value="">Select department</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field id="course-description" label="Description" error={errors.description}>
          <textarea {...props('description')} rows={3} maxLength={1000} />
        </Field>
      </form>
    </Modal>
  )
}

export default function Courses() {
  const toast = useToast()
  const [courses, setCourses] = useState(null)
  const [departments, setDepartments] = useState([])
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [modal, setModal] = useState(null) // { course } | null
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(() => {
    Promise.all([api.courses.list({ q: q.trim(), department_id: deptFilter }), api.departments.list()])
      .then(([c, d]) => { setCourses(c); setDepartments(d); setError('') })
      .catch((e) => setError(e.message))
  }, [q, deptFilter])

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, q])

  const remove = async () => {
    setDeleting(true)
    try {
      await api.courses.remove(toDelete.id)
      toast.success(`${toDelete.name} was deleted.`)
      setToDelete(null)
      load()
    } catch (e) {
      toast.error(e.message)
      setToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const filtered = Boolean(q || deptFilter)
  return (
    <>
      <PageHeader title="Courses" subtitle="Programmes that students can be enrolled in.">
        <button className="btn btn-primary" onClick={() => setModal({ course: null })} disabled={departments.length === 0}>Add course</button>
      </PageHeader>

      <section className="panel">
        <div className="filters" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <input className="form-control" type="search" placeholder="Search by course name or code" aria-label="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="form-select" aria-label="Filter by department" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>

        {error && <div className="p-3"><LoadError message={error} onRetry={load} /></div>}
        {!courses && !error && <Spinner label="Loading courses…" />}

        {courses && courses.length === 0 && (
          filtered ? (
            <EmptyState title="No courses match your search">Try a different name or code, or choose another department.</EmptyState>
          ) : departments.length === 0 ? (
            <EmptyState title="Add a department first" action={<Link to="/departments" className="btn btn-primary">Go to departments</Link>}>
              A course must belong to a department.
            </EmptyState>
          ) : (
            <EmptyState title="No courses yet" action={<button className="btn btn-primary" onClick={() => setModal({ course: null })}>Add the first course</button>}>
              Courses you add here become available when you enrol students.
            </EmptyState>
          )
        )}

        {courses && courses.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Code</th><th>Course</th><th>Department</th><th>Duration</th><th>Students</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.id}>
                    <td className="fw-semibold mono">{c.code}</td>
                    <td>{c.name}{c.description && <small className="d-block text-secondary">{c.description}</small>}</td>
                    <td>{c.department.name}</td>
                    <td className="text-nowrap">{c.duration_years} {c.duration_years === 1 ? 'year' : 'years'}</td>
                    <td className="mono">{c.student_count}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-outline-secondary" onClick={() => setModal({ course: c })}>Edit</button>
                        <button className="btn btn-outline-danger" onClick={() => setToDelete(c)} disabled={c.student_count > 0}
                          title={c.student_count > 0 ? 'Students are enrolled in this course' : undefined}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modal && <CourseModal course={modal.course} departments={departments} onClose={() => setModal(null)} onSaved={() => { setModal(null); load() }} />}
      {toDelete && (
        <ConfirmDialog title="Delete course?" message={`This permanently deletes ${toDelete.name} (${toDelete.code}).`}
          confirmLabel="Delete course" busy={deleting} onConfirm={remove} onCancel={() => setToDelete(null)} />
      )}
    </>
  )
}
