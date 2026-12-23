import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { formatRuDate, localToday } from './dates'

function dayNumber(iso: string) {
  return String(Number(iso.slice(-2)))
}

function monthTitle(iso: string) {
  const [year, month] = iso.split('-').map(Number)
  const label = new Date(year, month - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
  return label.replace(' г.', '').replace(/^./, (letter) => letter.toUpperCase())
}

function shiftMonthIso(iso: string, delta: number) {
  const [year, month, day] = iso.split('-').map(Number)
  const next = new Date(year, month - 1 + delta, 1)
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
  const nextDay = Math.min(day, lastDay)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`
}

function firstWeekdayNumber(iso: string) {
  const [year, month] = iso.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  for (let day = 1; day <= daysInMonth; day += 1) {
    const weekday = new Date(year, month - 1, day).getDay()
    if (weekday !== 0 && weekday !== 6 && String(day) !== dayNumber(iso)) return String(day)
  }
  return '1'
}

function weekendNumbers(iso: string) {
  const [year, month] = iso.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  let saturday = ''
  let sunday = ''
  for (let day = 1; day <= daysInMonth; day += 1) {
    const weekday = new Date(year, month - 1, day).getDay()
    if (!saturday && weekday === 6) saturday = String(day)
    if (!sunday && weekday === 0) sunday = String(day)
  }
  return { saturday, sunday }
}

function otherDayIso(iso: string) {
  const day = Number(iso.slice(-2))
  const other = day === 1 ? 2 : 1
  return `${iso.slice(0, 8)}${String(other).padStart(2, '0')}`
}

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('auth screens', () => {
  it('shows login when session is missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => jsonResponse({ detail: 'Нужно войти в аккаунт' }, 401)),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })
})

describe('dashboard', () => {
  it('shows main tiles after login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) {
          return jsonResponse([])
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст гороскопа',
            affirmation: 'Текст установки',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Профиль' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Календарь' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Привычки' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Развлечения' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Новости' })).toBeInTheDocument()
    expect(await screen.findByText('Пока нет привычек')).toBeInTheDocument()
    expect(await screen.findByText('Пока нет новостей')).toBeInTheDocument()
    expect(screen.queryByText('На порядок влияют интересы: наука. Отзывов: 0.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Предыдущий месяц' })).toHaveTextContent('‹')
    expect(screen.getByRole('button', { name: 'Следующий месяц' })).toHaveTextContent('›')
    const dayPanel = document.querySelector('.day-panel')
    expect(dayPanel).not.toBeNull()
    expect(dayPanel!.querySelectorAll('.ink-dots i')).toHaveLength(3)
    expect(getComputedStyle(dayPanel!.querySelector('.ink-dots')!).justifyContent).toBe('center')
    expect(dayPanel!.querySelector('.day-panel-date')!.compareDocumentPosition(dayPanel!.querySelector('.ink-dots')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(dayPanel!.querySelector('.ink-dots')!.compareDocumentPosition(dayPanel!.querySelector('.hint')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('shows the add habit form below the habit list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) {
          return jsonResponse([{ id: 7, title: 'Зарядка', done: false, date: '2026-12-22' }])
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const habitsTile = (await screen.findByRole('heading', { name: 'Привычки' })).closest('article')
    expect(habitsTile).not.toBeNull()
    const form = habitsTile!.querySelector('form')
    const list = habitsTile!.querySelector('.habit-list')
    const sheet = habitsTile!.querySelector('.habits-sheet')
    expect(form).not.toBeNull()
    expect(list).not.toBeNull()
    expect(sheet).not.toBeNull()
    expect(sheet!.contains(list)).toBe(true)
    expect(sheet!.contains(form)).toBe(true)
    expect(list!.compareDocumentPosition(form!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(getComputedStyle(list!).overflowX).toBe('hidden')
    expect(getComputedStyle(list!).overflowY).toBe('auto')
    expect(getComputedStyle(list!).minWidth).toBe('0px')
    expect(getComputedStyle(sheet!).display).toBe('flex')
    expect(await screen.findByText('Зарядка')).toBeInTheDocument()
    const plus = form!.querySelector('.habit-add-plus')
    expect(plus?.closest('button')).not.toBeNull()
    expect(form!.querySelector('input + .habit-add-plus')).toBeNull()
    expect(plus!.querySelector('svg')).not.toBeNull()
    expect(plus!.textContent).not.toContain('+')
    expect(getComputedStyle(plus!).color).toBe('rgb(166, 132, 82)')
    const addButton = screen.getByRole('button', { name: 'Добавить привычку' })
    expect(getComputedStyle(addButton).fontFamily).toContain('Caveat')
    expect(getComputedStyle(addButton).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(addButton).color).toBe(getComputedStyle(screen.getByRole('heading', { name: 'Привычки' })).color)
  })

  it('places profile and habits on the left, calendar and news in the center, and entertainment on the right', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const profile = (await screen.findByRole('heading', { name: 'Профиль' })).closest('article')
    const habits = screen.getByRole('heading', { name: 'Привычки' }).closest('article')
    const calendar = screen.getByRole('heading', { name: 'Календарь' }).closest('article')
    const entertainment = screen.getByRole('heading', { name: 'Развлечения' }).closest('article')
    const adaptation = screen.getByRole('heading', { name: 'Адаптация' }).closest('article')
    const news = screen.getByRole('heading', { name: 'Новости' }).closest('article')
    expect(profile).not.toBeNull()
    expect(habits).not.toBeNull()
    expect(calendar).not.toBeNull()
    expect(entertainment).not.toBeNull()
    expect(adaptation).not.toBeNull()
    expect(news).not.toBeNull()

    const left = profile!.parentElement
    const center = calendar!.parentElement
    const right = entertainment!.parentElement
    expect(left).toHaveClass('planner-left')
    expect(habits!.parentElement).toBe(left)
    expect(center).toHaveClass('planner-center')
    expect(news!.parentElement).toBe(center)
    expect(right).toHaveClass('planner-right')
    expect(adaptation!.parentElement).toBe(right)
    expect(profile!.compareDocumentPosition(habits!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(habits!.compareDocumentPosition(calendar!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(calendar!.compareDocumentPosition(news!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(news!.compareDocumentPosition(entertainment!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(entertainment!.compareDocumentPosition(adaptation!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps news items inside a scrollable list', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [
              {
                url: 'https://example.com/1',
                title: 'Первая новость',
                source: 'Хабр',
                reasons: ['свежая публикация'],
                feedback: 'interesting',
              },
              {
                url: 'https://example.com/2',
                title: 'Вторая новость',
                source: 'Хабр',
                reasons: ['свежая публикация'],
              },
            ],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: { Хабр: 0.2 },
            feedback_count: 1,
            rules: ['Вес интереса ограничен диапазоном 0.2–3.0, вес источника — 0.0–3.0'],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Первая новость')).toBeInTheDocument()
    expect(screen.getByText('На порядок влияют интересы: наука. Отзывов: 0.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Интересно' })[0]).toHaveAttribute('aria-pressed', 'true')
    const adaptationTile = screen.getByRole('heading', { name: 'Адаптация' }).closest('article')
    expect(adaptationTile).not.toBeNull()
    expect(within(adaptationTile as HTMLElement).getByText('Хабр: 0.2')).toBeInTheDocument()
    expect(within(adaptationTile as HTMLElement).getByText('Отзывов сохранено: 1')).toBeInTheDocument()
    expect(
      within(adaptationTile as HTMLElement).queryByText(
        'Вес интереса ограничен диапазоном 0.2–3.0, вес источника — 0.0–3.0',
      ),
    ).not.toBeInTheDocument()
    expect(within(adaptationTile as HTMLElement).queryByText(/Начальный вес/)).not.toBeInTheDocument()
    const newsTile = screen.getByRole('heading', { name: 'Новости' }).closest('article')
    expect(newsTile).not.toBeNull()
    const scrollArea = newsTile!.querySelector('.news-scroll')
    expect(scrollArea).not.toBeNull()
    expect(getComputedStyle(scrollArea!).scrollbarWidth).toBe('thin')
    expect(getComputedStyle(scrollArea!).scrollbarColor).toContain('rgb(196, 176, 138)')
    expect(within(scrollArea as HTMLElement).getByText('Первая новость')).toBeInTheDocument()
    expect(within(scrollArea as HTMLElement).getByText('Вторая новость')).toBeInTheDocument()
    const firstNews = within(scrollArea as HTMLElement).getByText('Первая новость').closest('li')
    expect(firstNews).not.toBeNull()
    expect(firstNews!.querySelectorAll('.ink-dots i')).toHaveLength(3)
    expect(getComputedStyle(firstNews!.querySelector('.ink-dots')!).justifyContent).toBe('center')
    expect(firstNews!.querySelector('a')!.compareDocumentPosition(firstNews!.querySelector('.ink-dots')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(firstNews!.querySelector('.ink-dots')!.compareDocumentPosition(firstNews!.querySelector('.meta')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(within(scrollArea as HTMLElement).getAllByRole('button', { name: 'Интересно' })).toHaveLength(2)
    const interesting = within(scrollArea as HTMLElement).getAllByRole('button', { name: 'Интересно' })[0]
    const notInteresting = within(scrollArea as HTMLElement).getAllByRole('button', { name: 'Не интересно' })[0]
    const reset = within(adaptationTile as HTMLElement).getByRole('button', { name: 'Сбросить адаптацию' })
    expect(interesting.querySelector('.ink-pill-fill path')).not.toBeNull()
    expect(notInteresting.querySelector('.ink-pill-outline path')).not.toBeNull()
    expect(reset.querySelector('.ink-pill-fill path')).not.toBeNull()
    expect(getComputedStyle(interesting).borderRadius).toBe('0px')
    expect(getComputedStyle(notInteresting).borderRadius).toBe('0px')
    expect(getComputedStyle(reset).borderRadius).toBe('0px')
    expect(getComputedStyle(interesting).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(notInteresting).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('shows news source error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({ detail: 'Источник новостей недоступен' }, 503)
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: {},
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Источник новостей недоступен')).toBeInTheDocument()
  })

  it('shows an error when adding a habit fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits') && init?.method === 'POST') {
          return jsonResponse({ detail: 'Название привычки пустое' }, 422)
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    await screen.findByRole('heading', { name: 'Привычки' })
    await userEvent.type(screen.getByPlaceholderText('Новая привычка'), 'Зарядка')
    await userEvent.click(screen.getByRole('button', { name: 'Добавить привычку' }))
    expect(await screen.findByText('Название привычки пустое')).toBeInTheDocument()
  })

  it('shows an error when drawing a tarot card fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment/tarot') && init?.method === 'POST') {
          return jsonResponse({ detail: 'Сначала укажите дату рождения в профиле' }, 409)
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: [], interest_weights: {}, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: {},
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Пока нет новостей')).toBeInTheDocument()
    expect(screen.queryByText('На порядок влияют интересы. Отзывов: 0.')).not.toBeInTheDocument()
    expect(screen.queryByText(/не заданы/)).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Вытянуть карту' }))
    expect(await screen.findByText('Сначала укажите дату рождения в профиле')).toBeInTheDocument()
    expect(document.querySelector('.tarot-result.reveal')).toBeNull()
  })

  it('does not show tarot card before user action', async () => {
    const fetchMock = vi.fn((input: RequestInfo) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits')) return jsonResponse([])
      if (url.includes('/api/entertainment/tarot')) {
        return jsonResponse({
          card: { id: 'sun', name: 'Солнце', meaning: 'Ясность' },
          already_drawn: false,
          date: '2026-12-22',
        })
      }
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({ status: 'ok', items: [], influences: { interests: [], interest_weights: {}, source_weights: {}, feedback_count: 0 } })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: {},
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const drawButton = await screen.findByRole('button', { name: 'Вытянуть карту' })
    const diceButton = screen.getByRole('button', { name: 'Бросить кубик' })
    expect(drawButton).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Карта дня' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Кубик' })).toBeInTheDocument()
    const entertainment = screen.getByRole('heading', { name: 'Развлечения' }).closest('article')
    expect(entertainment).not.toBeNull()
    expect(entertainment!.querySelector('.tile-icon')).toBeNull()
    expect(entertainment!.querySelector('.play-icon')).toBeNull()
    expect(getComputedStyle(screen.getByRole('heading', { name: 'Развлечения' })).textAlign).toBe('center')
    expect(getComputedStyle(screen.getByRole('heading', { name: 'Карта дня' })).textAlign).toBe('center')
    expect(getComputedStyle(screen.getByRole('heading', { name: 'Кубик' })).textAlign).toBe('center')
    expect(getComputedStyle(screen.getByText('Установка дня')).textAlign).toBe('center')
    expect(getComputedStyle(screen.getByText(/Гороскоп/)).textAlign).toBe('center')
    expect(screen.queryByText('Солнце')).not.toBeInTheDocument()
    expect(document.querySelector('.tarot-dots')).toBeNull()
    expect(drawButton).toHaveClass('play-submit')
    expect(diceButton).toHaveClass('play-submit')
    expect(getComputedStyle(drawButton).fontFamily).toContain('Caveat')
    expect(getComputedStyle(diceButton).fontFamily).toContain('Caveat')
    expect(getComputedStyle(drawButton).fontSize).toBe('1.45rem')
    expect(getComputedStyle(diceButton).fontSize).toBe('1.45rem')
    expect(getComputedStyle(drawButton).color).toBe('rgb(142, 106, 66)')
    expect(getComputedStyle(diceButton).color).toBe('rgb(142, 106, 66)')
    expect(getComputedStyle(drawButton).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(diceButton).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(drawButton.querySelector('.play-submit-line path')).not.toBeNull()
    expect(diceButton.querySelector('.play-submit-line path')).not.toBeNull()
    expect(getComputedStyle(drawButton.querySelector('.play-submit-line')!).stroke).toBe('rgb(142, 106, 66)')
    expect(getComputedStyle(diceButton.querySelector('.play-submit-line')!).stroke).toBe('rgb(142, 106, 66)')

    await userEvent.click(screen.getByRole('button', { name: 'Вытянуть карту' }))
    await waitFor(() => {
      expect(screen.getByText('Солнце')).toBeInTheDocument()
    })
    expect(getComputedStyle(screen.getByText('Солнце')).textAlign).not.toBe('center')
    const tarotPanel = screen.getByRole('heading', { name: 'Карта дня' }).closest('section')
    const dicePanel = screen.getByRole('heading', { name: 'Кубик' }).closest('section')
    expect(tarotPanel).toHaveTextContent('Солнце')
    expect(tarotPanel?.querySelector('.tarot-result.reveal')).not.toBeNull()
    expect(tarotPanel?.querySelectorAll('.tarot-dots i')).toHaveLength(3)
    expect(getComputedStyle(tarotPanel!.querySelector('.tarot-dots')!).display).toBe('flex')
    expect(getComputedStyle(tarotPanel!.querySelector('.tarot-dots')!).justifyContent).toBe('center')
    expect(getComputedStyle(tarotPanel!.querySelector('.tarot-dots i')!).width).toBe('5px')
    expect(getComputedStyle(tarotPanel!.querySelector('.tarot-dots i')!).height).toBe('5px')
    expect(dicePanel).not.toHaveTextContent('Солнце')
    expect(dicePanel?.querySelector('.tarot-dots')).toBeNull()
  })

  it('shows dice result only inside the dice panel after rolling', async () => {
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits')) return jsonResponse([])
      if (url.includes('/api/entertainment/dice') && init?.method === 'POST') {
        return jsonResponse({ value: 4, date: '2026-12-22' })
      }
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: [], interest_weights: {}, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: {},
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('button', { name: 'Бросить кубик' })).toBeInTheDocument()
    expect(screen.queryByText('Выпало 4')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Бросить кубик' }))
    expect(await screen.findByText('Выпало 4')).toBeInTheDocument()
    const tarotPanel = screen.getByRole('heading', { name: 'Карта дня' }).closest('section')
    const dicePanel = screen.getByRole('heading', { name: 'Кубик' }).closest('section')
    expect(dicePanel).toHaveTextContent('Выпало 4')
    expect(dicePanel?.querySelector('.dice-result.dice-drop')).not.toBeNull()
    expect(dicePanel?.querySelector('.dice-face')).not.toBeNull()
    expect(dicePanel?.querySelectorAll('.dice-face circle')).toHaveLength(4)
    expect(tarotPanel).not.toHaveTextContent('Выпало 4')
  })

  it('does not animate saved tarot and dice on load or after switching day', async () => {
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits')) return jsonResponse([])
      if (url.includes('/api/entertainment/tarot') && init?.method === 'POST') {
        return jsonResponse({
          card: { id: 'sun', name: 'Солнце', meaning: 'Ясность' },
          already_drawn: true,
          date: '2026-12-22',
        })
      }
      if (url.includes('/api/entertainment')) {
        const today = localToday()
        const otherDay = otherDayIso(today)
        return jsonResponse({
          date: url.includes(otherDay) ? otherDay : today,
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: { id: 'sun', name: 'Солнце', meaning: 'Ясность' },
          dice: 4,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: [], interest_weights: {}, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: {},
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Солнце')).toBeInTheDocument()
    expect(screen.getByText('Выпало 4')).toBeInTheDocument()
    expect(document.querySelector('.dice-face')).not.toBeNull()
    expect(document.querySelector('.tarot-result.reveal')).toBeNull()
    expect(document.querySelector('.dice-result.dice-drop')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Вытянуть карту' }))
    await waitFor(() => {
      expect(document.querySelector('.tarot-result.reveal')).not.toBeNull()
    })

    const switchedDay = otherDayIso(localToday())
    await userEvent.click(screen.getByRole('button', { name: dayNumber(switchedDay) }))
    await waitFor(() => {
      expect(screen.getByText(new RegExp(formatRuDate(switchedDay)))).toBeInTheDocument()
    })
    expect(screen.getByText('Солнце')).toBeInTheDocument()
    expect(screen.getByText('Выпало 4')).toBeInTheDocument()
    expect(document.querySelector('.tarot-result.reveal')).toBeNull()
    expect(document.querySelector('.dice-result.dice-drop')).toBeNull()
  })

  it('pulses news feedback only after the user marks an item', async () => {
    let feedback: string | null = 'interesting'
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits')) return jsonResponse([])
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news/feedback') && init?.method === 'POST') {
        feedback = 'not_interesting'
        return jsonResponse({ status: 'ok' })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [
            {
              url: 'https://example.com/1',
              title: 'Первая новость',
              source: 'Хабр',
              reasons: ['свежая публикация'],
              feedback,
            },
          ],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 1 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 1,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const interesting = await screen.findByRole('button', { name: 'Интересно' })
    expect(interesting).toHaveClass('news-marked')
    expect(interesting).not.toHaveClass('news-pulse')

    await userEvent.click(screen.getByRole('button', { name: 'Не интересно' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Не интересно' })).toHaveClass('news-pulse')
    })
    expect(document.querySelector('.notice')).toBeNull()
    expect(screen.queryByText('Учли: не интересно.')).not.toBeInTheDocument()
  })

  it('animates a habit check only after the user marks it', async () => {
    let habits = [{ id: 7, title: 'Зарядка', done: true, date: '2026-12-22' }]
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits/7/completions') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { done: boolean }
        habits = [{ id: 7, title: 'Зарядка', done: body.done, date: '2026-12-22' }]
        return jsonResponse({ status: 'ok' })
      }
      if (url.includes('/api/habits')) return jsonResponse(habits)
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: {},
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const checkbox = await screen.findByRole('checkbox', { name: 'Зарядка' })
    expect(checkbox).toBeChecked()
    expect(checkbox).not.toHaveClass('habit-just-checked')

    await userEvent.click(checkbox)
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: 'Зарядка' })).not.toBeChecked()
    })

    await userEvent.click(screen.getByRole('checkbox', { name: 'Зарядка' }))
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: 'Зарядка' })).toHaveClass('habit-just-checked')
    })
  })

  it('deletes a habit from the list', async () => {
    let habits = [{ id: 7, title: 'Зарядка', done: false, date: '2026-12-22' }]
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits/7') && init?.method === 'DELETE') {
        habits = []
        return jsonResponse({ ok: true })
      }
      if (url.includes('/api/habits')) return jsonResponse(habits)
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Зарядка')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }))
    expect(await screen.findByText('Пока нет привычек')).toBeInTheDocument()
    expect(screen.queryByText('Зарядка')).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/habits/7',
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('shows habit history under the selected habit with readable dates', async () => {
    const fetchMock = vi.fn((input: RequestInfo) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits/7/history')) {
        return jsonResponse({
          id: 7,
          title: 'уборка',
          dates: ['2026-12-22', '2026-12-16'],
        })
      }
      if (url.includes('/api/habits')) {
        return jsonResponse([
          { id: 7, title: 'уборка', done: true, date: '2026-12-22' },
          { id: 8, title: 'завтрак', done: false, date: '2026-12-22' },
        ])
      }
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('уборка')).toBeInTheDocument()
    const historyButtons = screen.getAllByRole('button', { name: 'История' })
    await userEvent.click(historyButtons[0])

    expect(await screen.findByText('История: уборка')).toBeInTheDocument()
    expect(screen.getByText('2 отметки, последняя 22 декабря 2026')).toBeInTheDocument()
    expect(screen.queryByText('16 декабря 2026')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('завтрак').closest('li')?.textContent).not.toContain('22 декабря 2026')
    expect(screen.getByText('уборка').closest('li')?.textContent).toContain('2 отметки, последняя 22 декабря 2026')

    await userEvent.click(screen.getByRole('button', { name: 'Все даты' }))
    const dialog = await screen.findByRole('dialog', { name: 'Все даты: уборка' })
    expect(dialog).toHaveTextContent('22 декабря 2026')
    expect(dialog).toHaveTextContent('16 декабря 2026')
  })

  it('shows an empty history message and can close the history block', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits/7/history')) {
          return jsonResponse({ id: 7, title: 'Зарядка', dates: [] })
        }
        if (url.includes('/api/habits')) {
          return jsonResponse([{ id: 7, title: 'Зарядка', done: false, date: '2026-12-22' }])
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Зарядка')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'История' }))
    expect(await screen.findByText('История: Зарядка')).toBeInTheDocument()
    expect(screen.getByText('пока нет отметок')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Все даты' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByText('История: Зарядка')).not.toBeInTheDocument()
    expect(screen.queryByText('пока нет отметок')).not.toBeInTheDocument()
  })

  it('hides history after deleting the habit whose history is open', async () => {
    let habits = [{ id: 7, title: 'Зарядка', done: false, date: '2026-12-22' }]
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits/7/history')) {
        return jsonResponse({ id: 7, title: 'Зарядка', dates: ['2026-12-20'] })
      }
      if (url.includes('/api/habits/7') && init?.method === 'DELETE') {
        habits = []
        return jsonResponse({ ok: true })
      }
      if (url.includes('/api/habits')) return jsonResponse(habits)
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Зарядка')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'История' }))
    expect(await screen.findByText('История: Зарядка')).toBeInTheDocument()
    expect(screen.getByText('1 отметка, последняя 20 декабря 2026')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Удалить' }))
    expect(await screen.findByText('Пока нет привычек')).toBeInTheDocument()
    expect(screen.queryByText('История: Зарядка')).not.toBeInTheDocument()
    expect(screen.queryByText('1 отметка, последняя 20 декабря 2026')).not.toBeInTheDocument()
  })

  it('refreshes open history after marking the same habit', async () => {
    let done = false
    let dates: string[] = []
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
        })
      }
      if (url.includes('/api/habits/7/completions') && init?.method === 'POST') {
        done = true
        dates = ['2026-12-22']
        return jsonResponse({ id: 7, date: '2026-12-22', done: true })
      }
      if (url.includes('/api/habits/7/history')) {
        return jsonResponse({ id: 7, title: 'Зарядка', dates })
      }
      if (url.includes('/api/habits')) {
        return jsonResponse([{ id: 7, title: 'Зарядка', done, date: '2026-12-22' }])
      }
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Зарядка')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'История' }))
    expect(await screen.findByText('пока нет отметок')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Зарядка' }))
    expect(await screen.findByText('1 отметка, последняя 22 декабря 2026')).toBeInTheDocument()
    expect(screen.queryByText('пока нет отметок')).not.toBeInTheDocument()
  })

  it('closes the full dates dialog without hiding the compact history', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits/7/history')) {
          return jsonResponse({
            id: 7,
            title: 'Зарядка',
            dates: ['2026-12-22', '2026-12-16', '2026-12-10'],
          })
        }
        if (url.includes('/api/habits')) {
          return jsonResponse([{ id: 7, title: 'Зарядка', done: true, date: '2026-12-22' }])
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Зарядка')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'История' }))
    expect(await screen.findByText('3 отметки, последняя 22 декабря 2026')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Все даты' }))
    expect(await screen.findByRole('dialog', { name: 'Все даты: Зарядка' })).toBeInTheDocument()

    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('История: Зарядка')).toBeInTheDocument()
    expect(screen.getByText('3 отметки, последняя 22 декабря 2026')).toBeInTheDocument()
  })

  it('switches the calendar month without leaving the selected day number', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const today = localToday()
    const nextMonth = shiftMonthIso(today, 1)
    expect(await screen.findByText(monthTitle(today))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Следующий месяц' }))
    expect(await screen.findByText(monthTitle(nextMonth))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(formatRuDate(nextMonth)))).toBeInTheDocument()
  })

  it('opens the profile form with a visible save button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const settingsButton = await screen.findByRole('button', { name: 'Настройки' })
    expect(settingsButton).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Сохранить' })).not.toBeInTheDocument()

    await userEvent.click(settingsButton)
    expect(screen.getByRole('button', { name: 'Скрыть настройки' })).toBeInTheDocument()
    const saveButton = screen.getByRole('button', { name: 'Сохранить' })
    expect(saveButton).toBeInTheDocument()
    expect(saveButton).toHaveClass('settings-toggle')
    expect(getComputedStyle(saveButton).fontFamily).toContain('Caveat')
    expect(getComputedStyle(saveButton).fontSize).toBe('1.45rem')
    expect(getComputedStyle(saveButton).fontWeight).toBe('600')
    expect(getComputedStyle(saveButton).color).toBe('rgb(142, 106, 66)')
    expect(getComputedStyle(saveButton).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(screen.getByLabelText('Имя')).toBeInTheDocument()
    expect(document.getElementById('profile-settings')).toHaveAttribute('aria-hidden', 'false')
    expect(screen.getByText('Это развлекательные элементы.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Скрыть настройки' }))
    expect(screen.getByRole('button', { name: 'Настройки' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Сохранить' })).not.toBeInTheDocument()
    expect(document.getElementById('profile-settings')).toHaveAttribute('aria-hidden', 'true')
  })

  it('opens habits and closes settings when the collapsed habits title is clicked', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) {
          return jsonResponse([{ id: 7, title: 'Зарядка', done: false, date: '2026-12-22' }])
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Привычки' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Привычки' })).not.toBeInTheDocument()
    expect(await screen.findByText('Зарядка')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Настройки' }))
    expect(screen.getByRole('button', { name: 'Сохранить' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Привычки' }).closest('article')).toHaveClass('collapsed')
    await waitFor(() => {
      expect(document.querySelector('.habits-sheet')).toHaveAttribute('aria-hidden', 'true')
      expect(document.querySelector('.habits-sheet')).toHaveStyle({ height: '0px' })
    })
    await userEvent.click(screen.getByRole('button', { name: 'Привычки' }))

    expect(screen.getByRole('button', { name: 'Настройки' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Сохранить' })).not.toBeInTheDocument()
    expect(document.getElementById('profile-settings')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('heading', { name: 'Привычки' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Привычки' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Привычки' }).closest('article')).not.toHaveClass('collapsed')
    await waitFor(() => {
      expect(document.querySelector('.habits-sheet')).toHaveAttribute('aria-hidden', 'false')
      expect(screen.getByText('Зарядка')).toBeVisible()
      expect(screen.getByPlaceholderText('Новая привычка')).toBeVisible()
    })
  })

  it('shows interests as two-column habit-style checkboxes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) {
          return jsonResponse([])
        }
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Настройки' }))

    const interests = screen.getByRole('group', { name: 'Интересы' })
    const list = interests.querySelector('.interest-list')
    expect(list).not.toBeNull()
    expect(interests.querySelector('.chips')).toBeNull()
    expect(getComputedStyle(list!).display).toBe('grid')
    expect(getComputedStyle(list!).gridTemplateColumns.split(' ')).toHaveLength(2)

    const science = screen.getByRole('checkbox', { name: 'наука' })
    const sport = screen.getByRole('checkbox', { name: 'спорт' })
    expect(science).toBeChecked()
    expect(sport).not.toBeChecked()
    expect(getComputedStyle(science).borderRadius).toBe('50%')
    expect(getComputedStyle(science).width).toBe('22px')
    expect(getComputedStyle(science).height).toBe('22px')
    expect(getComputedStyle(science.closest('label')!).fontFamily).toContain('Source Sans 3')
    expect(getComputedStyle(science.closest('label')!).fontSize).toBe('0.95rem')
    expect(getComputedStyle(science.closest('label')!).fontWeight).toBe('600')

    await userEvent.click(sport)
    expect(sport).toBeChecked()
    await userEvent.click(science)
    expect(science).not.toBeChecked()
  })

  it('marks the selected calendar day with a heart and highlights weekends', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo) => {
        const url = String(input)
        if (url.includes('/api/auth/me')) {
          return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
        }
        if (url.includes('/api/profile')) {
          return jsonResponse({
            display_name: 'Анна',
            birth_date: '1994-03-21',
            age: 32,
            zodiac: 'Овен',
            interests: ['наука'],
          })
        }
        if (url.includes('/api/habits')) return jsonResponse([])
        if (url.includes('/api/entertainment')) {
          return jsonResponse({
            date: '2026-12-22',
            zodiac: 'Овен',
            horoscope: 'Текст',
            affirmation: 'Текст',
            disclaimer: 'Это развлекательные элементы.',
            tarot: null,
            dice: null,
            rules: { tarot: 'одна карта', dice: 'можно снова' },
          })
        }
        if (url.includes('/api/news')) {
          return jsonResponse({
            status: 'ok',
            items: [],
            influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
          })
        }
        if (url.includes('/api/adaptation')) {
          return jsonResponse({
            initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
            interest_weights: { наука: 1 },
            source_weights: {},
            feedback_count: 0,
            rules: [],
          })
        }
        return jsonResponse({}, 404)
      }),
    )

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const today = localToday()
    const todayDay = dayNumber(today)
    const otherDay = dayNumber(otherDayIso(today))
    const weekdayDay = firstWeekdayNumber(today)
    const { saturday: saturdayDay, sunday: sundayDay } = weekendNumbers(today)
    const weekendDay = todayDay === saturdayDay ? sundayDay : saturdayDay

    expect(await screen.findByText(monthTitle(today))).toBeInTheDocument()

    const selected = screen.getByRole('button', { name: todayDay })
    const weekday = screen.getByRole('button', { name: weekdayDay })
    const saturday = screen.getByRole('button', { name: saturdayDay })
    const sunday = screen.getByRole('button', { name: sundayDay })
    const mark = selected.querySelector('.day-mark')
    const heart = selected.querySelector('.day-heart')

    expect(selected).toHaveClass('selected')
    expect(mark).not.toBeNull()
    expect(heart).not.toBeNull()
    expect(heart!.querySelector('svg')).not.toBeNull()
    expect(weekday.querySelector('.day-heart')).toBeNull()
    expect(saturday).toHaveClass('weekend')
    expect(sunday).toHaveClass('weekend')
    expect(weekday).not.toHaveClass('weekend')
    expect(screen.getByText('СБ')).toHaveClass('weekend')
    expect(screen.getByText('ВС')).toHaveClass('weekend')
    expect(screen.getByText('ПН')).not.toHaveClass('weekend')
    expect(mark!.querySelector('.day-mark-blob')).not.toBeNull()
    expect(getComputedStyle(mark!).borderRadius).not.toBe('50%')
    expect(getComputedStyle(weekday).fontFamily).toContain('Caveat')
    expect(getComputedStyle(selected.querySelector('.day-num')!).fontFamily).toContain('Caveat')
    expect(Number.parseFloat(getComputedStyle(weekday).minHeight)).toBeLessThanOrEqual(38)
    expect(getComputedStyle(saturday).backgroundColor).not.toBe(getComputedStyle(weekday).backgroundColor)

    await userEvent.click(screen.getByRole('button', { name: otherDay }))
    const nextSelected = screen.getByRole('button', { name: otherDay })
    expect(nextSelected).toHaveClass('selected')
    expect(nextSelected.querySelector('.day-heart svg')).not.toBeNull()
    expect(screen.getByRole('button', { name: todayDay }).querySelector('.day-heart')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: weekendDay }))
    const weekendSelected = screen.getByRole('button', { name: weekendDay })
    expect(weekendSelected).toHaveClass('selected')
    expect(weekendSelected).toHaveClass('weekend')
    expect(weekendSelected.querySelector('.day-heart svg')).not.toBeNull()
  })

  it('switches the profile avatar on click and keeps the saved choice', async () => {
    let avatar: 'female' | 'male' = 'female'
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile/avatar') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { avatar: 'female' | 'male' }
        avatar = body.avatar
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
          avatar,
        })
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
          avatar,
        })
      }
      if (url.includes('/api/habits')) return jsonResponse([])
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const avatarButton = await screen.findByRole('button', { name: 'Сменить аватар' })
    expect(avatarButton.querySelector('[data-avatar="female"]')).not.toBeNull()

    await userEvent.click(avatarButton)
    await waitFor(() => {
      expect(avatarButton.querySelector('[data-avatar="male"]')).not.toBeNull()
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/profile/avatar',
      expect.objectContaining({ method: 'PATCH' }),
    )
  })

  it('restores the previous avatar when saving the switch fails', async () => {
    const fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/auth/me')) {
        return jsonResponse({ id: 1, email: 'anna@example.com', display_name: 'Анна' })
      }
      if (url.includes('/api/profile/avatar') && init?.method === 'PATCH') {
        return jsonResponse({ detail: 'Не удалось сменить аватар' }, 500)
      }
      if (url.includes('/api/profile')) {
        return jsonResponse({
          display_name: 'Анна',
          birth_date: '1994-03-21',
          age: 32,
          zodiac: 'Овен',
          interests: ['наука'],
          avatar: 'female',
        })
      }
      if (url.includes('/api/habits')) return jsonResponse([])
      if (url.includes('/api/entertainment')) {
        return jsonResponse({
          date: '2026-12-22',
          zodiac: 'Овен',
          horoscope: 'Текст',
          affirmation: 'Текст',
          disclaimer: 'Это развлекательные элементы.',
          tarot: null,
          dice: null,
          rules: { tarot: 'одна карта', dice: 'можно снова' },
        })
      }
      if (url.includes('/api/news')) {
        return jsonResponse({
          status: 'ok',
          items: [],
          influences: { interests: ['наука'], interest_weights: { наука: 1 }, source_weights: {}, feedback_count: 0 },
        })
      }
      if (url.includes('/api/adaptation')) {
        return jsonResponse({
          initial: { interest_weight: 1, source_weight: 0, step: 0.2 },
          interest_weights: { наука: 1 },
          source_weights: {},
          feedback_count: 0,
          rules: [],
        })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    )

    const avatarButton = await screen.findByRole('button', { name: 'Сменить аватар' })
    await userEvent.click(avatarButton)
    expect(await screen.findByText('Не удалось сменить аватар')).toBeInTheDocument()
    expect(avatarButton.querySelector('[data-avatar="female"]')).not.toBeNull()
  })
})

