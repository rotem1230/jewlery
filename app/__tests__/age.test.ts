import { ageBand, formatBirthDateTyping, parseBirthDateInput } from '../src/lib/age'

describe('age helpers', () => {
  const NOW = new Date('2026-12-11T10:00:00Z')

  it('reads DD/MM/YYYY (also with dots or dashes) into YYYY-MM-DD; not a real or past date: null', () => {
    expect(parseBirthDateInput('12/04/1995', NOW)).toBe('1995-04-12')
    expect(parseBirthDateInput('1.2.2010', NOW)).toBe('2010-02-01')
    expect(parseBirthDateInput('01-02-2010', NOW)).toBe('2010-02-01')
    expect(parseBirthDateInput('31/02/2010', NOW)).toBeNull()
    expect(parseBirthDateInput('12/12/2026', NOW)).toBeNull()
    expect(parseBirthDateInput('1995-04-12', NOW)).toBeNull()
    expect(parseBirthDateInput('', NOW)).toBeNull()
    expect(parseBirthDateInput('01/01/1880', NOW)).toBeNull()
  })

  it('under 14, a minor, or an adult — on the birthday itself, a year older', () => {
    expect(ageBand('2012-12-12', NOW)).toBe('UNDER_MIN')
    expect(ageBand('2012-12-11', NOW)).toBe('MINOR')
    expect(ageBand('2008-12-12', NOW)).toBe('MINOR')
    expect(ageBand('2008-12-11', NOW)).toBe('ADULT')
  })

  it('puts the slashes in while typing digits', () => {
    expect(formatBirthDateTyping('1')).toBe('1')
    expect(formatBirthDateTyping('120')).toBe('12/0')
    expect(formatBirthDateTyping('12041995')).toBe('12/04/1995')
    expect(formatBirthDateTyping('12/04/19951')).toBe('12/04/1995')
    // Deleting the slash deletes back over it.
    expect(formatBirthDateTyping('12/04')).toBe('12/04')
  })
})
