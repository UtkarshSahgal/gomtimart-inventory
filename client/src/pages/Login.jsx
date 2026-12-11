import { useState } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { DEMO_ACCOUNTS } from '../auth/demo'
import { Alert } from '../components/ui'
import Icon from '../components/Icon'

const POINTS = [
  'One central godown supplies three city stores.',
  'Placing an order holds stock, so two customers can never buy the same last item.',
  'Every stock change is written to a history that can never be edited.',
]

export default function Login() {
  const { user, login, loginDemo } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/start" replace />

  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <section className="login-intro">
        <div className="brand big">
          <img src="/favicon.svg" alt="" width="44" height="44" />
          <span>GomtiMart Inventory</span>
        </div>
        <h1>Know what is on every shelf, in every store.</h1>
        <p className="lead">A stock and order system for a grocery chain in Lucknow.</p>
        <ul className="points">
          {POINTS.map((p) => (
            <li key={p}>
              <Icon name="check" size={18} />
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="card login" aria-labelledby="try-it">
        <h2 id="try-it">Try it now</h2>
        <p className="muted">No sign-up. You start as the Admin and can switch roles any time from the top bar.</p>
        <Alert>{error}</Alert>
        <button className="btn primary big" disabled={busy} onClick={() => run(() => loginDemo(DEMO_ACCOUNTS[0].email))}>
          {busy ? 'Opening…' : 'Open demo'}
          <Icon name="arrow" />
        </button>

        <details className="account-login">
          <summary>Sign in with an account</summary>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => login(email, password))
            }}
          >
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
            <button className="btn" disabled={busy}>
              Sign in
            </button>
          </form>
        </details>
      </section>
    </div>
  )
}
