import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { ToastProvider } from './components/Toast'
import Layout from './components/Layout'
import Login from './pages/Login'
import Start from './pages/Start'
import Book from './pages/Book'
import Appointments from './pages/Appointments'
import { PatientList, PatientRecords } from './pages/Records'
import Profile from './pages/Profile'

function RequireLogin() {
  const { user, loading } = useAuth()
  if (loading) return <p className="muted center pad">Loading…</p>
  return user ? <Layout /> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<RequireLogin />}>
              <Route path="/start" element={<Start />} />
              <Route path="/book" element={<Book />} />
              <Route path="/appointments" element={<Appointments />} />
              <Route path="/records" element={<PatientList />} />
              <Route path="/records/:patientId" element={<PatientRecords />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="*" element={<Navigate to="/start" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}
