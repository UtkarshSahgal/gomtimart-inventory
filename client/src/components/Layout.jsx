import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/AuthContext'

const LINKS = [
  { to: '/inventory', label: 'Inventory' },
  { to: '/orders', label: 'Orders' },
  { to: '/transfers', label: 'Transfers' },
  { to: '/low-stock', label: 'Low stock' },
  { to: '/ledger', label: 'Ledger' },
]

const ROLE_LABEL = {
  ADMIN: 'Admin',
  STORE_MANAGER: 'Store manager',
  ORDER_DESK: 'Order desk',
  AUDITOR: 'Auditor (read-only)',
}

export default function Layout() {
  const { user, logout } = useAuth()
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="28" height="28" />
          <span>GomtiMart</span>
        </div>
        <nav aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="who">
          <span>
            {user.name}
            <small>
              {ROLE_LABEL[user.role]}
              {user.locationCode ? ` · ${user.locationCode}` : ''}
            </small>
          </span>
          <button className="btn ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
