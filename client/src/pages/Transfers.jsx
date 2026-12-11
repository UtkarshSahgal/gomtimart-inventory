import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { canChangeStockAt, canTransfer } from '../auth/permissions'
import { useApi } from '../hooks/useApi'
import { useCatalog } from '../hooks/useCatalog'
import { useIdempotencyKey } from '../hooks/useIdempotencyKey'
import LinesEditor from '../components/LinesEditor'
import { emptyLine, formatDate } from '../utils'
import Modal from '../components/Modal'
import { Alert, LocationSelect, Loading, PageHead, StatusBadge } from '../components/ui'
import { STATUS } from '../labels'

const STATUSES = ['REQUESTED', 'IN_TRANSIT', 'RECEIVED', 'DISCREPANCY', 'CANCELLED']

export default function Transfers() {
  const { user } = useAuth()
  const { locations, skus } = useCatalog()
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState({ kind: 'success', text: '' })
  const [receiving, setReceiving] = useState(null)
  const { data, loading, error, reload } = useApi(`/transfers${status ? `?status=${status}` : ''}`)

  const show = (kind, text) => setNotice({ kind, text })
  const name = (code) => locations.find((l) => l.code === code)?.name ?? code

  async function act(transfer, action) {
    try {
      await api(`/transfers/${transfer._id}/${action}`, { method: 'POST' })
      show('success', `${transfer.transferNo}: ${action === 'dispatch' ? 'sent, stock is on the way' : 'cancelled'}.`)
      reload()
    } catch (err) {
      show('error', `${transfer.transferNo}: ${err.message}`)
    }
  }

  return (
    <section>
      <PageHead
        title="Transfers"
        hint="Stock moves in three steps: Request, Send (it leaves the source), Receive. Receiving less than was sent is marked Arrived short."
      />

      {canTransfer(user) && <NewTransfer user={user} locations={locations} skus={skus} onCreated={(t) => (show('success', `${t.transferNo} requested.`), reload())} />}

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
                <th>Transfer</th>
                <th>Route</th>
                <th>Items</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data?.items.map((t) => (
                <tr key={t._id}>
                  <td>
                    <strong>{t.transferNo}</strong>
                    <small className="muted block">{formatDate(t.createdAt)}</small>
                  </td>
                  <td>
                    {name(t.fromLocation)} → {name(t.toLocation)}
                  </td>
                  <td>
                    {t.lines.map((l) => (
                      <div key={l.sku._id}>
                        {l.qty} × {l.sku.name}
                        {l.receivedQty !== undefined && l.receivedQty !== l.qty && (
                          <span className="text-red"> (received {l.receivedQty})</span>
                        )}
                      </div>
                    ))}
                  </td>
                  <td>
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="actions">
                    {t.status === 'REQUESTED' && canTransfer(user) && canChangeStockAt(user, t.fromLocation) && (
                      <button className="btn small" onClick={() => act(t, 'dispatch')}>
                        Send
                      </button>
                    )}
                    {t.status === 'IN_TRANSIT' && canTransfer(user) && canChangeStockAt(user, t.toLocation) && (
                      <button className="btn small primary" onClick={() => setReceiving(t)}>
                        Receive
                      </button>
                    )}
                    {t.status === 'REQUESTED' &&
                      canTransfer(user) &&
                      (canChangeStockAt(user, t.fromLocation) || canChangeStockAt(user, t.toLocation)) && (
                        <button className="btn small ghost" onClick={() => act(t, 'cancel')}>
                          Cancel
                        </button>
                      )}
                  </td>
                </tr>
              ))}
              {data?.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted center">
                    No transfers yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {receiving && (
        <ReceiveModal
          transfer={receiving}
          onClose={() => setReceiving(null)}
          onDone={(t) => {
            setReceiving(null)
            show(t.status === 'RECEIVED' ? 'success' : 'error', `${t.transferNo}: ${t.status === 'RECEIVED' ? 'received in full' : 'arrived short, the missing quantity is recorded'}.`)
            reload()
          }}
        />
      )}
    </section>
  )
}

function NewTransfer({ user, locations, skus, onCreated }) {
  const [key, renewKey] = useIdempotencyKey()
  const [from, setFrom] = useState('GODOWN_MAIN')
  const [to, setTo] = useState(user.role === 'STORE_MANAGER' ? user.locationCode : '')
  const [lines, setLines] = useState([emptyLine()])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { transfer } = await api('/transfers', {
        method: 'POST',
        idempotencyKey: key,
        body: { fromLocation: from, toLocation: to, lines: lines.map((l) => ({ skuId: l.skuId, qty: Number(l.qty) })) },
      })
      renewKey()
      setLines([emptyLine()])
      onCreated(transfer)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Request a transfer</h2>
      <Alert>{error}</Alert>
      <div className="filters">
        <LocationSelect label="From" locations={locations} value={from} onChange={setFrom} />
        <LocationSelect label="To" locations={locations} value={to} onChange={setTo} only={(code) => code !== from} />
      </div>
      <LinesEditor skus={skus} lines={lines} onChange={setLines} max={50} />
      <div className="row-end">
        <button className="btn primary" disabled={busy || !to}>
          {busy ? 'Requesting…' : 'Request transfer'}
        </button>
      </div>
    </form>
  )
}

function ReceiveModal({ transfer, onClose, onDone }) {
  const [key] = useIdempotencyKey()
  const [received, setReceived] = useState(() => Object.fromEntries(transfer.lines.map((l) => [l.sku._id, l.qty])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api(`/transfers/${transfer._id}/receive`, {
        method: 'POST',
        idempotencyKey: key,
        body: { lines: transfer.lines.map((l) => ({ skuId: l.sku._id, receivedQty: Number(received[l.sku._id]) })) },
      })
      onDone(res.transfer)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Receive ${transfer.transferNo}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted">Count what actually arrived. If less than was sent arrived, the transfer is marked Arrived short.</p>
        <Alert>{error}</Alert>
        {transfer.lines.map((l) => (
          <label className="field" key={l.sku._id}>
            <span>
              {l.sku.name} (sent {l.qty})
            </span>
            <input
              type="number"
              min="0"
              max={l.qty}
              step="1"
              value={received[l.sku._id]}
              onChange={(e) => setReceived((r) => ({ ...r, [l.sku._id]: e.target.value }))}
              required
            />
          </label>
        ))}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Confirm receipt'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
