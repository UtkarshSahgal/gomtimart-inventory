import { useState } from 'react'
import { api, ApiError, newIdempotencyKey } from '../api'
import { formatDate, formatTime } from '../utils'
import Icon from './Icon'
import { Alert } from './ui'

const PEOPLE = 10

/**
 * Live proof of the no-double-booking promise: picks the next free time with a doctor and sends
 * 10 bookings for it at the same instant. Exactly 1 must succeed; the other 9 must be told it is taken.
 */
export default function DoubleBookingTest({ onFinished }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  async function nextFreeSlot() {
    const { items: doctors } = await api('/doctors')
    const doctor = doctors[0]
    const { items: days } = await api(`/slots/summary?doctor=${doctor._id}`)
    for (const d of days.filter((x) => x.free > 0)) {
      const { items } = await api(`/slots?doctor=${doctor._id}&date=${d.date}`)
      const slot = items.find((s) => !s.isBooked && !s.isPast)
      if (slot) return { slot, doctor }
    }
    throw new Error('No free time found in the next two weeks.')
  }

  async function run() {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const { slot, doctor } = await nextFreeSlot()
      const { items: patients } = await api('/patients')
      const started = performance.now()
      const outcomes = await Promise.allSettled(
        Array.from({ length: PEOPLE }, (_, i) =>
          api('/appointments', {
            method: 'POST',
            idempotencyKey: newIdempotencyKey(),
            body: { slotId: slot._id, patientId: patients[i % patients.length]._id, reason: 'Double-booking test' },
          }),
        ),
      )
      const ms = Math.round(performance.now() - started)
      const won = outcomes.filter((o) => o.status === 'fulfilled').map((o) => o.value.appointment)
      const taken = outcomes.filter((o) => o.reason instanceof ApiError && o.reason.code === 'SLOT_TAKEN').length
      setResult({ slot, doctor, won, taken, other: PEOPLE - won.length - taken, ms })
      onFinished?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function undo() {
    setBusy(true)
    try {
      await Promise.all(result.won.map((a) => api(`/appointments/${a._id}/cancel`, { method: 'POST' })))
      setResult({ ...result, undone: true })
      onFinished?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const ok = result && result.won.length === 1 && result.other === 0

  return (
    <div className="card stack tester">
      <div className="tester-head">
        <span className="tester-icon">
          <Icon name="zap" size={20} />
        </span>
        <div>
          <h2>Double-booking test</h2>
          <p className="muted">
            Imagine {PEOPLE} people pressing Book for the same time at the same second. This sends all {PEOPLE} bookings at
            once. Exactly one should get it.
          </p>
        </div>
        <button className="btn primary" onClick={run} disabled={busy}>
          {busy ? 'Running…' : `Send ${PEOPLE} bookings at once`}
        </button>
      </div>
      <Alert>{error}</Alert>
      {result && (
        <div aria-live="polite" className="stack">
          <p className="muted">
            Target: {formatTime(result.slot.startsAt)} on {formatDate(result.slot.startsAt)} with {result.doctor.name}
          </p>
          <div className="stats">
            <div className="stat ok">
              <b>{result.won.length}</b> booked
            </div>
            <div className="stat warn">
              <b>{result.taken}</b> told “already taken”
            </div>
            {result.other > 0 && (
              <div className="stat bad">
                <b>{result.other}</b> other errors
              </div>
            )}
            <div className="stat">
              <b>{result.ms}</b> ms
            </div>
          </div>
          <p className={ok ? 'text-green' : 'text-red'}>
            {ok
              ? `Correct: 1 of ${PEOPLE} got the time, the other ${result.taken} were refused. No double booking.`
              : 'Unexpected result: exactly one booking should succeed.'}
          </p>
          {result.won.length > 0 && !result.undone && (
            <button className="btn ghost" onClick={undo} disabled={busy}>
              Cancel the test booking (frees the time again)
            </button>
          )}
          {result.undone && <p className="muted">Test booking cancelled; the time is free again.</p>}
        </div>
      )}
    </div>
  )
}
