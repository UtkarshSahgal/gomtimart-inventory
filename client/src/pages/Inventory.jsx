import { useMemo, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { canChangeStockAt } from '../auth/permissions'
import { useApi } from '../hooks/useApi'
import { useCatalog } from '../hooks/useCatalog'
import { useIdempotencyKey } from '../hooks/useIdempotencyKey'
import Modal from '../components/Modal'
import { Alert, LocationSelect, Loading } from '../components/ui'

export default function Inventory() {
  const { user } = useAuth()
  const { locations, skus } = useCatalog()
  const [location, setLocation] = useState(user.role === 'STORE_MANAGER' ? user.locationCode : '')
  const [category, setCategory] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [action, setAction] = useState(null) // { kind: 'inward' | 'adjust', row }
  const [notice, setNotice] = useState('')

  const query = new URLSearchParams({ ...(location && { location }), ...(category && { category }), ...(lowOnly && { lowOnly: 'true' }) })
  const { data, loading, error, reload } = useApi(`/inventory?${query}`)
  const categories = useMemo(() => [...new Set(skus.map((s) => s.category))].sort(), [skus])
  const locationName = (code) => locations.find((l) => l.code === code)?.name ?? code

  function done(message) {
    setAction(null)
    setNotice(message)
    reload()
  }

  return (
    <section>
      <div className="page-head">
        <h1>Inventory</h1>
        <p className="muted">Available stock can be sold; reserved stock is held for orders that have not left yet.</p>
      </div>

      <div className="filters">
        <LocationSelect locations={locations} value={location} onChange={setLocation} allowAll />
        <label className="field">
          <span>Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          Only at or below reorder level
        </label>
      </div>

      <Alert kind="success">{notice}</Alert>
      <Alert>{error}</Alert>
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Location</th>
                <th className="num">Available</th>
                <th className="num">Reserved</th>
                <th className="num">Reorder at</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data?.items.map((row) => (
                <tr key={row._id}>
                  <td>
                    <strong>{row.sku.name}</strong>
                    <small className="muted block">
                      {row.sku.code} · {row.sku.category}
                    </small>
                  </td>
                  <td>{locationName(row.location)}</td>
                  <td className="num">{row.availableQty}</td>
                  <td className="num">{row.reservedQty}</td>
                  <td className="num">{row.reorderLevel}</td>
                  <td>{row.isLow ? <span className="badge red">Low</span> : <span className="badge green">OK</span>}</td>
                  <td className="actions">
                    {canChangeStockAt(user, row.location) && (
                      <>
                        <button className="btn small" onClick={() => setAction({ kind: 'inward', row })}>
                          Receive
                        </button>
                        <button className="btn small ghost" onClick={() => setAction({ kind: 'adjust', row })}>
                          Adjust
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {data?.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted center">
                    Nothing matches these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {action && (
        <StockChangeModal
          kind={action.kind}
          row={action.row}
          locationName={locationName(action.row.location)}
          onClose={() => setAction(null)}
          onDone={done}
        />
      )}
    </section>
  )
}

function StockChangeModal({ kind, row, locationName, onClose, onDone }) {
  const [key, renewKey] = useIdempotencyKey()
  const [qty, setQty] = useState('')
  const [type, setType] = useState('DAMAGE_WRITE_OFF')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inward = kind === 'inward'

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const n = Number(qty)
    const body = inward
      ? { skuId: row.sku._id, locationCode: row.location, qty: n, note: note || undefined }
      : { skuId: row.sku._id, locationCode: row.location, type, qty: type === 'DAMAGE_WRITE_OFF' ? -Math.abs(n) : n, note }
    try {
      const res = await api(inward ? '/inventory/inward' : '/inventory/adjust', { method: 'POST', body, idempotencyKey: key })
      renewKey()
      onDone(`${row.sku.name} at ${locationName}: available is now ${res.balance.availableQty}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={inward ? 'Receive supplier stock' : 'Adjust stock'} onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <p className="muted">
          {row.sku.name} at {locationName} · available {row.availableQty}
        </p>
        <Alert>{error}</Alert>
        {!inward && (
          <label className="field">
            <span>Reason</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="DAMAGE_WRITE_OFF">Damage write-off (removes stock)</option>
              <option value="CYCLE_COUNT_ADJUSTMENT">Cycle count correction (+ or −)</option>
            </select>
          </label>
        )}
        <label className="field">
          <span>{inward || type === 'DAMAGE_WRITE_OFF' ? 'Quantity' : 'Change (use − to remove)'}</span>
          <input
            type="number"
            step="1"
            min={inward || type === 'DAMAGE_WRITE_OFF' ? 1 : undefined}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label className="field">
          <span>{inward ? 'Note (invoice no., optional)' : 'Note (required)'}</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} required={!inward} minLength={inward ? 0 : 3} maxLength={300} />
        </label>
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
