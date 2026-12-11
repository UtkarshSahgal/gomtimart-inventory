import Icon from './Icon'
import { STATUS } from '../labels'
import { initials } from '../utils'

export function Alert({ kind = 'error', children }) {
  if (!children) return null
  return (
    <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

export function StatusBadge({ status }) {
  const [colour, label] = STATUS[status] ?? ['grey', status]
  return <span className={`badge ${colour}`}>{label}</span>
}

export function PageHead({ title, hint, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p className="hint">
          <Icon name="help" size={16} />
          {hint}
        </p>
      </div>
      {children}
    </div>
  )
}

export function Avatar({ name, tone = 'brand' }) {
  return (
    <span className={`avatar ${tone}`} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

export function Empty({ icon = 'calendar', title, children }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <strong>{title}</strong>
      {children && <p className="muted">{children}</p>}
    </div>
  )
}

export function Loading({ rows = 3 }) {
  return (
    <div className="skeletons" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  )
}
