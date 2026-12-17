import { Link } from 'react-router-dom'
import { initials } from '../format.js'

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="d-flex align-items-center justify-content-center gap-2 text-secondary py-5" role="status">
      <span className="spinner-border spinner-border-sm" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function LoadError({ message, onRetry }) {
  return (
    <div className="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button className="btn btn-sm btn-outline-danger" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="empty-state">
      <div className="empty-mark" aria-hidden="true" />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function StatusBadge({ status }) {
  return <span className={`status-pill status-${status}`}>{status === 'active' ? 'Active' : 'Inactive'}</span>
}

export function Avatar({ name, size = 36 }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="d-flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function Field({ label, error, hint, required, id, children }) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label">
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      {children}
      {error ? (
        <div className="field-error" id={`${id}-error`} role="alert">
          {error}
        </div>
      ) : (
        hint && <div className="form-text">{hint}</div>
      )}
    </div>
  )
}

export function Pagination({ page, pages, total, pageSize, onChange }) {
  if (total === 0) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const numbers = []
  for (let p = Math.max(1, page - 2); p <= Math.min(pages, page + 2); p++) numbers.push(p)
  return (
    <div className="pager">
      <span className="text-secondary small">
        Showing {from}–{to} of {total}
      </span>
      <nav aria-label="Pagination">
        <ul className="pagination pagination-sm mb-0">
          <li className={`page-item ${page <= 1 ? 'disabled' : ''}`}>
            <button className="page-link" onClick={() => onChange(page - 1)} disabled={page <= 1}>
              Previous
            </button>
          </li>
          {numbers.map((p) => (
            <li key={p} className={`page-item ${p === page ? 'active' : ''}`}>
              <button className="page-link" onClick={() => onChange(p)} aria-current={p === page ? 'page' : undefined}>
                {p}
              </button>
            </li>
          ))}
          <li className={`page-item ${page >= pages ? 'disabled' : ''}`}>
            <button className="page-link" onClick={() => onChange(page + 1)} disabled={page >= pages}>
              Next
            </button>
          </li>
        </ul>
      </nav>
    </div>
  )
}

export const LinkButton = ({ to, children, className = 'btn btn-primary' }) => (
  <Link to={to} className={className}>
    {children}
  </Link>
)
