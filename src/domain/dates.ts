export function parseUkDate(raw: string | null | undefined): string | null {
  if (raw == null) return null
  const value = raw.trim()
  if (!value) return null

  let match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[tT\s].*)?$/)
  if (match) return validIso(Number(match[1]), Number(match[2]), Number(match[3]))

  match = value.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/)
  if (match) return validIso(Number(match[1]), Number(match[2]), Number(match[3]))

  match = value.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/)
  if (match) {
    let year = Number(match[3])
    if (year < 100) year += year >= 70 ? 1900 : 2000
    return validIso(year, Number(match[2]), Number(match[1]))
  }

  return null
}

function validIso(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  if (year < 1900 || year > 2200) return null
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function isoDaysBefore(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

export function isoToDmy(iso: string, separator = '/'): string {
  const [year, month, day] = iso.split('-')
  return `${day}${separator}${month}${separator}${year}`
}

export function daysBetween(earlierIso: string, laterIso: string): number {
  const earlier = Date.parse(`${earlierIso}T00:00:00Z`)
  const later = Date.parse(`${laterIso}T00:00:00Z`)
  return Math.round((later - earlier) / 86_400_000)
}

export function formatUkDate(iso: string, month: 'short' | 'long' = 'short'): string {
  const [year, monthNumber, day] = iso.split('-').map(Number)
  if (!year || !monthNumber || !day) return iso
  const date = new Date(Date.UTC(year, monthNumber - 1, day))
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatPeriod(dates: string[]): string {
  if (!dates.length) return 'No dated entries'
  const sorted = [...dates].sort()
  const start = formatUkDate(sorted[0], 'long')
  const end = formatUkDate(sorted[sorted.length - 1], 'long')
  return start === end ? start : `${start} to ${end}`
}
