/** The client's QA 01.05: no account under 14; 14–17 with a parent's approval; 18 an adult. */
export const MIN_AGE = 14
export const ADULT_AGE = 18

export type AgeBand = 'UNDER_MIN' | 'MINOR' | 'ADULT'

/** Whole years from a YYYY-MM-DD birth date to `now` (local calendar dates). */
export function ageOn(isoDate: string, now: Date = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  let age = now.getFullYear() - y
  const month = now.getMonth() + 1
  if (month < m || (month === m && now.getDate() < d)) age -= 1
  return age
}

export function ageBand(isoDate: string, now: Date = new Date()): AgeBand {
  const age = ageOn(isoDate, now)
  return age < MIN_AGE ? 'UNDER_MIN' : age < ADULT_AGE ? 'MINOR' : 'ADULT'
}

/** A typed birth date (DD/MM/YYYY, or with dots or dashes) as YYYY-MM-DD; null when it is not a real past date. */
export function parseBirthDateInput(text: string, now: Date = new Date()): string | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim())
  if (!match) return null
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (iso > today || ageOn(iso, now) > 120) return null
  return iso
}

/** Puts the slashes in while digits are typed: 12041995 → 12/04/1995 (at most 8 digits). */
export function formatBirthDateTyping(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}
