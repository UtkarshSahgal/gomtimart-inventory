import { useState } from 'react'
import { api, ApiError, newIdempotencyKey } from '../api'
import { Alert, LocationSelect, SkuSelect } from './ui'

/**
 * Live proof of the no-overselling guarantee: sets a SKU's stock to N, then fires M one-unit
 * orders at the same instant. With N=5 and M=10, exactly 5 must succeed and 5 must get 409.
 */
export default function ConcurrencyTester({ locations, skus, onFinished }) {
  const [location, setLocation] = useState('STORE_ALIGANJ')
  const [skuId, setSkuId] = useState('')
  const [stock, setStock] = useState(5)
  const [parallel, setParallel] = useState(10)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  async function currentRow() {
    const { items } = await api(`/inventory?location=${location}`)
    return items.find((r) => r.sku._id === skuId)
  }

  async function run(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const row = await currentRow()
      const change = stock - (row?.availableQty ?? 0)
      if (change !== 0) {
        await api('/inventory/adjust', {
          method: 'POST',
          idempotencyKey: newIdempotencyKey(),
          body: { skuId, locationCode: location, type: 'CYCLE_COUNT_ADJUSTMENT', qty: change, note: `Concurrency test: set stock to ${stock}` },
        })
      }

      const started = performance.now()
      const outcomes = await Promise.allSettled(
        Array.from({ length: parallel }, () =>
          api('/orders', {
            method: 'POST',
            idempotencyKey: newIdempotencyKey(),
            body: { locationCode: location, lines: [{ skuId, qty: 1 }] },
          }),
        ),
      )
      const ms = Math.round(performance.now() - started)

      const created = outcomes.filter((o) => o.status === 'fulfilled').map((o) => o.value.order)
      const conflicts = outcomes.filter((o) => o.reason instanceof ApiError && o.reason.status === 409).length
      const other = outcomes.length - created.length - conflicts
      const after = await currentRow()
      setResult({ created, conflicts, other, ms, after })
      onFinished?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function releaseTestOrders() {
    setBusy(true)
    try {
      await Promise.all(result.created.map((o) => api(`/orders/${o._id}/cancel`, { method: 'POST' })))
      setResult({ ...result, released: true, after: await currentRow() })
      onFinished?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const expected = Math.min(stock, parallel)

  return (
    <form className="card stack tester" onSubmit={run}>
      <div>
        <h2>Overselling test</h2>
        <p className="muted">
          Imagine 10 customers ordering the last 5 packs at the same second. This sets the stock, then sends every order at once. Exactly 5 should succeed.
        </p>
      </div>
      <Alert>{error}</Alert>
      <div className="filters">
        <LocationSelect locations={locations} value={location} onChange={setLocation} />
        <SkuSelect skus={skus} value={skuId} onChange={setSkuId} />
        <label className="field qty">
          <span>Set stock to</span>
          <input type="number" min="0" max="50" value={stock} onChange={(e) => setStock(Number(e.target.value))} required />
        </label>
        <label className="field qty">
          <span>Parallel orders</span>
          <input type="number" min="1" max="30" value={parallel} onChange={(e) => setParallel(Number(e.target.value))} required />
        </label>
      </div>
      <div className="row-end">
        <button className="btn primary" disabled={busy || !skuId}>
          {busy ? 'Running…' : `Fire ${parallel} orders at once`}
        </button>
      </div>

      {result && (
        <div className="result" aria-live="polite">
          <div className="stats">
            <div className="stat ok">
              <b>{result.created.length}</b> orders accepted
            </div>
            <div className="stat warn">
              <b>{result.conflicts}</b> refused: not enough stock
            </div>
            {result.other > 0 && (
              <div className="stat bad">
                <b>{result.other}</b> other errors
              </div>
            )}
            <div className="stat">
              <b>{result.after?.availableQty}</b> available / <b>{result.after?.reservedQty}</b> held
            </div>
          </div>
          <p className={result.created.length === expected && result.other === 0 ? 'text-green' : 'text-red'}>
            {result.created.length === expected && result.other === 0
              ? `Correct: ${expected} of ${parallel} succeeded in ${result.ms} ms and stock never went below zero.`
              : `Unexpected: expected ${expected} successes.`}
          </p>
          {result.created.length > 0 && !result.released && (
            <button type="button" className="btn ghost" onClick={releaseTestOrders} disabled={busy}>
              Cancel the {result.created.length} test orders (returns the stock)
            </button>
          )}
          {result.released && <p className="muted">Test orders cancelled; stock is back on the shelf.</p>}
        </div>
      )}
    </form>
  )
}
