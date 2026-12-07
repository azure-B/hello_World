import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom'
import HomePage from './pages/HomePage'
import Layout from './components/layout/Layout'
import { ScheduleProvider } from './components/schedule/ScheduleContext'
import { ensureDemoSession } from './utils/demoSession'
import './styles/global.css'

const SchedulePage = lazy(() => import('./pages/SchedulePage'))
const MlAucPage = lazy(() => import('./pages/MlAucPage'))

function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/dashboard" element={<HomePage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/schedule/:view" element={<SchedulePage />} />
        <Route path="/ml" element={<Navigate to="/ml/auc" replace />} />
        <Route path="/ml/auc" element={<MlAucPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  const [sessionReady, setSessionReady] = useState(false)

  useEffect(() => {
    let ignore = false
    ensureDemoSession()
      .catch(() => {})
      .finally(() => {
        if (!ignore) setSessionReady(true)
      })
    return () => { ignore = true }
  }, [])

  if (!sessionReady) {
    return <div className="app-boot" aria-busy="true" style={{ minHeight: '40vh' }} />
  }

  return (
    <BrowserRouter>
      <ScheduleProvider>
        <Suspense fallback={<div className="app-boot" aria-busy="true" style={{ minHeight: '40vh' }} />}>
          <AppRoutes />
        </Suspense>
      </ScheduleProvider>
    </BrowserRouter>
  )
}
