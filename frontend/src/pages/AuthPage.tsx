import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../api'
import type { User } from '../types'

type Props = {
  onAuth: (user: User) => void
}

export function AuthPage({ onAuth }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const body =
        mode === 'login'
          ? { email, password }
          : { email, password, display_name: displayName }
      const user = await api<User>(path, { method: 'POST', body: JSON.stringify(body) })
      onAuth(user)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не получилось войти')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Личный кабинет</p>
        <h1>{mode === 'login' ? 'Вход' : 'Регистрация'}</h1>
        <p className="lead">Привычки, календарь, развлечения и новости собираются вокруг вашего профиля.</p>
        <form onSubmit={handleSubmit} className="stack">
          {mode === 'register' && (
            <label>
              Имя
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
            </label>
          )}
          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>
            Пароль
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={pending}>
            {pending ? 'Отправляем...' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>
        <button
          type="button"
          className="linkish"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
        >
          {mode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
        </button>
      </section>
    </main>
  )
}
