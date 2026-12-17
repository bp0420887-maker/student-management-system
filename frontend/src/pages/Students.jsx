import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api.js'
import { formatDate } from '../format.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useToast } from '../components/Toasts.jsx'
import { Avatar, EmptyState, LoadError, PageHeader, Pagination, Spinner, StatusBadge } from '../components/ui.jsx'

const PAGE_SIZE = 10
const SORTS = {
  name_asc: { label: 'Name (A–Z)', sort_by: 'full_name', order: 'asc' },
  name_desc: { label: 'Name (Z–A)', sort_by: 'full_name', order: 'desc' },
  admission_desc: { label: 'Admission date (newest)', sort_by: 'admission_date', order: 'desc' },
  admission_asc: { label: 'Admission date (oldest)', sort_by: 'admission_date', order: 'asc' },
}

export default function Students() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()

  const q = params.get('q') || ''
  const department = params.get('department') || ''
  const course = params.get('course') || ''
  const status = params.get('status') || ''
  const sort = SORTS[params.get('sort')] ? params.get('sort') : 'name_asc'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [searchText, setSearchText] = useState(q)
  const [data, setData] = useState(null)
  const [departments, setDepartments] = useState([])
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const update = useCallback(
    (changes) => {
      const next = new URLSearchParams(params)
      Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
      if (!('page' in changes)) next.delete('page')
      setParams(next)
    },
    [params, setParams],
  )

  // keep the search box in step with the URL (e.g. when the top-bar search is used)
  useEffect(() => setSearchText(q), [q])
  // debounce typing in the search box
  useEffect(() => {
    if (searchText.trim() === q) return undefined
    const t = setTimeout(() => update({ q: searchText.trim() }), 350)
    return () => clearTimeout(t)
  }, [searchText, q, update])

  useEffect(() => {
    Promise.all([api.departments.list(), api.courses.list()])
      .then(([d, c]) => {
        setDepartments(d)
        setCourses(c)
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api.students
      .list({
        q,
        department_id: department,
        course_id: course,
        status,
        sort_by: SORTS[sort].sort_by,
        order: SORTS[sort].order,
        page,
        page_size: PAGE_SIZE,
      })
      .then((res) => {
        if (cancelled) return
        if (res.items.length === 0 && res.total > 0 && page > 1) {
          update({ page: String(res.pages) })
          return
        }
        setData(res)
        setError('')
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, department, course, status, sort, page, reloadKey])

  const visibleCourses = department ? courses.filter((c) => String(c.department_id) === department) : courses
  const filtered = Boolean(q || department || course || status)

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await api.students.remove(toDelete.id)
      toast.success(`${toDelete.full_name} was deleted.`)
      setToDelete(null)
      setReloadKey((k) => k + 1)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Students" subtitle="Search, filter and manage every student record.">
        <Link to="/students/new" className="btn btn-primary">Add student</Link>
      </PageHeader>

      <section className="panel">
        <div className="filters">
          <input
            className="form-control"
            type="search"
            placeholder="Search by name, student ID or email"
            aria-label="Search students"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <select className="form-select" aria-label="Filter by department" value={department}
            onChange={(e) => update({ department: e.target.value, course: '' })}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select className="form-select" aria-label="Filter by course" value={course}
            onChange={(e) => update({ course: e.target.value })}>
            <option value="">All courses</option>
            {visibleCourses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="form-select" aria-label="Filter by status" value={status}
            onChange={(e) => update({ status: e.target.value })}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select className="form-select" aria-label="Sort students" value={sort}
            onChange={(e) => update({ sort: e.target.value === 'name_asc' ? '' : e.target.value })}>
            {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
          </select>
        </div>

        {error && <div className="p-3"><LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} /></div>}
        {!data && !error && <Spinner label="Loading students…" />}

        {data && data.items.length === 0 && (
          filtered ? (
            <EmptyState
              title="No students match your search"
              action={<button className="btn btn-outline-primary" onClick={() => { setSearchText(''); setParams({}) }}>Clear filters</button>}
            >
              Try a different name, ID or email, or remove some filters.
            </EmptyState>
          ) : (
            <EmptyState
              title="No students yet"
              action={<Link to="/students/new" className="btn btn-primary">Add the first student</Link>}
            >
              Student records you add will appear here. You need at least one department and course first.
            </EmptyState>
          )
        )}

        {data && data.items.length > 0 && (
          <>
            <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th><th>Student ID</th><th>Phone</th><th>Course</th>
                    <th>Admission date</th><th>Status</th><th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="person">
                          <Avatar name={s.full_name} />
                          <div>
                            <Link to={`/students/${s.id}`}>{s.full_name}</Link>
                            <small>{s.email}</small>
                          </div>
                        </div>
                      </td>
                      <td className="mono">{s.student_id}</td>
                      <td className="mono text-nowrap">{s.phone}</td>
                      <td>{s.course.name}<small className="d-block text-secondary">{s.department.name}</small></td>
                      <td className="mono text-nowrap">{formatDate(s.admission_date)}</td>
                      <td><StatusBadge status={s.status} /></td>
                      <td>
                        <div className="row-actions">
                          <Link className="btn btn-outline-secondary" to={`/students/${s.id}`}>View</Link>
                          <button className="btn btn-outline-secondary" onClick={() => navigate(`/students/${s.id}/edit`)}>Edit</button>
                          <button className="btn btn-outline-danger" onClick={() => setToDelete(s)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {loading && <div className="table-overlay"><span className="spinner-border text-secondary" role="status" aria-label="Loading" /></div>}
            </div>
            <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size}
              onChange={(p) => update({ page: String(p) })} />
          </>
        )}
      </section>

      {toDelete && (
        <ConfirmDialog
          title="Delete student?"
          message={`This permanently deletes ${toDelete.full_name} (${toDelete.student_id}). This cannot be undone.`}
          confirmLabel="Delete student"
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  )
}
