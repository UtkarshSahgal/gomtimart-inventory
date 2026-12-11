import { useState } from 'react'
import { useCatalog } from '../hooks/useCatalog'
import { useApi } from '../hooks/useApi'
import { Alert, LocationSelect, Loading, PageHead } from '../components/ui'
import { MOVEMENT } from '../labels'
import { formatDate } from '../utils'

const LIMIT = 25

export default function Ledger() {
  const { locations, skus } = useCatalog()
  const [filters, setFilters] = useState({ location: '', sku: '', type: '' })
  const [page, setPage] = useState(1)
  const set = (k) => (v) => {
    setFilters((f) => ({ ...f, [k]: v }))
    setPage(1)
  }

  const params = new URLSearchParams({ page, limit: LIMIT })
  Object.entries(filters).forEach(([k, v]) => v && params.set(k, v))
  const { data, loading, error } = useApi(`/ledger?${params}`)
  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1

  return (
    <section>
      <PageHead
        title="Stock history"
        hint="Every stock change, newest first. Lines can never be edited or deleted, so this is the audit trail."
      />
      <div className="filters">
        <LocationSelect locations={locations} value={filters.location} onChange={set('location')} allowAll />
        <label className="field">
          <span>Product</span>
          <select value={filters.sku} onChange={(e) => set('sku')(e.target.value)}>
            <option value="">All products</option>
            {skus.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>What happened</span>
          <select value={filters.type} onChange={(e) => set('type')(e.target.value)}>
            <option value="">All changes</option>
            {Object.entries(MOVEMENT).map(([t, label]) => (
              <option key={t} value={t}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Alert>{error}</Alert>
      {loading && !data ? (
        <Loading />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>What happened</th>
                  <th>Product</th>
                  <th>Location</th>
                  <th className="num">Change</th>
                  <th className="num">Available after</th>
                  <th className="num">Held after</th>
                  <th>By</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((m) => (
                  <tr key={m._id}>
                    <td className="nowrap">{formatDate(m.createdAt)}</td>
                    <td>{MOVEMENT[m.type] ?? m.type}</td>
                    <td>{m.sku?.name ?? '—'}</td>
                    <td>{locations.find((l) => l.code === m.location)?.name ?? m.location}</td>
                    <td className={`num ${m.qty < 0 ? 'text-red' : 'text-green'}`}>{m.qty > 0 ? `+${m.qty}` : m.qty}</td>
                    <td className="num">{m.balanceAfter?.available ?? '—'}</td>
                    <td className="num">{m.balanceAfter?.reserved ?? '—'}</td>
                    <td>{m.actor?.name ?? '—'}</td>
                    <td className="muted">{m.note}</td>
                  </tr>
                ))}
                {data?.items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="muted center">
                      No movements match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button className="btn ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              ← Newer
            </button>
            <span className="muted">
              Page {page} of {pages} · {data?.total ?? 0} rows
            </span>
            <button className="btn ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Older →
            </button>
          </div>
        </>
      )}
    </section>
  )
}
