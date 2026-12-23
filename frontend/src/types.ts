export type User = {
  id: number
  email: string
  display_name: string
}

export type Profile = {
  display_name: string
  birth_date: string | null
  age: number | null
  zodiac: string | null
  interests: string[]
  avatar?: 'female' | 'male'
}

export type Habit = {
  id: number
  title: string
  done: boolean
  date: string
}

export type TarotCard = {
  id: string
  name: string
  meaning: string
}

export type Entertainment = {
  date: string
  zodiac: string
  horoscope: string
  affirmation: string
  disclaimer: string
  tarot: TarotCard | null
  dice: number | null
  rules: { tarot: string; dice: string }
}

export type NewsItem = {
  title: string
  summary: string
  source: string
  url: string
  published_at: string
  score: number
  reasons: string[]
  feedback: string | null
}

export type NewsFeed = {
  status: string
  items: NewsItem[]
  influences: {
    interests: string[]
    interest_weights: Record<string, number>
    source_weights: Record<string, number>
    feedback_count: number
  }
}

export type Adaptation = {
  initial: { interest_weight: number; source_weight: number; step: number }
  interest_weights: Record<string, number>
  source_weights: Record<string, number>
  feedback_count: number
  rules: string[]
}

export const INTEREST_OPTIONS = [
  'наука',
  'технологии',
  'спорт',
  'космос',
  'культура',
  'мир',
  'экономика',
  'здоровье',
]
