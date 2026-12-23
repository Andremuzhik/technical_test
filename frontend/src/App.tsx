import { useEffect, useState } from 'react'
import { api, ApiError } from './api'
import { AuthPage } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import type { User } from './types'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<User>('/api/auth/me')
      .then(setUser)
      .catch((error: unknown) => {
        if (!(error instanceof ApiError) || error.status !== 401) {
          console.error(error)
        }
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <p className="page-status">Загружаем кабинет...</p>
  }

  if (!user) {
    return <AuthPage onAuth={setUser} />
  }

  return <DashboardPage user={user} onLogout={() => setUser(null)} />
}
