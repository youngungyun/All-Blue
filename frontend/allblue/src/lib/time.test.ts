import { describe, expect, it } from 'vitest'
import { formatKstDateTime } from './time'

describe('formatKstDateTime', () => {
  it('formats a KST offset time as is', () => {
    // given
    const iso = '2026-10-19T09:35:00.000+09:00'

    // when
    const formatted = formatKstDateTime(iso)

    // then
    expect(formatted).toBe('2026-10-19 09:35:00')
  })

  it('converts a UTC time before KST midnight to the next KST date', () => {
    // given
    const iso = '2026-10-18T15:00:00.000Z'

    // when
    const formatted = formatKstDateTime(iso)

    // then
    expect(formatted).toBe('2026-10-19 00:00:00')
  })

  it('returns a dash for an invalid value', () => {
    // given
    const iso = 'not-a-date'

    // when
    const formatted = formatKstDateTime(iso)

    // then
    expect(formatted).toBe('-')
  })
})
