import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { DEMO_ACCOUNTS, demoAccount } from '../auth/demo'
import Icon from './Icon'
import HelpChat from '../help/HelpChat'

// Each role sees only the pages it can use.
const LINKS = [
  { to: '/start', label: 'Start here', icon: 'start', roles: ['RECEPTIONIST', 'DOCTOR', 'PATIENT'] },
  { to: '/book', label: 'Book', icon: 'plus', roles: ['RECEPTIONIST', 'PATIENT'] },
  { to: '/appointments', label: 'Appointments', icon: 'calendar', roles: ['RECEPTIONIST'] },
  { to: '/appointments', label: 'My appointments', icon: 'calendar', roles: ['DOCTOR'] },
  { to: '/appointments', label: 'My bookings', icon: 'calendar', roles: ['PATIENT'] },
  { to: '/records', label: 'My patients', icon: 'users', roles: ['DOCTOR'] },
  { to: '/records', label: 'My records', icon: 'file', roles: ['PATIENT'] },
  { to: '/records', label: 'Patients', icon: 'users', roles: ['RECEPTIONIST'] },
  { to: '/profile', label: 'My profile', icon: 'user', roles: ['RECEPTIONIST', 'DOCTOR', 'PATIENT'] },
]

export default function Layout() {
  const { user, loginDemo, logout } = useAuth()
  const [switching, setSwitching] = useState(false)
  const [error, setError] = useState('')
  const isDemo = Boolean(demoAccount(user.email))

  async function switchTo(email) {
    setSwitching(true)
    setError('')
    try {
      await loginDemo(email)
    } catch (err) {
      setError(`Could not switch: ${err.message}`)
    } finally {
      setSwitching(false)
    }
  }

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="30" height="30" />
          <span>
            Gomti Care
            <small>Clinic</small>
          </span>
        </div>
        <nav aria-label="Main">
          {LINKS.filter((l) => l.roles.includes(user.role)).map((l) => (
            <NavLink key={l.to} to={l.to}>
              <Icon name={l.icon} />
              {l.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="workspace">
        <header className="topbar">
          {isDemo ? (
            <label className="view-as">
              <span>Viewing as</span>
              <select value={user.email} disabled={switching} onChange={(e) => switchTo(e.target.value)}>
                {DEMO_ACCOUNTS.map((a) => (
                  <option key={a.email} value={a.email}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="who">{user.name}</span>
          )}
          {error && (
            <span className="text-red" role="alert">
              {error}
            </span>
          )}
          <button className="btn ghost" onClick={logout}>
            <Icon name="logout" size={16} />
            Log out
          </button>
        </header>
        {/* Keyed by account so filters and forms reset after a role switch. */}
        <main id="main" className="content" key={user.email}>
          <Outlet />
        </main>
      </div>
      <HelpChat />
    </div>
  )
}
