import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { demoAccount } from '../auth/demo'
import { PageHead } from '../components/ui'
import Icon from '../components/Icon'

const WORDS = [
  ['Slot', 'A 15-minute time with one doctor. Only one patient can have it.'],
  ['Booked → Arrived → Done', 'A booking, then the patient checks in at reception, then the doctor writes notes.'],
  ['Visit notes', "What the doctor found and prescribed. They become the patient's history and are never edited."],
  ['Correction', 'If a note was wrong, the doctor adds a correction on top. The original stays visible.'],
]

// The tour follows one patient through the clinic, switching roles as the story goes.
const STEPS = [
  {
    to: '/book',
    role: 'Receptionist',
    title: 'Book a patient in',
    text: 'Pick a doctor, a day and a free time, then a patient. Taken times are crossed out.',
  },
  {
    to: '/appointments',
    role: 'Receptionist',
    title: 'Check them in',
    text: 'On Appointments press Arrived when the patient walks in. Then switch to the doctor in the top bar.',
  },
  {
    to: '/appointments',
    role: 'Doctor',
    title: 'Write the visit notes',
    text: 'As Dr. Mehra, press Write notes: diagnosis and prescription. That completes the visit.',
  },
  {
    to: '/records',
    role: 'Patient',
    title: 'See the history',
    text: 'Switch to Priya Sharma (the patient). Her records show every past visit, newest first.',
  },
]

export default function Start() {
  const { user } = useAuth()
  const account = demoAccount(user.email)

  return (
    <section>
      <PageHead title="Start here" hint="A two-minute tour. All patients are made up, so try anything." />

      <div className="card intro">
        <p>
          <strong>Gomti Care</strong> is a small clinic in Lucknow with three doctors: a general physician, a children’s
          doctor and a skin specialist. This app replaces the phone and paper register. Patients book a time, the reception
          checks them in, and the doctor writes notes that become the patient’s history.
        </p>
        <p className="muted">
          Two promises: a time can never be booked by two people, and medical notes are private and can never be quietly
          changed.
        </p>
      </div>

      <h2>Follow one patient through the clinic</h2>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <Link to={s.to} className="step card">
              <span className="step-no">{i + 1}</span>
              <span>
                <span className="step-role">As {s.role}</span>
                <strong>{s.title}</strong>
                <span className="muted block">{s.text}</span>
              </span>
              <Icon name="arrow" />
            </Link>
          </li>
        ))}
      </ol>

      <div className="split">
        <div className="card">
          <h2>Words you will see</h2>
          <dl className="glossary">
            {WORDS.map(([word, meaning]) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="card role-card">
          <h2>You are viewing as: {account?.label ?? user.name}</h2>
          <p>{account?.can ?? 'Your role decides which pages and buttons you see.'}</p>
          {account && <p className="muted">Use the &quot;Viewing as&quot; menu at the top to switch role.</p>}
          {user.role === 'RECEPTIONIST' && (
            <Link className="btn small" to="/appointments">
              <Icon name="zap" size={14} /> Try the double-booking test
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
