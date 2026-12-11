import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { DEMO_ACCOUNTS, demoAccount } from '../auth/demo'
import Icon from './Icon'
import HelpChat from '../help/HelpChat'

const LINKS = [
  { to: '/start', label: 'Start here', icon: 'start' },
  { to: '/inventory', label: 'Stock', icon: 'stock' },
  { to: '/orders', label: 'Orders', icon: 'orders' },
  { to: '/transfers', label: 'Transfers', icon: 'transfers' },
  { to: '/low-stock', label: 'Reorder list', icon: 'reorder' },
  { to: '/ledger', label: 'Stock history', icon: 'history' },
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
            GomtiMart
            <small>Inventory</small>
          </span>
        </div>
        <nav aria-label="Main">
          {LINKS.map((l) => (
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
