import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { useIdempotencyKey } from '../hooks/useIdempotencyKey'
import { useToast } from './Toast'
import { Alert, Empty, Loading } from './ui'
import { formatDate, formatRupees } from '../utils'

const METHOD = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' }

// A patient's receipts, newest first. Refunds are their own entries, shown against the payment they reverse.
export default function Payments({ patientId }) {
  const { user } = useAuth()
  const toast = useToast()
  const { data, error, reload } = useApi(`/patients/${patientId}/payments`)
  const [refunding, setRefunding] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [key, renewKey] = useIdempotencyKey()

  const items = data?.items ?? []
  const refunded = new Set(items.filter((p) => p.kind === 'REFUND').map((p) => p.refundOf))
  const net = items.reduce((sum, p) => sum + (p.kind === 'REFUND' ? -p.amount : p.amount), 0)

  async function refund(e) {
    e.preventDefault()
    setBusy(true)
    setActionError('')
    try {
      await api(`/payments/${refunding._id}/refund`, { method: 'POST', body: { reason }, idempotencyKey: key })
      toast(`Refund of ${formatRupees(refunding.amount)} recorded.`)
      renewKey()
      setRefunding(null)
      setReason('')
      reload()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <Alert>{error}</Alert>
  if (!data) return <Loading rows={2} />
  if (items.length === 0) {
    return (
      <Empty icon="file" title="No payments yet">
        Payments appear here once the reception desk records one.
      </Empty>
    )
  }

  return (
    <div className="payments">
      <p className="payments-total">
        <span className="muted">{user.role === 'DOCTOR' ? 'Paid for your visits' : 'Total paid'}</span>
        <strong>{formatRupees(net)}</strong>
      </p>
      <Alert>{actionError}</Alert>
      <table className="ledger">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Receipt</th>
            <th scope="col">Doctor</th>
            <th scope="col">Method</th>
            <th scope="col" className="num">Amount</th>
            {user.role === 'RECEPTIONIST' && <th scope="col"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p._id} className={p.kind === 'REFUND' ? 'is-refund' : ''}>
              <td>{formatDate(p.createdAt)}</td>
              <td>
                <code>{p.receiptNo}</code>
                {p.kind === 'REFUND' && <span className="badge amber">Refund</span>}
                {p.reason && <span className="muted block">{p.reason}</span>}
              </td>
              <td>{p.doctor.name}</td>
              <td>{METHOD[p.method]}</td>
              <td className="num">{p.kind === 'REFUND' ? `−${formatRupees(p.amount)}` : formatRupees(p.amount)}</td>
              {user.role === 'RECEPTIONIST' && (
                <td className="num">
                  {p.kind === 'PAYMENT' && !refunded.has(p._id) && (
                    <button className="btn small ghost" onClick={() => setRefunding(p)}>
                      Refund
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {refunding && (
        <form className="card refund-form" onSubmit={refund}>
          <label className="field">
            <span>Reason for refunding {refunding.receiptNo}</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={200} required autoFocus />
          </label>
          <div className="row">
            <button className="btn primary" disabled={busy}>
              Refund {formatRupees(refunding.amount)}
            </button>
            <button type="button" className="btn ghost" onClick={() => setRefunding(null)}>
              Keep payment
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
