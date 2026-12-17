import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/students', label: 'Students' },
  { to: '/courses', label: 'Courses' },
  { to: '/departments', label: 'Departments' },
]

export default function Layout() {
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => setOpen(false), [location.pathname])

  const submit = (e) => {
    e.preventDefault()
    const q = term.trim()
    navigate(q ? `/students?q=${encodeURIComponent(q)}` : '/students')
    setTerm('')
  }

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          <div>
            <div className="brand-name">Student Records</div>
            <div className="brand-sub">Administration</div>
          </div>
        </div>
        <nav className="nav flex-column">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <NavLink to="/students/new" className="btn btn-accent side-cta">
          Add student
        </NavLink>
      </aside>
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="btn btn-outline-secondary d-lg-none" onClick={() => setOpen(true)} aria-label="Open navigation menu">
            Menu
          </button>
          <form className="topbar-search" onSubmit={submit} role="search">
            <input
              className="form-control"
              type="search"
              placeholder="Search students by name, ID or email"
              aria-label="Search students"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </form>
          <div className="topbar-date d-none d-md-block">{today}</div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
