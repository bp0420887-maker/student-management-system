import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { formatDate } from '../format.js'
import { Avatar, LoadError, PageHeader, Spinner, StatusBadge } from '../components/ui.jsx'

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setError('')
    api.stats().then(setStats).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])

  if (error) return <LoadError message={error} onRetry={load} />
  if (!stats) return <Spinner label="Loading dashboard…" />

  const maxDept = Math.max(1, ...stats.students_by_department.map((d) => d.count))
  const metrics = [
    { label: 'Total students', value: stats.total_students },
    { label: 'Active students', value: stats.active_students },
    { label: 'Inactive students', value: stats.inactive_students },
    { label: 'Total courses', value: stats.total_courses },
    { label: 'Recently added', value: stats.recently_added_count, note: `Last ${stats.recent_window_days} days` },
  ]
  const setup = [
    { done: stats.total_departments > 0, title: 'Add a department', text: 'Departments group your courses and students.', to: '/departments', cta: 'Add department' },
    { done: stats.total_courses > 0, title: 'Add a course', text: 'Every student is enrolled in one course.', to: '/courses', cta: 'Add course' },
    { done: stats.total_students > 0, title: 'Add your first student', text: 'Records you add here are saved to the database.', to: '/students/new', cta: 'Add student' },
  ]

  return (
    <>
      <PageHeader title="Dashboard" subtitle="A live summary of your student records.">
        <Link to="/students/new" className="btn btn-primary">Add student</Link>
      </PageHeader>

      <section className="metrics" aria-label="Summary statistics">
        {metrics.map((m) => (
          <div className="metric" key={m.label}>
            <div className="metric-value">{m.value}</div>
            <div className="metric-label">{m.label}</div>
            {m.note && <div className="metric-note">{m.note}</div>}
          </div>
        ))}
      </section>

      {stats.total_students === 0 && (
        <section className="panel mb-4">
          <div className="panel-head"><h2>Get started</h2></div>
          <div className="panel-body">
            <ol className="setup-list">
              {setup.map((s, i) => (
                <li key={s.title} className={s.done ? 'done' : ''}>
                  <span className="setup-no">{s.done ? '✓' : i + 1}</span>
                  <div className="flex-grow-1">
                    <div className="fw-semibold setup-title">{s.title}</div>
                    <div className="text-secondary small">{s.text}</div>
                  </div>
                  {!s.done && <Link to={s.to} className="btn btn-sm btn-outline-primary">{s.cta}</Link>}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      <div className="row g-3">
        <div className="col-12 col-xl-8">
          <section className="panel h-100">
            <div className="panel-head">
              <h2>Recently added students</h2>
              <Link to="/students" className="small">View all students</Link>
            </div>
            {stats.recent_students.length === 0 ? (
              <div className="panel-body text-secondary">No students have been added yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Student</th><th>Course</th><th>Admission date</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {stats.recent_students.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <div className="person">
                            <Avatar name={s.full_name} />
                            <div>
                              <Link to={`/students/${s.id}`}>{s.full_name}</Link>
                              <small>{s.student_id}</small>
                            </div>
                          </div>
                        </td>
                        <td>{s.course.name}</td>
                        <td className="mono">{formatDate(s.admission_date)}</td>
                        <td><StatusBadge status={s.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <div className="col-12 col-xl-4">
          <section className="panel h-100">
            <div className="panel-head"><h2>Students by department</h2></div>
            <div className="panel-body">
              {stats.students_by_department.length === 0 ? (
                <span className="text-secondary">Departments will appear here once you add them.</span>
              ) : (
                stats.students_by_department.map((d) => (
                  <div className="dept-row" key={d.code}>
                    <div className="d-flex justify-content-between">
                      <span>{d.department}</span>
                      <span className="fw-semibold mono">{d.count}</span>
                    </div>
                    <div className="dept-bar"><span style={{ width: `${(d.count / maxDept) * 100}%` }} /></div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
