import { describe, expect, it } from 'vitest'
import { formatMarkCount, formatRuDate, monthMatrix } from './dates'

describe('formatRuDate', () => {
  it('formats an ISO date in Russian', () => {
    expect(formatRuDate('2026-12-22')).toBe('22 декабря 2026')
    expect(formatRuDate('2026-01-01')).toBe('1 января 2026')
  })
})

describe('monthMatrix', () => {
  it('places December 2026 on the real weekdays and fills the last week', () => {
    const cells = monthMatrix(2026, 11)
    expect(cells).toHaveLength(35)
    expect(cells[0]).toBeNull()
    expect(cells[1]).toBe('2026-12-01')
    expect(cells[6]).toBe('2026-12-06')
    expect(cells[22]).toBe('2026-12-22')
    expect(cells[31]).toBe('2026-12-31')
    expect(cells.slice(32)).toEqual([null, null, null])
  })
})

describe('formatMarkCount', () => {
  it('uses Russian plural forms for completion counts', () => {
    expect(formatMarkCount(1)).toBe('1 отметка')
    expect(formatMarkCount(2)).toBe('2 отметки')
    expect(formatMarkCount(5)).toBe('5 отметок')
    expect(formatMarkCount(21)).toBe('21 отметка')
  })
})

