export function Alert({ kind = 'error', children }) {
  if (!children) return null
  return (
    <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

const BADGE = {
  RESERVED: 'amber',
  DISPATCHED: 'green',
  CANCELLED: 'grey',
  REQUESTED: 'amber',
  IN_TRANSIT: 'blue',
  RECEIVED: 'green',
  DISCREPANCY: 'red',
}

export function StatusBadge({ status }) {
  return <span className={`badge ${BADGE[status] ?? 'grey'}`}>{status.replace('_', ' ')}</span>
}

export function LocationSelect({ locations, value, onChange, allowAll, label = 'Location', only }) {
  const options = only ? locations.filter((l) => only(l.code)) : locations
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} required={!allowAll}>
        {allowAll && <option value="">All locations</option>}
        {!allowAll && !value && <option value="">Choose…</option>}
        {options.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SkuSelect({ skus, value, onChange, label = 'SKU' }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">Choose…</option>
        {skus.map((s) => (
          <option key={s._id} value={s._id}>
            {s.name} ({s.code})
          </option>
        ))}
      </select>
    </label>
  )
}

export function Loading() {
  return <p className="muted">Loading…</p>
}
