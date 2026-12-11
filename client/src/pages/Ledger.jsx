import { useState } from 'react'
import { useCatalog } from '../hooks/useCatalog'
import { useApi } from '../hooks/useApi'
import { Alert, LocationSelect, Loading } from '../components/ui'
import { formatDate } from '../utils'

const TYPES = ['PURCHASE_IN', 'RESERVE', 'RELEASE', 'SALE_OUT', 'TRANSFER_OUT', 'TRANSFER_IN', 'DAMAGE_WRITE_OFF', 'CYCLE_COUNT_ADJUSTMENT']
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
      <div className="page-head">
        <h1>Stock ledger</h1>
        <p className="muted">Every stock change, newest first. Rows are never edited or deleted.</p>
      </div>
      <div className="filters">
        <LocationSelect locations={locations} value={filters.location} onChange={set('location')} allowAll />
        <label className="field">
          <span>SKU</span>
          <select value={filters.sku} onChange={(e) => set('sku')(e.target.value)}>
            <option value="">All SKUs</option>
            {skus.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Movement</span>
          <select value={filters.type} onChange={(e) => set('type')(e.target.value)}>
            <option value="">All movements</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replaceAll('_', ' ')}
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
                  <th>Movement</th>
                  <th>SKU</th>
                  <th>Location</th>
                  <th className="num">Qty</th>
                  <th className="num">Available after</th>
                  <th className="num">Reserved after</th>
                  <th>By</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((m) => (
                  <tr key={m._id}>
                    <td className="nowrap">{formatDate(m.createdAt)}</td>
                    <td>
                      <code>{m.type}</code>
                    </td>
                    <td>{m.sku?.name ?? '—'}</td>
                    <td>{m.location}</td>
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
