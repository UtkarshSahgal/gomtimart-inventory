import { useState } from 'react'
import { Link } from 'react-router'
import { api, newIdempotencyKey } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { useToast } from '../components/Toast'
import { STATUS } from '../labels'
import { clinicToday, formatDate, formatRupees, formatTime } from '../utils'
import Icon from '../components/Icon'
import NotesModal from '../components/NotesModal'
import DoubleBookingTest from '../components/DoubleBookingTest'
import { Alert, Avatar, Empty, Loading, PageHead, StatusBadge } from '../components/ui'

const TITLES = {
  RECEPTIONIST: ['Appointments', 'Check patients in as they arrive. Cancelling frees the time for someone else.'],
  DOCTOR: ['My appointments', 'Your patients for the day. Open "Write notes" once the reception has checked them in.'],
  PATIENT: ['My bookings', 'Your upcoming and past appointments. You can cancel a booking that has not started yet.'],
}

export default function Appointments() {
  const { user } = useAuth()
  const toast = useToast()
  const [title, hint] = TITLES[user.role]
  // Staff look at one day at a time; a patient sees all their bookings.
  const [date, setDate] = useState(user.role === 'PATIENT' ? '' : clinicToday())
  const [status, setStatus] = useState('')
  const [writing, setWriting] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [methods, setMethods] = useState({}) // payment method picked per appointment
  const [error, setError] = useState('')

  const { data, loading, error: loadError, reload } = useApi(`/appointments${date ? `?date=${date}` : ''}`)
  const all = data?.items ?? []
  const shown = status ? all.filter((a) => a.status === status) : all
  const count = (s) => all.filter((a) => a.status === s).length

  async function act(appt, action, done, body) {
    setBusyId(appt._id)
    setError('')
    try {
      // A payment is a write that must happen once, so it carries a one-time key like a booking.
      const res = await api(`/appointments/${appt._id}/${action}`, { method: 'POST', body, idempotencyKey: body && newIdempotencyKey() })
      if (res?.payment) done = `${formatRupees(res.payment.amount)} received, receipt ${res.payment.receiptNo}`
      toast(`${appt.patient.name}: ${done}.`)
      reload()
    } catch (err) {
      setError(`${appt.patient.name}: ${err.message}`)
      reload()
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <PageHead title={title} hint={hint}>
        {user.role !== 'DOCTOR' && (
          <Link className="btn primary" to="/book">
            <Icon name="plus" size={16} /> New booking
          </Link>
        )}
      </PageHead>

      <div className="toolbar">
        <div className="date-nav">
          <label className="field">
            <span>Day</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button className="btn ghost small" onClick={() => setDate(clinicToday())}>
            Today
          </button>
          {user.role === 'PATIENT' && (
            <button className="btn ghost small" onClick={() => setDate('')}>
              All dates
            </button>
          )}
        </div>
        <div className="chips" role="group" aria-label="Filter by status">
          <button className={`chip${status === '' ? ' on' : ''}`} aria-pressed={status === ''} onClick={() => setStatus('')}>
            All <b>{all.length}</b>
          </button>
          {Object.entries(STATUS).map(([s, [, label]]) => (
            <button key={s} className={`chip${status === s ? ' on' : ''}`} aria-pressed={status === s} onClick={() => setStatus(s)}>
              {label} <b>{count(s)}</b>
            </button>
          ))}
        </div>
      </div>

      <Alert>{error || loadError}</Alert>

      {loading && !data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty title={all.length ? 'Nothing with this status' : 'No appointments'}>
          {date ? 'Try another day, or press Today.' : 'Book one from the Book page.'}
        </Empty>
      ) : (
        <ul className="appt-list">
          {shown.map((a) => (
            <li key={a._id} className={`appt card status-${a.status.toLowerCase()}`}>
              <div className="appt-time">
                <strong>{formatTime(a.startsAt)}</strong>
                {!date && <span className="muted">{formatDate(a.startsAt)}</span>}
              </div>
              <Avatar name={a.patient.name} tone="soft" />
              <div className="appt-main">
                <strong>{user.role === 'PATIENT' ? a.doctor.name : a.patient.name}</strong>
                <span className="muted">
                  {user.role === 'PATIENT'
                    ? a.doctor.specialty
                    : `${a.patient.age} yrs · ${a.patient.gender === 'F' ? 'Female' : a.patient.gender === 'M' ? 'Male' : 'Other'}${
                        user.role === 'RECEPTIONIST' ? ` · ${a.doctor.name}` : ''
                      }`}
                </span>
                {a.reason && <span className="reason">“{a.reason}”</span>}
              </div>
              <StatusBadge status={a.status} />
              <div className="appt-actions">
                {user.role === 'RECEPTIONIST' && a.status === 'BOOKED' && (
                  <>
                    <button className="btn small primary" disabled={busyId === a._id} onClick={() => act(a, 'arrive', 'checked in')}>
                      Arrived
                    </button>
                    <button className="btn small" disabled={busyId === a._id} onClick={() => act(a, 'no-show', 'marked as no-show')}>
                      No-show
                    </button>
                  </>
                )}
                {['RECEPTIONIST', 'PATIENT'].includes(user.role) && a.status === 'BOOKED' && (
                  <button className="btn small ghost" disabled={busyId === a._id} onClick={() => act(a, 'cancel', 'booking cancelled, the time is free again')}>
                    Cancel
                  </button>
                )}
                {user.role === 'DOCTOR' && a.status === 'ARRIVED' && (
                  <button className="btn small primary" onClick={() => setWriting(a)}>
                    <Icon name="edit" size={14} /> Write notes
                  </button>
                )}
                {user.role === 'RECEPTIONIST' && ['ARRIVED', 'COMPLETED'].includes(a.status) && !a.payment && (
                  <span className="pay">
                    <label className="sr-only" htmlFor={`pay-${a._id}`}>
                      Payment method for {a.patient.name}
                    </label>
                    <select id={`pay-${a._id}`} value={methods[a._id] ?? 'UPI'} onChange={(e) => setMethods({ ...methods, [a._id]: e.target.value })}>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="CARD">Card</option>
                    </select>
                    <button
                      className="btn small"
                      disabled={busyId === a._id}
                      onClick={() => act(a, 'payment', 'payment recorded', { method: methods[a._id] ?? 'UPI' })}
                    >
                      Record payment
                    </button>
                  </span>
                )}
                {a.payment && user.role !== 'DOCTOR' && (
                  <span className={`badge ${a.payment.refunded ? 'grey' : 'green'}`}>
                    {a.payment.refunded ? 'Refunded' : `Paid ${formatRupees(a.payment.amount)}`}
                  </span>
                )}
                {user.role === 'DOCTOR' && (
                  <Link className="btn small ghost" to={`/records/${a.patient._id}`}>
                    History
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {user.role === 'RECEPTIONIST' && <DoubleBookingTest onFinished={reload} />}

      {writing && (
        <NotesModal
          appointment={writing}
          onClose={() => setWriting(null)}
          onSaved={() => {
            toast(`Notes saved for ${writing.patient.name}. Visit completed.`)
            setWriting(null)
            reload()
          }}
        />
      )}
    </section>
  )
}
