import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { useToast } from '../components/Toast'
import { Alert, Loading, PageHead } from '../components/ui'

const FIELDS = [
  { name: 'name', label: 'Full name', type: 'text', props: { minLength: 2, maxLength: 100, autoComplete: 'name' } },
  { name: 'phone', label: 'Mobile number', type: 'tel', props: { pattern: '[6-9][0-9]{9}', inputMode: 'numeric', autoComplete: 'tel', title: '10-digit mobile number' } },
  { name: 'age', label: 'Age', type: 'number', patientOnly: true, props: { min: 0, max: 120, step: 1 } },
  { name: 'weightKg', label: 'Weight (kg)', type: 'number', patientOnly: true, props: { min: 1, max: 400, step: 0.1 } },
  { name: 'heightCm', label: 'Height (cm)', type: 'number', patientOnly: true, props: { min: 30, max: 260, step: 0.5 } },
]

// Everyone edits name and phone; patients also age, weight and height. The server checks every value again.
export default function Profile() {
  const { user } = useAuth()
  const { data, error } = useApi('/profile')
  const isPatient = user.role === 'PATIENT'

  return (
    <section>
      <PageHead
        title="My profile"
        hint={isPatient ? 'Your details as the clinic and your doctors see them.' : 'Your name and contact number. Email and role are set by the clinic.'}
      />
      <Alert>{error}</Alert>
      {data ? <ProfileForm profile={data.profile} isPatient={isPatient} /> : !error && <Loading rows={2} />}
    </section>
  )
}

function ProfileForm({ profile, isPatient }) {
  const { refresh } = useAuth()
  const toast = useToast()
  const fields = FIELDS.filter((f) => isPatient || !f.patientOnly)
  const [saved, setSaved] = useState(profile)
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((f) => [f.name, profile[f.name] ?? ''])))
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setSaveError('')
    // Only send what changed; numbers as numbers; an emptied optional field is left as it was.
    const changes = {}
    for (const f of fields) {
      const value = form[f.name]
      if (value === '' || String(value) === String(saved[f.name] ?? '')) continue
      changes[f.name] = f.type === 'number' ? Number(value) : String(value).trim()
    }
    try {
      const res = await api('/profile', { method: 'PATCH', body: changes })
      setSaved(res.profile)
      await refresh()
      toast('Profile saved.')
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card profile-form" onSubmit={save}>
      <p className="profile-id">
        <span className="muted">Signed in as</span> {profile.email}
      </p>
      <div className="form-grid">
        {fields.map((f) => (
          <label key={f.name} className="field">
            <span>{f.label}</span>
            <input
              name={f.name}
              type={f.type}
              value={form[f.name]}
              onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
              required={f.name === 'name' || (isPatient && f.name === 'phone')}
              {...f.props}
            />
          </label>
        ))}
      </div>
      <Alert>{saveError}</Alert>
      <button className="btn primary" disabled={saving}>
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
