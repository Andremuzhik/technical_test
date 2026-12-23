import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api, ApiError } from '../api'
import {
  CalendarIcon,
  DiceFace,
  InkPill,
  LeafIcon,
  NewsIcon,
  ProfileAvatar,
  ProfileIcon,
  TuneIcon,
} from '../components/PlannerIcons'
import { formatMarkCount, formatRuDate, localToday, monthMatrix } from '../dates'
import {
  INTEREST_OPTIONS,
  type Adaptation,
  type Entertainment,
  type Habit,
  type NewsFeed,
  type Profile,
  type User,
} from '../types'

type Props = {
  user: User
  onLogout: () => void
}

const WEEKDAYS = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС']
const FOLD_MS = 400

function Fold({
  open,
  id,
  className,
  onClosed,
  onOpened,
  children,
}: {
  open: boolean
  id?: string
  className?: string
  onClosed?: () => void
  onOpened?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onClosedRef = useRef(onClosed)
  const onOpenedRef = useRef(onOpened)
  const ready = useRef(false)

  useEffect(() => {
    onClosedRef.current = onClosed
    onOpenedRef.current = onOpened
  }, [onClosed, onOpened])

  useEffect(() => {
    const node = ref.current
    if (!node) return

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      node.style.height = open ? 'auto' : '0px'
      if (!ready.current) {
        ready.current = true
        return
      }
      if (open) onOpenedRef.current?.()
      else onClosedRef.current?.()
    }

    if (reduce) {
      finish()
      return
    }

    const start = node.getBoundingClientRect().height
    node.style.height = `${start}px`
    const target = open ? node.scrollHeight : 0
    const frame = window.requestAnimationFrame(() => {
      node.style.height = `${target}px`
    })
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== node || event.propertyName !== 'height') return
      finish()
    }
    node.addEventListener('transitionend', onEnd)
    const timer = window.setTimeout(finish, FOLD_MS + 50)

    return () => {
      window.cancelAnimationFrame(frame)
      node.removeEventListener('transitionend', onEnd)
      window.clearTimeout(timer)
    }
  }, [open])

  return (
    <div
      id={id}
      ref={ref}
      className={className}
      style={{ overflow: 'hidden' }}
      aria-hidden={!open}
      inert={!open}
    >
      {children}
    </div>
  )
}

function formatAge(age: number): string {
  const mod10 = age % 10
  const mod100 = age % 100
  if (mod10 === 1 && mod100 !== 11) return `${age} год`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${age} года`
  return `${age} лет`
}

export function DashboardPage({ user, onLogout }: Props) {
  const today = localToday()
  const [selectedDate, setSelectedDate] = useState(today)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [habits, setHabits] = useState<Habit[]>([])
  const [entertainment, setEntertainment] = useState<Entertainment | null>(null)
  const [news, setNews] = useState<NewsFeed | null>(null)
  const [adaptation, setAdaptation] = useState<Adaptation | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const [activeHabitId, setActiveHabitId] = useState<number | null>(null)
  const [activeHabitTitle, setActiveHabitTitle] = useState('')
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false)
  const [habitTitle, setHabitTitle] = useState('')
  const [profileEditing, setProfileEditing] = useState(false)
  const [profileExpanded, setProfileExpanded] = useState(false)
  const [habitsFill, setHabitsFill] = useState(true)
  const [diceTick, setDiceTick] = useState(0)
  const [tarotTick, setTarotTick] = useState(0)
  const [tarotReveal, setTarotReveal] = useState(false)
  const [diceDrop, setDiceDrop] = useState(false)
  const dicePanelRef = useRef<HTMLElement>(null)
  const [habitCheckAnimId, setHabitCheckAnimId] = useState<number | null>(null)
  const [newsPulse, setNewsPulse] = useState<{
    url: string
    signal: 'interesting' | 'not_interesting'
  } | null>(null)
  const [profileForm, setProfileForm] = useState({
    display_name: user.display_name,
    birth_date: '',
    interests: [] as string[],
  })
  const [status, setStatus] = useState({
    profile: 'loading',
    habits: 'loading',
    entertainment: 'loading',
    news: 'loading',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const profileFormReady = useRef(false)
  const habitsTileRef = useRef<HTMLElement>(null)
  const profileEditingRef = useRef(profileEditing)

  const monthLabel = useMemo(() => {
    const [year, month] = selectedDate.split('-').map(Number)
    const label = new Date(year, month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    return label.replace(' г.', '').replace(/^./, (letter) => letter.toUpperCase())
  }, [selectedDate])

  async function loadAll(date = selectedDate) {
    setStatus({ profile: 'loading', habits: 'loading', entertainment: 'loading', news: 'loading' })
    setErrors({})
    setHabitCheckAnimId(null)
    setNewsPulse(null)
    setTarotReveal(false)
    setDiceDrop(false)

    try {
      const nextProfile = await api<Profile>(`/api/profile?today=${today}`)
      setProfile(nextProfile)
      if (!profileFormReady.current) {
        setProfileForm({
          display_name: nextProfile.display_name,
          birth_date: nextProfile.birth_date ?? '',
          interests: nextProfile.interests,
        })
        profileFormReady.current = true
      }
      setStatus((current) => ({ ...current, profile: 'ready' }))
    } catch (error) {
      setStatus((current) => ({ ...current, profile: 'error' }))
      setErrors((current) => ({
        ...current,
        profile: error instanceof ApiError ? error.message : 'Профиль недоступен',
      }))
    }

    try {
      const nextHabits = await api<Habit[]>(`/api/habits?date=${date}&today=${today}`)
      setHabits(nextHabits)
      setStatus((current) => ({ ...current, habits: nextHabits.length ? 'ready' : 'empty' }))
    } catch (error) {
      setStatus((current) => ({ ...current, habits: 'error' }))
      setErrors((current) => ({
        ...current,
        habits: error instanceof ApiError ? error.message : 'Привычки недоступны',
      }))
    }

    try {
      const nextEntertainment = await api<Entertainment>(`/api/entertainment?date=${date}&today=${today}`)
      setEntertainment(nextEntertainment)
      setStatus((current) => ({ ...current, entertainment: 'ready' }))
    } catch (error) {
      setEntertainment(null)
      setStatus((current) => ({ ...current, entertainment: 'error' }))
      setErrors((current) => ({
        ...current,
        entertainment: error instanceof ApiError ? error.message : 'Развлечения недоступны',
      }))
    }

    try {
      const nextNews = await api<NewsFeed>(`/api/news?today=${today}`)
      setNews(nextNews)
      setStatus((current) => ({ ...current, news: nextNews.items.length ? 'ready' : 'empty' }))
    } catch (error) {
      setNews(null)
      setStatus((current) => ({ ...current, news: 'error' }))
      setErrors((current) => ({
        ...current,
        news: error instanceof ApiError ? error.message : 'Источник новостей недоступен',
      }))
    }

    try {
      setAdaptation(await api<Adaptation>('/api/adaptation'))
    } catch {
      setAdaptation(null)
    }
  }

  useEffect(() => {
    void loadAll(selectedDate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate])

  async function saveProfile(event: FormEvent) {
    event.preventDefault()
    try {
      const saved = await api<Profile>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ ...profileForm, today }),
      })
      setProfile(saved)
      setProfileForm({
        display_name: saved.display_name,
        birth_date: saved.birth_date ?? '',
        interests: saved.interests,
      })
      closeSettings()
      await loadAll(selectedDate)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        profile: error instanceof ApiError ? error.message : 'Не удалось сохранить профиль',
      }))
    }
  }

  function actionError(error: unknown, fallback: string) {
    return error instanceof ApiError ? error.message : fallback
  }

  async function toggleAvatar() {
    const nextAvatar = avatarVariant === 'male' ? 'female' : 'male'
    const previous = profile
    setProfile((current) => (current ? { ...current, avatar: nextAvatar } : current))
    try {
      const saved = await api<Profile>('/api/profile/avatar', {
        method: 'PATCH',
        body: JSON.stringify({ avatar: nextAvatar, today }),
      })
      setProfile(saved)
    } catch (error) {
      setProfile(previous)
      setErrors((current) => ({
        ...current,
        profile: actionError(error, 'Не удалось сменить аватар'),
      }))
    }
  }

  async function addHabit(event: FormEvent) {
    event.preventDefault()
    try {
      await api('/api/habits', { method: 'POST', body: JSON.stringify({ title: habitTitle }) })
      setHabitTitle('')
      await loadAll(selectedDate)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        habits: actionError(error, 'Не удалось добавить привычку'),
      }))
    }
  }

  async function toggleHabit(habit: Habit) {
    try {
      await api(`/api/habits/${habit.id}/completions`, {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate, today, done: !habit.done }),
      })
      await loadAll(selectedDate)
      if (!habit.done) {
        setHabitCheckAnimId(habit.id)
      }
      if (activeHabitId === habit.id) {
        await openHistory(habit.id)
      }
    } catch (error) {
      setErrors((current) => ({
        ...current,
        habits: actionError(error, 'Не удалось сохранить отметку'),
      }))
    }
  }

  async function openHistory(habitId: number) {
    try {
      const payload = await api<{ title: string; dates: string[] }>(`/api/habits/${habitId}/history`)
      setActiveHabitId(habitId)
      setActiveHabitTitle(payload.title)
      setHistory(payload.dates)
      if (activeHabitId !== habitId) {
        setHistoryDialogOpen(false)
      }
    } catch (error) {
      setErrors((current) => ({
        ...current,
        habits: actionError(error, 'Не удалось загрузить историю'),
      }))
    }
  }

  function closeHistory() {
    setActiveHabitId(null)
    setActiveHabitTitle('')
    setHistory([])
    setHistoryDialogOpen(false)
  }

  async function deleteHabit(habit: Habit) {
    try {
      await api(`/api/habits/${habit.id}`, { method: 'DELETE' })
      if (activeHabitId === habit.id) {
        closeHistory()
      }
      await loadAll(selectedDate)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        habits: actionError(error, 'Не удалось удалить привычку'),
      }))
    }
  }

  async function drawTarot() {
    try {
      const payload = await api<{ card: Entertainment['tarot'] }>('/api/entertainment/tarot', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate, today }),
      })
      setEntertainment((current) => (current ? { ...current, tarot: payload.card } : current))
      setTarotTick((current) => current + 1)
      setTarotReveal(true)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        entertainment: actionError(error, 'Не удалось вытянуть карту'),
      }))
    }
  }

  async function rollDice() {
    try {
      const payload = await api<{ value: number }>('/api/entertainment/dice', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate, today }),
      })
      setEntertainment((current) => (current ? { ...current, dice: payload.value } : current))
      setDiceTick((current) => current + 1)
      setDiceDrop(true)
      window.setTimeout(() => {
        if (typeof dicePanelRef.current?.scrollIntoView === 'function') {
          dicePanelRef.current.scrollIntoView({ block: 'end', behavior: 'smooth' })
        }
      }, 0)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        entertainment: actionError(error, 'Не удалось бросить кубик'),
      }))
    }
  }

  async function sendFeedback(url: string, signal: 'interesting' | 'not_interesting') {
    try {
      await api('/api/news/feedback', {
        method: 'POST',
        body: JSON.stringify({ item_key: url, signal }),
      })
      await loadAll(selectedDate)
      setNewsPulse({ url, signal })
    } catch (error) {
      setErrors((current) => ({
        ...current,
        news: actionError(error, 'Не удалось сохранить отзыв'),
      }))
    }
  }

  async function resetAdaptation() {
    try {
      await api('/api/adaptation/reset', { method: 'POST' })
      await loadAll(selectedDate)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        adaptation: actionError(error, 'Не удалось сбросить адаптацию'),
      }))
    }
  }

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' })
      onLogout()
    } catch (error) {
      setErrors((current) => ({
        ...current,
        session: actionError(error, 'Не удалось выйти'),
      }))
    }
  }

  const [year, month] = selectedDate.split('-').map(Number)
  const days = monthMatrix(year, month - 1)

  const displayName = profile?.display_name ?? user.display_name
  const avatarVariant = profile?.avatar === 'male' ? 'male' : 'female'
  const weekdayLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString('ru-RU', { weekday: 'long' })

  useEffect(() => {
    profileEditingRef.current = profileEditing
  }, [profileEditing])

  function collapseHabitsTile() {
    const tile = habitsTileRef.current
    if (!tile) {
      setHabitsFill(false)
      return
    }

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const start = tile.getBoundingClientRect().height
    setHabitsFill(false)
    if (reduce) {
      tile.style.height = ''
      return
    }

    tile.style.height = `${start}px`
    window.requestAnimationFrame(() => {
      const header = tile.querySelector('h2')
      const styles = window.getComputedStyle(tile)
      const end =
        (header?.getBoundingClientRect().height ?? 0) +
        Number.parseFloat(styles.paddingTop) +
        Number.parseFloat(styles.paddingBottom)
      tile.style.height = `${end}px`
    })
  }

  function openSettings() {
    setProfileExpanded(true)
    collapseHabitsTile()
    setProfileEditing(true)
  }

  function closeSettings() {
    const tile = habitsTileRef.current
    if (tile) tile.style.height = ''
    setProfileEditing(false)
  }

  function fillHabitsTile() {
    const tile = habitsTileRef.current
    if (!tile) {
      setHabitsFill(true)
      return
    }

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (reduce) {
      tile.style.height = ''
      tile.style.flex = ''
      setHabitsFill(true)
      return
    }

    const start = tile.getBoundingClientRect().height
    tile.style.flex = '1 1 auto'
    const end = tile.getBoundingClientRect().height
    tile.style.flex = ''
    tile.style.height = `${start}px`
    window.requestAnimationFrame(() => {
      tile.style.height = `${end}px`
    })
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      if (profileEditingRef.current) {
        tile.style.height = ''
        tile.style.flex = ''
        return
      }
      tile.style.flex = '1 1 auto'
      tile.style.height = ''
      setHabitsFill(true)
      window.requestAnimationFrame(() => {
        tile.style.flex = ''
      })
    }
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== tile || event.propertyName !== 'height') return
      tile.removeEventListener('transitionend', onEnd)
      finish()
    }
    tile.addEventListener('transitionend', onEnd)
    window.setTimeout(finish, FOLD_MS + 50)
  }

  function shiftMonth(delta: number) {
    const [year, month, day] = selectedDate.split('-').map(Number)
    const next = new Date(year, month - 1 + delta, 1)
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
    const nextDay = Math.min(day, lastDay)
    const monthValue = String(next.getMonth() + 1).padStart(2, '0')
    selectDate(`${next.getFullYear()}-${monthValue}-${String(nextDay).padStart(2, '0')}`)
  }

  function selectDate(day: string) {
    setSelectedDate(day)
    setTarotReveal(false)
    setDiceDrop(false)
    setHabitCheckAnimId(null)
    setNewsPulse(null)
  }

  return (
    <div className="desk">
      <div className="dashboard planner-book">
        <div className="bookmark" aria-hidden="true" />
        <header className="topbar">
          <div className="topbar-spacer" />
          <h1>
            Личный календарь и новости <span className="title-heart">♡</span>
          </h1>
          <div className="topbar-actions">
            <span>{displayName}</span>
            <button type="button" className="ghost" onClick={() => void logout()}>
              Выйти
            </button>
          </div>
        </header>

        {errors.session && <p className="error">{errors.session}</p>}

        <section className="planner">
          <div className="planner-left">
            <article className={profileExpanded ? 'tile profile-tile editing' : 'tile profile-tile'}>
              <h2>
                <ProfileIcon className="tile-icon" />
                Профиль
              </h2>
              {status.profile === 'loading' && <p>Загружаем профиль...</p>}
              {errors.profile && <p className="error">{errors.profile}</p>}
              <div className="profile-summary">
                <button
                  type="button"
                  className="avatar"
                  aria-label="Сменить аватар"
                  onClick={() => void toggleAvatar()}
                >
                  <ProfileAvatar variant={avatarVariant} />
                </button>
                <div>
                  <p className="profile-name">{displayName}</p>
                  <p className="meta">Планирую день</p>
                  <p className="meta">
                    {profile?.age != null ? formatAge(profile.age) : 'Возраст появится после даты рождения'}
                    {profile?.zodiac ? ` · ${profile.zodiac}` : ''}
                  </p>
                </div>
              </div>
              {entertainment?.affirmation && (
                <p className="profile-note">
                  {entertainment.affirmation}
                  <span aria-hidden="true">♡</span>
                </p>
              )}
              <button
                type="button"
                className="settings-toggle"
                aria-expanded={profileEditing}
                aria-controls="profile-settings"
                onClick={() => (profileEditing ? closeSettings() : openSettings())}
              >
                {profileEditing ? 'Скрыть настройки' : 'Настройки'}
              </button>
              <Fold
                id="profile-settings"
                open={profileEditing}
                className="profile-sheet"
                onClosed={() => setProfileExpanded(false)}
              >
              <form className="stack profile-form" onSubmit={(event) => void saveProfile(event)}>
                <label>
                  Имя
                  <input
                    value={profileForm.display_name}
                    onChange={(event) => setProfileForm({ ...profileForm, display_name: event.target.value })}
                  />
                </label>
                <label>
                  Дата рождения
                  <input
                    type="date"
                    value={profileForm.birth_date}
                    onChange={(event) => setProfileForm({ ...profileForm, birth_date: event.target.value })}
                    required
                  />
                </label>
                <fieldset>
                  <legend>Интересы</legend>
                  <div className="interest-list">
                    {INTEREST_OPTIONS.map((interest) => {
                      const checked = profileForm.interests.includes(interest)
                      return (
                        <label key={interest}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? profileForm.interests.filter((item) => item !== interest)
                                : [...profileForm.interests, interest]
                              setProfileForm({ ...profileForm, interests: next })
                            }}
                          />
                          {interest}
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
                <button type="submit" className="settings-toggle">
                  Сохранить
                </button>
              </form>
              </Fold>
            </article>

            <article
              ref={habitsTileRef}
              className={[
                'tile habits-tile',
                profileEditing ? 'collapsed' : '',
                habitsFill ? '' : 'settling',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <h2>
                <LeafIcon className="tile-icon" />
                {profileEditing ? (
                  <button type="button" className="habits-toggle" onClick={closeSettings}>
                    Привычки
                  </button>
                ) : (
                  'Привычки'
                )}
              </h2>
              <Fold
                open={!profileEditing}
                className="habits-sheet"
                onOpened={fillHabitsTile}
              >
              {status.habits === 'loading' && <p>Загружаем привычки...</p>}
              {errors.habits && <p className="error">{errors.habits}</p>}
              {status.habits === 'empty' && <p>Пока нет привычек</p>}
              <ul className="habit-list">
                {habits.map((habit) => (
                  <li key={habit.id}>
                    <div className="habit-row">
                      <label>
                        <input
                          type="checkbox"
                          checked={habit.done}
                          disabled={selectedDate > today}
                          className={habitCheckAnimId === habit.id ? 'habit-just-checked' : undefined}
                          onChange={() => void toggleHabit(habit)}
                        />
                        {habit.title}
                      </label>
                      <div className="habit-actions">
                        <button type="button" className="ghost" onClick={() => void openHistory(habit.id)}>
                          История
                        </button>
                        <button type="button" className="ghost" onClick={() => void deleteHabit(habit)}>
                          Удалить
                        </button>
                      </div>
                    </div>
                    {activeHabitId === habit.id && (
                      <div className="habit-history">
                        <div className="habit-history-header">
                          <p>История: {activeHabitTitle}</p>
                          <button type="button" className="ghost" onClick={closeHistory}>
                            Закрыть
                          </button>
                        </div>
                        {history.length ? (
                          <>
                            <p className="hint">
                              {formatMarkCount(history.length)}, последняя {formatRuDate(history[0])}
                            </p>
                            <button type="button" className="ghost" onClick={() => setHistoryDialogOpen(true)}>
                              Все даты
                            </button>
                          </>
                        ) : (
                          <p className="hint">пока нет отметок</p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <form className="habit-add" onSubmit={(event) => void addHabit(event)}>
                <input
                  value={habitTitle}
                  onChange={(event) => setHabitTitle(event.target.value)}
                  placeholder="Новая привычка"
                  required
                />
                <button type="submit" className="habit-add-submit">
                  <span className="habit-add-plus" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M11.1 3.1c1.8 5.2-1.3 10.1.8 17.5" />
                      <path d="M3.2 13.6c4.8-2.6 10.4 1.8 17.6-1.4" />
                    </svg>
                  </span>
                  Добавить привычку
                </button>
              </form>
              </Fold>
            </article>
          </div>

          <div className="planner-center">
          <article className="tile calendar-tile">
            <div className="calendar-card">
              <h2>
                <CalendarIcon className="tile-icon" />
                Календарь
              </h2>
              <div className="month-nav">
                <button type="button" className="ghost" onClick={() => shiftMonth(-1)} aria-label="Предыдущий месяц">
                  ‹
                </button>
                <p className="month-label">{monthLabel}</p>
                <button type="button" className="ghost" onClick={() => shiftMonth(1)} aria-label="Следующий месяц">
                  ›
                </button>
              </div>
              <div className="calendar">
                {WEEKDAYS.map((day, index) => (
                  <span key={day} className={index >= 5 ? 'weekday weekend' : 'weekday'}>
                    {day}
                  </span>
                ))}
                {days.map((day, index) => {
                  const weekend = index % 7 >= 5
                  if (!day) {
                    return <span key={`empty-${index}`} className={weekend ? 'weekend' : undefined} />
                  }

                  const selected = day === selectedDate
                  const className = ['day', selected ? 'selected' : '', weekend ? 'weekend' : '']
                    .filter(Boolean)
                    .join(' ')

                  return (
                    <button
                      key={day}
                      type="button"
                      className={className}
                      onClick={() => selectDate(day)}
                    >
                      {selected ? (
                        <span className="day-mark">
                          <svg className="day-mark-blob" viewBox="0 0 40 40" aria-hidden="true">
                            <path d="M18.8 3.1c6.4-1.8 13.4 1.4 16.1 7.2 2.8 5.9 1.6 13.4-3.1 17.6-4.6 4.1-11.8 5.2-17.4 2.6C8.6 27.8 4.4 22.4 3.7 16.4 3 10.2 6.6 4.8 12.2 3.6c2.1-.5 4.4-.7 6.6-.5z" />
                          </svg>
                          <span className="day-num">{Number(day.slice(-2))}</span>
                          <span className="day-heart" aria-hidden="true">
                            <svg viewBox="0 0 16 16">
                              <path d="M8 13.6S1.8 9.8 1.8 5.9A3.1 3.1 0 0 1 8 4.2a3.1 3.1 0 0 1 6.2 1.7c0 3.9-6.2 7.7-6.2 7.7z" />
                            </svg>
                          </span>
                        </span>
                      ) : (
                        <span>{Number(day.slice(-2))}</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="day-panel">
              <p className="day-panel-date">
                {formatRuDate(selectedDate)} · {weekdayLabel}
              </p>
              <div className="ink-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <p className="hint">Отметки привычек относятся именно к этому дню.</p>
              <p className="day-panel-count">
                Отмечено {habits.filter((habit) => habit.done).length} из {habits.length}
              </p>
            </div>
          </article>

            <article className="tile news-tile">
              <h2>
                <NewsIcon className="tile-icon" />
                Новости
              </h2>
              {status.news === 'loading' && <p>Загружаем новости...</p>}
              {errors.news && <p className="error">{errors.news}</p>}
              {status.news === 'empty' && <p>Пока нет новостей</p>}
              {news && news.items.length > 0 && (
                <>
                  <p className="hint">
                    {news.influences.interests.length
                      ? `На порядок влияют интересы: ${news.influences.interests.join(', ')}.`
                      : 'На порядок влияют интересы.'}{' '}
                    Отзывов: {news.influences.feedback_count}.
                  </p>
                  <div className="news-scroll">
                    <ul className="news-list">
                      {news.items.map((item) => (
                        <li key={item.url}>
                          <a href={item.url} target="_blank" rel="noreferrer">
                            {item.title}
                          </a>
                          <div className="ink-dots" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </div>
                          <p className="meta">{item.source}</p>
                          <p className="reasons">{item.reasons.join(' · ')}</p>
                          <div className="actions news-actions">
                            <button
                              type="button"
                              className={
                                [
                                  'ink-btn',
                                  item.feedback === 'interesting' ? 'news-marked' : '',
                                  newsPulse?.url === item.url && newsPulse.signal === 'interesting'
                                    ? 'news-pulse'
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' ')
                              }
                              aria-pressed={item.feedback === 'interesting'}
                              onClick={() => void sendFeedback(item.url, 'interesting')}
                            >
                              <InkPill variant="fill" />
                              <span>Интересно</span>
                            </button>
                            <button
                              type="button"
                              className={[
                                'ink-btn ghost news-secondary',
                                item.feedback === 'not_interesting' ? 'news-marked-secondary' : '',
                                newsPulse?.url === item.url && newsPulse.signal === 'not_interesting'
                                  ? 'news-pulse'
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              aria-pressed={item.feedback === 'not_interesting'}
                              onClick={() => void sendFeedback(item.url, 'not_interesting')}
                            >
                              <InkPill variant="outline" />
                              <span>Не интересно</span>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </article>
          </div>

          <div className="planner-right">
            <article className="tile entertainment-tile">
              <h2>Развлечения</h2>
              {status.entertainment === 'loading' && <p>Загружаем...</p>}
              {errors.entertainment && <p className="error">{errors.entertainment}</p>}
              {entertainment && (
                <>
                  <p className="disclaimer">{entertainment.disclaimer}</p>
                  <ul className="note-list">
                    <li className="play-row">
                      <div>
                        <strong>Установка дня</strong>
                        <span>{entertainment.affirmation}</span>
                      </div>
                    </li>
                    <li className="play-row">
                      <div>
                        <strong>Гороскоп · {entertainment.zodiac}</strong>
                        <span>{entertainment.horoscope}</span>
                      </div>
                    </li>
                    <li className="play-row">
                      <section className="play-panel">
                        <h3>Карта дня</h3>
                        <button type="button" className="play-submit" onClick={() => void drawTarot()}>
                          Вытянуть карту
                          <svg className="play-submit-line" viewBox="0 0 120 8" aria-hidden="true">
                            <path d="M2.1 5.6c11.8-3.4 21.6 2.2 35.4-.4 13.6-2.6 25.2 2.8 39.4.1 13.2-2.5 25.8 2.4 40.8-.8" />
                          </svg>
                        </button>
                        {entertainment.tarot && (
                          <p
                            key={tarotTick || entertainment.tarot.id}
                            className={tarotReveal ? 'tarot-result reveal' : 'tarot-result'}
                          >
                            <strong>{entertainment.tarot.name}</strong>
                            <span>{entertainment.tarot.meaning}</span>
                          </p>
                        )}
                        {entertainment.tarot && (
                          <div className="tarot-dots" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </div>
                        )}
                        <p className="hint">{entertainment.rules.tarot}</p>
                      </section>
                    </li>
                    <li className="play-row">
                      <section className="play-panel" ref={dicePanelRef}>
                        <h3>Кубик</h3>
                        <button type="button" className="play-submit" onClick={() => void rollDice()}>
                          Бросить кубик
                          <svg className="play-submit-line" viewBox="0 0 120 8" aria-hidden="true">
                            <path d="M2.3 4.4c12.4 2.8 22.8-2.1 36.2.5 14.1 2.7 25.6-2.4 39.8.3 12.8 2.4 25.4-1.9 39.4.7" />
                          </svg>
                        </button>
                        {entertainment.dice !== null && (
                          <p
                            key={diceTick || entertainment.dice}
                            className={diceDrop ? 'dice-result dice-drop' : 'dice-result'}
                          >
                            <DiceFace value={entertainment.dice} />
                            <span className="visually-hidden">Выпало {entertainment.dice}</span>
                          </p>
                        )}
                        <p className="hint">{entertainment.rules.dice}</p>
                      </section>
                    </li>
                  </ul>
                </>
              )}
            </article>

            <article className="tile adaptation-tile">
              <h2>
                <TuneIcon className="tile-icon" />
                Адаптация
              </h2>
              {adaptation ? (
                <>
                  <p className="adaptation-label">Интересы</p>
                  <ul>
                    {Object.entries(adaptation.interest_weights).map(([name, weight]) => (
                      <li key={name}>
                        {name}: {weight.toFixed(1)}
                      </li>
                    ))}
                  </ul>
                  <p className="adaptation-label">Источники</p>
                  {Object.keys(adaptation.source_weights).length ? (
                    <ul>
                      {Object.entries(adaptation.source_weights).map(([name, weight]) => (
                        <li key={name}>
                          {name}: {weight.toFixed(1)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="hint">Пока нет отзывов по источникам</p>
                  )}
                  <p>Отзывов сохранено: {adaptation.feedback_count}</p>
                  {errors.adaptation && <p className="error">{errors.adaptation}</p>}
                  <button type="button" className="ink-btn" onClick={() => void resetAdaptation()}>
                    <InkPill variant="fill" />
                    <span>Сбросить адаптацию</span>
                  </button>
                </>
              ) : (
                <p>Параметры адаптации пока недоступны</p>
              )}
            </article>
          </div>
        </section>

      {historyDialogOpen && activeHabitId && (
        <div className="history-dialog-backdrop" onClick={() => setHistoryDialogOpen(false)}>
          <div
            className="history-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="habit-history-header">
              <h2 id="history-dialog-title">Все даты: {activeHabitTitle}</h2>
              <button type="button" className="ghost" onClick={() => setHistoryDialogOpen(false)}>
                Закрыть
              </button>
            </div>
            <ul className="habit-history-dates">
              {history.map((date) => (
                <li key={date}>{formatRuDate(date)}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      </div>
    </div>
  )
}
