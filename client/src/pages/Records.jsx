import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { useToast } from '../components/Toast'
import Icon from '../components/Icon'
import NotesModal from '../components/NotesModal'
import Payments from '../components/Payments'
import { Alert, Avatar, Empty, Loading, PageHead } from '../components/ui'
import { formatDate, formatDay } from '../utils'

const gender = { F: 'Female', M: 'Male', Other: 'Other' }

// Doctors and reception pick a patient here; a patient goes straight to their own file.
export function PatientList() {
  const { user } = useAuth()
  const { data, error } = useApi(user.role === 'PATIENT' ? null : '/patients')
  const [query, setQuery] = useState('')
  const isDoctor = user.role === 'DOCTOR'
  const shown = (data?.items ?? []).filter((p) => `${p.name} ${p.phone}`.toLowerCase().includes(query.trim().toLowerCase()))
  if (user.role === 'PATIENT') return <Navigate to={`/records/${user.patientId}`} replace />

  return (
    <section>
      <PageHead
        title={isDoctor ? 'My patients' : 'Patients'}
        hint={
          isDoctor
            ? 'Patients you are booked to see or have seen. Cancelled or missed bookings do not count. Open a patient to see their past visits.'
            : 'Everyone registered at the clinic. Open a patient to see their payments; medical notes stay private.'
        }
      />
      <label className="field search">
        <span>Find a patient</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or phone" />
      </label>
      <Alert>{error}</Alert>
      {!data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty icon="users" title={query ? 'No match' : 'No patients yet'}>
          {query ? 'Try another name or number.' : 'Patients appear here once they have a booking with you.'}
        </Empty>
      ) : (
        <div className="patient-grid">
          {shown.map((p) => (
            <Link key={p._id} to={`/records/${p._id}`} className="card patient-card">
              <Avatar name={p.name} tone="soft" />
              <span>
                <strong>{p.name}</strong>
                <span className="muted block">
                  {p.age} yrs · {gender[p.gender]}
                </span>
              </span>
              <Icon name="arrow" />
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

// One patient's medical history as a timeline, newest first. Records are never edited; corrections stack on top.
export function PatientRecords() {
  const { patientId } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const patients = useApi('/patients')
  const isReception = user.role === 'RECEPTIONIST'
  // Reception never loads medical notes: it sees the payments tab only.
  const { data, error, reload } = useApi(isReception ? null : `/patients/${patientId}/records`)
  const [tab, setTab] = useState(isReception ? 'payments' : 'visits')
  const [correcting, setCorrecting] = useState(null)
  const patient = patients.data?.items.find((p) => p._id === patientId)
  const items = data?.items ?? []
  const correctedIds = new Set(items.filter((r) => r.isCorrection).map((r) => r.corrects))

  return (
    <section>
      <PageHead
        title={user.role === 'PATIENT' ? 'My records' : isReception ? 'Patient file' : 'Patient history'}
        hint={
          isReception
            ? 'Contact details and payments. Medical notes are only for the patient and their doctors.'
            : "Every visit's notes and payments, newest first. Nothing is ever changed: corrections and refunds are added on top."
        }
      >
        {user.role !== 'PATIENT' && (
          <Link className="btn ghost" to="/records">
            {isReception ? 'All patients' : 'All my patients'}
          </Link>
        )}
      </PageHead>

      {patient && (
        <div className="card patient-head">
          <Avatar name={patient.name} />
          <div>
            <h2>{patient.name}</h2>
            <span className="muted">
              {patient.age} yrs · {gender[patient.gender]} · {patient.phone}
              {patient.weightKg && ` · ${patient.weightKg} kg`}
              {patient.heightCm && ` · ${patient.heightCm} cm`}
            </span>
          </div>
          {!isReception && (
          <div className="patient-stat">
            <b>{items.filter((r) => !r.isCorrection).length}</b>
            <span className="muted">visits on record</span>
          </div>
          )}
        </div>
      )}

      {!isReception && (
        <div className="tabs" role="tablist" aria-label="Patient file">
          {[['visits', 'Visits'], ['payments', 'Payments']].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === 'payments' ? (
        <Payments patientId={patientId} />
      ) : (
      <>
      <Alert>{error}</Alert>
      {!data && !error ? (
        <Loading />
      ) : items.length === 0 && !error ? (
        <Empty icon="file" title="No visits on record yet">
          Notes appear here after a doctor completes a visit.
        </Empty>
      ) : (
        <ol className="timeline">
          {items.map((r) => (
            <li key={r._id} className={r.isCorrection ? 'is-correction' : ''}>
              <span className="tl-dot" aria-hidden="true">
                <Icon name={r.isCorrection ? 'edit' : 'stethoscope'} size={16} />
              </span>
              <div className="card tl-card">
                <div className="tl-meta">
                  <span>{formatDate(r.createdAt)}</span>
                  {r.isCorrection && <span className="badge amber">Correction</span>}
                  {correctedIds.has(r._id) && <span className="badge grey">Corrected later</span>}
                </div>
                <h3>{r.diagnosis}</h3>
                <span className="muted">
                  {r.doctor.name} · {r.doctor.specialty}
                </span>
                {r.isCorrection && r.correctionReason && <p className="correction-note">Reason: {r.correctionReason}</p>}
                {r.symptoms && (
                  <p>
                    <b>Symptoms:</b> {r.symptoms}
                  </p>
                )}
                {r.prescription && (
                  <div className="rx">
                    <Icon name="pill" size={16} />
                    <span>{r.prescription}</span>
                  </div>
                )}
                <div className="tl-foot">
                  {r.followUpDate && (
                    <span className="badge blue">Follow-up: {formatDay(r.followUpDate.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  )}
                  {user.role === 'DOCTOR' && r.doctor._id === user.id && (
                    <button className="btn small ghost" onClick={() => setCorrecting(r)}>
                      <Icon name="edit" size={14} /> Add correction
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      </>
      )}

      {correcting && (
        <NotesModal
          correcting={correcting}
          onClose={() => setCorrecting(null)}
          onSaved={() => {
            toast('Correction added. The original note is kept underneath.')
            setCorrecting(null)
            reload()
          }}
        />
      )}
    </section>
  )
}
