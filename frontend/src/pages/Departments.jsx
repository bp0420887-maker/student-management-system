import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../api.js'
import { validateDepartment } from '../validation.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { useToast } from '../components/Toasts.jsx'
import { EmptyState, Field, LoadError, PageHeader, Spinner } from '../components/ui.jsx'

function DepartmentModal({ department, onClose, onSaved }) {
  const toast = useToast()
  const editing = Boolean(department)
  const [values, setValues] = useState(
    editing ? { name: department.name, code: department.code, description: department.description || '' } : { name: '', code: '', description: '' },
  )
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => { setValues((v) => ({ ...v, [k]: e.target.value })); setErrors((er) => ({ ...er, [k]: undefined })) }
  const props = (k) => ({ id: `dept-${k}`, value: values[k], onChange: set(k), className: `form-control ${errors[k] ? 'is-invalid' : ''}` })

  const submit = async (e) => {
    e.preventDefault()
    const found = validateDepartment(values)
    setErrors(found)
    if (Object.keys(found).length) return
    const payload = { name: values.name.trim(), code: values.code.trim(), description: values.description.trim() || null }
    setSaving(true)
    try {
      const saved = editing ? await api.departments.update(department.id, payload) : await api.departments.create(payload)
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
      title={editing ? 'Edit department' : 'Add department'}
      onClose={saving ? () => {} : onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="dept-form" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {editing ? 'Save changes' : 'Add department'}
          </button>
        </>
      }
    >
      <form id="dept-form" onSubmit={submit} noValidate>
        <Field id="dept-name" label="Department name" required error={errors.name}><input {...props('name')} maxLength={100} /></Field>
        <Field id="dept-code" label="Department code" required error={errors.code} hint="2-10 letters or numbers, e.g. CSE"><input {...props('code')} maxLength={10} /></Field>
        <Field id="dept-description" label="Description" error={errors.description}><textarea {...props('description')} rows={3} maxLength={1000} /></Field>
      </form>
    </Modal>
  )
}

export default function Departments() {
  const toast = useToast()
  const [departments, setDepartments] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(() => {
    api.departments.list({ q: q.trim() }).then((d) => { setDepartments(d); setError('') }).catch((e) => setError(e.message))
  }, [q])

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, q])

  const remove = async () => {
    setDeleting(true)
    try {
      await api.departments.remove(toDelete.id)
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

  return (
    <>
      <PageHeader title="Departments" subtitle="Academic departments that group courses and students.">
        <button className="btn btn-primary" onClick={() => setModal({ department: null })}>Add department</button>
      </PageHeader>

      <section className="panel">
        <div className="filters" style={{ gridTemplateColumns: '1fr' }}>
          <input className="form-control" type="search" placeholder="Search by department name or code" aria-label="Search departments" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {error && <div className="p-3"><LoadError message={error} onRetry={load} /></div>}
        {!departments && !error && <Spinner label="Loading departments…" />}

        {departments && departments.length === 0 && (
          q ? (
            <EmptyState title="No departments match your search">Try a different name or code.</EmptyState>
          ) : (
            <EmptyState title="No departments yet" action={<button className="btn btn-primary" onClick={() => setModal({ department: null })}>Add the first department</button>}>
              Create departments first, then add courses and students under them.
            </EmptyState>
          )
        )}

        {departments && departments.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Code</th><th>Department</th><th>Courses</th><th>Students</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {departments.map((d) => {
                  const inUse = d.course_count > 0 || d.student_count > 0
                  return (
                    <tr key={d.id}>
                      <td className="fw-semibold mono">{d.code}</td>
                      <td>{d.name}{d.description && <small className="d-block text-secondary">{d.description}</small>}</td>
                      <td className="mono">{d.course_count}</td>
                      <td className="mono">{d.student_count}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-outline-secondary" onClick={() => setModal({ department: d })}>Edit</button>
                          <button className="btn btn-outline-danger" onClick={() => setToDelete(d)} disabled={inUse}
                            title={inUse ? 'Remove its courses and students first' : undefined}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modal && <DepartmentModal department={modal.department} onClose={() => setModal(null)} onSaved={() => { setModal(null); load() }} />}
      {toDelete && (
        <ConfirmDialog title="Delete department?" message={`This permanently deletes ${toDelete.name} (${toDelete.code}).`}
          confirmLabel="Delete department" busy={deleting} onConfirm={remove} onCancel={() => setToDelete(null)} />
      )}
    </>
  )
}
