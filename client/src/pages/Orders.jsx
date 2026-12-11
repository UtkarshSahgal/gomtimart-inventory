import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { canHandleOrdersAt } from '../auth/permissions'
import { useApi } from '../hooks/useApi'
import { useCatalog } from '../hooks/useCatalog'
import { useIdempotencyKey } from '../hooks/useIdempotencyKey'
import LinesEditor from '../components/LinesEditor'
import ConcurrencyTester from '../components/ConcurrencyTester'
import { emptyLine, formatDate } from '../utils'
import { Alert, LocationSelect, Loading, PageHead, StatusBadge } from '../components/ui'
import { STATUS } from '../labels'

const STATUSES = ['RESERVED', 'DISPATCHED', 'CANCELLED']

export default function Orders() {
  const { user } = useAuth()
  const { locations, skus } = useCatalog()
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState({ kind: 'success', text: '' })
  const [busyId, setBusyId] = useState(null)
  const { data, loading, error, reload } = useApi(`/orders${status ? `?status=${status}` : ''}`)

  const show = (kind, text) => setNotice({ kind, text })
  const name = (code) => locations.find((l) => l.code === code)?.name ?? code
  const canOrderSomewhere = locations.some((l) => canHandleOrdersAt(user, l.code))

  async function act(order, action) {
    setBusyId(order._id)
    try {
      await api(`/orders/${order._id}/${action}`, { method: 'POST' })
      show('success', `${order.orderNo}: ${action === 'dispatch' ? 'sent out, stock has left the store' : 'cancelled, stock is back on the shelf'}.`)
      reload()
    } catch (err) {
      show('error', `${order.orderNo}: ${err.message}`)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <PageHead
        title="Orders"
        hint="Placing an order holds the stock. Send out when the customer has it; Cancel puts the stock back on the shelf."
      />

      {canOrderSomewhere && (
        <NewOrder
          user={user}
          locations={locations}
          skus={skus}
          onPlaced={(o) => (show('success', `${o.orderNo} placed, stock is held for it.`), reload())}
        />
      )}

      <div className="filters">
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS[s][1]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Alert kind={notice.kind}>{notice.text}</Alert>
      <Alert>{error}</Alert>
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Location</th>
                <th>Items</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data?.items.map((o) => (
                <tr key={o._id}>
                  <td>
                    <strong>{o.orderNo}</strong>
                    <small className="muted block">{formatDate(o.createdAt)}</small>
                  </td>
                  <td>{name(o.locationCode)}</td>
                  <td>
                    {o.lines.map((l) => (
                      <div key={l.sku._id}>
                        {l.qty} × {l.sku.name}
                      </div>
                    ))}
                  </td>
                  <td>
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="actions">
                    {o.status === 'RESERVED' && canHandleOrdersAt(user, o.locationCode) && (
                      <>
                        <button className="btn small" disabled={busyId === o._id} onClick={() => act(o, 'dispatch')}>
                          Send out
                        </button>
                        <button className="btn small ghost" disabled={busyId === o._id} onClick={() => act(o, 'cancel')}>
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {data?.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted center">
                    No orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {user.role === 'ADMIN' && <ConcurrencyTester locations={locations} skus={skus} onFinished={reload} />}
    </section>
  )
}

function NewOrder({ user, locations, skus, onPlaced }) {
  const [key, renewKey] = useIdempotencyKey()
  const [location, setLocation] = useState(user.role === 'STORE_MANAGER' ? user.locationCode : '')
  const [lines, setLines] = useState([emptyLine()])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { order } = await api('/orders', {
        method: 'POST',
        idempotencyKey: key,
        body: { locationCode: location, lines: lines.map((l) => ({ skuId: l.skuId, qty: Number(l.qty) })) },
      })
      renewKey()
      setLines([emptyLine()])
      onPlaced(order)
    } catch (err) {
      // Key is kept, so retrying the same order cannot reserve stock twice.
      // INSUFFICIENT_STOCK's message already names the SKU and location.
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>New order</h2>
      <Alert>{error}</Alert>
      <div className="filters">
        <LocationSelect locations={locations} value={location} onChange={setLocation} only={(code) => canHandleOrdersAt(user, code)} />
      </div>
      <LinesEditor skus={skus} lines={lines} onChange={setLines} max={20} />
      <div className="row-end">
        <button className="btn primary" disabled={busy || !canHandleOrdersAt(user, location)}>
          {busy ? 'Placing…' : 'Place order'}
        </button>
      </div>
    </form>
  )
}
