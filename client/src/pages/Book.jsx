import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { useIdempotencyKey } from '../hooks/useIdempotencyKey'
import { useToast } from '../components/Toast'
import SlotPicker from '../components/SlotPicker'
import Icon from '../components/Icon'
import { Alert, Avatar, Loading, PageHead } from '../components/ui'
import { formatDate, formatTime } from '../utils'

export default function Book() {
  const { user } = useAuth()
  const toast = useToast()
  const isReception = user.role === 'RECEPTIONIST'
  const doctors = useApi('/doctors')
  const patients = useApi(isReception ? '/patients' : null)
  const [doctorId, setDoctorId] = useState('')
  const [day, setDay] = useState('')
  const [slot, setSlot] = useState(null)
  const [patientId, setPatientId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [booked, setBooked] = useState(null)
  const [key, renewKey] = useIdempotencyKey()

  const summary = useApi(doctorId ? `/slots/summary?doctor=${doctorId}` : null)
  // Until a day is clicked, show the first day that still has free times.
  const firstFree = summary.data?.items.find((d) => d.free > 0) ?? summary.data?.items[0]
  const activeDay = day || firstFree?.date || ''
  const slots = useApi(doctorId && activeDay ? `/slots?doctor=${doctorId}&date=${activeDay}` : null)
  const doctor = doctors.data?.items.find((d) => d._id === doctorId)

  function pickDoctor(id) {
    setDoctorId(id)
    setDay('')
    setSlot(null)
    setBooked(null)
    setError('')
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { appointment } = await api('/appointments', {
        method: 'POST',
        idempotencyKey: key,
        body: { slotId: slot._id, ...(isReception && { patientId }), reason: reason || undefined },
      })
      renewKey()
      setBooked(appointment)
      setSlot(null)
      setReason('')
      toast(`Booked ${formatTime(appointment.startsAt)} with ${appointment.doctor.name}.`)
      slots.reload()
      summary.reload()
    } catch (err) {
      setError(err.message)
      if (err.code === 'SLOT_TAKEN') {
        setSlot(null)
        renewKey()
        slots.reload()
        summary.reload()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <PageHead
        title="Book an appointment"
        hint="Pick a doctor, a day and a free time. A time can only ever be booked by one person."
      />

      {booked && (
        <div className="card confirm" role="status">
          <Icon name="check" size={22} />
          <div>
            <strong>
              Booked: {formatDate(booked.startsAt)} at {formatTime(booked.startsAt)} with {booked.doctor.name}
            </strong>
            <span className="muted block">
              {booked.patient.name} · reference {booked.appointmentNo}
            </span>
          </div>
          <Link className="btn small" to="/appointments">
            See appointments
          </Link>
        </div>
      )}

      <div className="book-steps">
        <div className="card stack">
          <h2>
            <span className="step-no">1</span> Choose a doctor
          </h2>
          {doctors.data ? (
            <div className="doctor-grid" role="radiogroup" aria-label="Doctor">
              {doctors.data.items.map((d) => (
                <button
                  key={d._id}
                  type="button"
                  role="radio"
                  aria-checked={d._id === doctorId}
                  className={`doctor-card${d._id === doctorId ? ' selected' : ''}`}
                  onClick={() => pickDoctor(d._id)}
                >
                  <Avatar name={d.name} />
                  <span>
                    <strong>{d.name}</strong>
                    <span className="muted block">{d.specialty}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Loading rows={1} />
          )}
        </div>

        <div className={`card stack${doctorId ? '' : ' locked'}`}>
          <h2>
            <span className="step-no">2</span> Choose a time
          </h2>
          {doctorId ? (
            summary.data && (
              <SlotPicker
                days={summary.data.items}
                day={activeDay}
                onDay={(d) => {
                  setDay(d)
                  setSlot(null)
                }}
                slots={slots.data?.items ?? []}
                loading={slots.loading && !slots.data}
                value={slot?._id}
                onChange={setSlot}
              />
            )
          ) : (
            <p className="muted">Pick a doctor first.</p>
          )}
        </div>

        <form className={`card stack${slot ? '' : ' locked'}`} onSubmit={submit}>
          <h2>
            <span className="step-no">3</span> Confirm
          </h2>
          <Alert>{error}</Alert>
          {isReception && (
            <label className="field">
              <span>Patient</span>
              <select value={patientId} onChange={(e) => setPatientId(e.target.value)} required>
                <option value="">Choose a patient…</option>
                {patients.data?.items.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} · {p.age} yrs · {p.phone}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>Reason for visit (optional)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Fever for 2 days" />
          </label>
          <div className="confirm-bar">
            <span>
              {slot && doctor ? (
                <>
                  <strong>{formatTime(slot.startsAt)}</strong> · {formatDate(slot.startsAt)} · {doctor.name}
                </>
              ) : (
                <span className="muted">No time chosen yet</span>
              )}
            </span>
            <button className="btn primary" disabled={!slot || busy}>
              {busy ? 'Booking…' : 'Book appointment'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
