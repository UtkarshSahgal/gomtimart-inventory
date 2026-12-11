import { useState } from 'react'
import { api } from '../api'
import { useIdempotencyKey } from '../hooks/useIdempotencyKey'
import Modal from './Modal'
import { Alert } from './ui'
import { formatTime } from '../utils'

/**
 * The doctor's visit notes. Used for a new visit (appointment given) and for a correction
 * (correcting given), which adds a new record instead of editing the old one.
 */
export default function NotesModal({ appointment, correcting, onClose, onSaved }) {
  const [key] = useIdempotencyKey()
  const [form, setForm] = useState({
    symptoms: correcting?.symptoms ?? appointment?.reason ?? '',
    diagnosis: correcting?.diagnosis ?? '',
    prescription: correcting?.prescription ?? '',
    followUpDate: correcting?.followUpDate?.slice(0, 10) ?? '',
    correctionReason: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { correctionReason, followUpDate, ...notes } = form
    const body = { ...notes, ...(followUpDate && { followUpDate }), ...(correcting && { correctionReason }) }
    try {
      const path = correcting ? `/records/${correcting._id}/correction` : `/appointments/${appointment._id}/record`
      onSaved(await api(path, { method: 'POST', idempotencyKey: key, body }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={correcting ? 'Add a correction' : 'Visit notes'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted">
          {correcting
            ? 'The original record stays as it is. This correction is added on top, with your reason.'
            : `${appointment.patient.name} · ${formatTime(appointment.startsAt)}. Saving completes the visit; notes cannot be edited later.`}
        </p>
        <Alert>{error}</Alert>
        <label className="field">
          <span>Symptoms</span>
          <textarea rows={2} value={form.symptoms} onChange={set('symptoms')} maxLength={1000} />
        </label>
        <label className="field">
          <span>Diagnosis (required)</span>
          <input value={form.diagnosis} onChange={set('diagnosis')} required maxLength={500} autoFocus />
        </label>
        <label className="field">
          <span>Prescription</span>
          <textarea rows={3} value={form.prescription} onChange={set('prescription')} maxLength={2000} placeholder="Medicine, dose, how long" />
        </label>
        <label className="field">
          <span>Follow-up date (optional)</span>
          <input type="date" value={form.followUpDate} onChange={set('followUpDate')} />
        </label>
        {correcting && (
          <label className="field">
            <span>Why is this being corrected? (required)</span>
            <input value={form.correctionReason} onChange={set('correctionReason')} required minLength={3} maxLength={300} />
          </label>
        )}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : correcting ? 'Add correction' : 'Save and complete visit'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
