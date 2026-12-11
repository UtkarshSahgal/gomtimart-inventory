import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import Start from './pages/Start'
import Inventory from './pages/Inventory'
import Orders from './pages/Orders'
import Transfers from './pages/Transfers'
import LowStock from './pages/LowStock'
import Ledger from './pages/Ledger'

function RequireLogin() {
  const { user, loading } = useAuth()
  if (loading) return <p className="muted center pad">Loading…</p>
  return user ? <Layout /> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireLogin />}>
            <Route path="/start" element={<Start />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/transfers" element={<Transfers />} />
            <Route path="/low-stock" element={<LowStock />} />
            <Route path="/ledger" element={<Ledger />} />
            <Route path="*" element={<Navigate to="/start" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
