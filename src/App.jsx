import { Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider, useApp } from './context/AppContext'
import { TutorialProvider } from './context/TutorialContext'
import Layout from './components/Layout'
import { ToastStack } from './components/UI'
import AuthPage from './pages/AuthPage'
import Dashboard from './pages/Dashboard'
import Transactions from './pages/Transactions'
import Accounts from './pages/Accounts'
import Income from './pages/Income'
import Analytics from './pages/Analytics'
import Budgets from './pages/Budgets'
import Savings from './pages/Savings'
import AiChat from './pages/AiChat'
import Coins from './pages/Coins'
import Ads from './pages/Ads'
import Help from './pages/Help'
import Notifications from './pages/Notifications'
import Settings from './pages/Settings'

function Booting() {
  return (
    <div className="boot">
      <span className="spinner" />
      <p className="muted small">Starting FixIt…</p>
    </div>
  )
}

function ProtectedLayout() {
  const { user, booting } = useApp()
  if (booting) return <Booting />
  if (!user) return <Navigate to="/login" replace />
  return <Layout />
}

function AuthRoute() {
  const { user, booting } = useApp()
  if (booting) return <Booting />
  if (user) return <Navigate to="/" replace />
  return <AuthPage />
}

function AppShell() {
  const { toasts } = useApp()
  return (
    <TutorialProvider>
      <Routes>
        <Route path="/login" element={<AuthRoute />} />
        <Route element={<ProtectedLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/income" element={<Income />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/savings" element={<Savings />} />
          <Route path="/ai" element={<AiChat />} />
          <Route path="/coins" element={<Coins />} />
          <Route path="/ads" element={<Ads />} />
          <Route path="/help" element={<Help />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastStack toasts={toasts} />
    </TutorialProvider>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  )
}
