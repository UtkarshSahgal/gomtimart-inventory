import { useState } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { Alert } from '../components/ui'

const DEMO_USERS = [
  ['Admin', 'admin@gomtimart.test'],
  ['Store manager (Gomti Nagar)', 'manager.gomtinagar@gomtimart.test'],
  ['Order desk', 'orderdesk@gomtimart.test'],
  ['Auditor', 'auditor@gomtimart.test'],
]

export default function Login() {
  const { user, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/inventory" replace />

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(email, password)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <form className="card login" onSubmit={submit}>
        <div className="brand big">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          <div>
            <h1>GomtiMart Inventory</h1>
            <p className="muted">Godown and store stock, orders and transfers</p>
          </div>
        </div>
        <Alert>{error}</Alert>
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button className="btn primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <details className="demo-users">
          <summary>Demo accounts</summary>
          <ul>
            {DEMO_USERS.map(([label, mail]) => (
              <li key={mail}>
                <button type="button" className="link" onClick={() => setEmail(mail)}>
                  {label}
                </button>
                <code>{mail}</code>
              </li>
            ))}
          </ul>
          <p className="muted">The password is in the project README.</p>
        </details>
      </form>
    </div>
  )
}
