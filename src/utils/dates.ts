import type { ItineraryDay } from '../types/itinerary'

const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export interface FormattedDayDate {
  iso: string
  date: string
  shortDate: string
  weekday: string
  flightDate: string
}

/**
 * Parse a YYYY-MM-DD string into local year/month/day integers without timezone drift.
 */
export function parseIsoParts(
  iso: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

/**
 * Format a YYYY-MM-DD string into the itinerary's display formats.
 */
export function formatIsoDate(iso: string): FormattedDayDate | null {
  const parts = parseIsoParts(iso)
  if (!parts) return null
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day))
  if (
    d.getUTCFullYear() !== parts.year ||
    d.getUTCMonth() !== parts.month - 1 ||
    d.getUTCDate() !== parts.day
  ) {
    return null
  }
  const monthLong = MONTHS_LONG[parts.month - 1]
  const monthShort = MONTHS_SHORT[parts.month - 1]
  const weekday = WEEKDAYS_SHORT[d.getUTCDay()]

  return {
    iso,
    date: `${monthLong} ${parts.day}, ${parts.year}`,
    shortDate: `${monthShort} ${parts.day}`,
    weekday,
    flightDate: `${weekday}, ${monthShort} ${parts.day}, ${parts.year}`,
  }
}

/**
 * Add N calendar days to a YYYY-MM-DD string without timezone drift.
 */
export function addDaysToIso(iso: string, deltaDays: number): string | null {
  const parts = parseIsoParts(iso)
  if (!parts) return null
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays))
  const yyyy = String(d.getUTCFullYear()).padStart(4, '0')
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Best-effort parse of a human-readable date string (e.g. "February 6, 2027" or "Feb 6, 2027")
 * into YYYY-MM-DD for <input type="date">.
 */
export function parseDisplayDateToIso(displayDate: string): string {
  const trimmed = displayDate.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed

  const match = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(trimmed)
  if (match) {
    const rawMonth = match[1].toLowerCase()
    const day = Number(match[2])
    const year = Number(match[3])
    const monthIdx = MONTHS_LONG.findIndex(
      (m, i) =>
        m.toLowerCase() === rawMonth ||
        MONTHS_SHORT[i].toLowerCase() === rawMonth,
    )
    if (monthIdx >= 0 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = String(parsed.getFullYear()).padStart(4, '0')
    const mm = String(parsed.getMonth() + 1).padStart(2, '0')
    const dd = String(parsed.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  return ''
}

/**
 * Build consistent full and compact date ranges from a list of itinerary days.
 */
export function buildDateRangesFromDays(days: ItineraryDay[]): {
  dateRange: string
  shortDateRange: string
} {
  if (days.length === 0) {
    return { dateRange: '', shortDateRange: '' }
  }
  const first = days[0]
  const last = days[days.length - 1]
  const firstIso = parseDisplayDateToIso(first.date)
  const lastIso = parseDisplayDateToIso(last.date)
  const firstParts = firstIso ? parseIsoParts(firstIso) : null
  const lastParts = lastIso ? parseIsoParts(lastIso) : null

  if (firstParts && lastParts) {
    const fMonth = MONTHS_SHORT[firstParts.month - 1]
    const lMonth = MONTHS_SHORT[lastParts.month - 1]

    if (days.length === 1) {
      return {
        dateRange: `${fMonth} ${firstParts.day}, ${firstParts.year}`,
        shortDateRange: `${fMonth} ${firstParts.day}`,
      }
    }

    const sameYear = firstParts.year === lastParts.year
    const sameMonth = sameYear && firstParts.month === lastParts.month

    const dateRange = sameYear
      ? `${fMonth} ${firstParts.day} – ${lMonth} ${lastParts.day}, ${lastParts.year}`
      : `${fMonth} ${firstParts.day}, ${firstParts.year} – ${lMonth} ${lastParts.day}, ${lastParts.year}`

    const shortDateRange = sameMonth
      ? `${fMonth} ${firstParts.day}–${lastParts.day}`
      : `${fMonth} ${firstParts.day}–${lMonth} ${lastParts.day}`

    return { dateRange, shortDateRange }
  }

  return {
    dateRange:
      days.length === 1
        ? first.date
        : `${first.shortDate} – ${last.shortDate}`,
    shortDateRange:
      days.length === 1
        ? first.shortDate
        : `${first.shortDate}–${last.shortDate}`,
  }
}

/**
 * Recalculate every day's date, shortDate, weekday, and dayNumber sequentially from a start YYYY-MM-DD date.
 */
export function shiftAllDayDates(
  days: ItineraryDay[],
  startIso: string,
): ItineraryDay[] {
  return days.map((day, idx) => {
    const nextIso = addDaysToIso(startIso, idx)
    const formatted = nextIso ? formatIsoDate(nextIso) : null
    if (!formatted) {
      return { ...day, dayNumber: idx + 1 }
    }
    return {
      ...day,
      dayNumber: idx + 1,
      date: formatted.date,
      shortDate: formatted.shortDate,
      weekday: formatted.weekday,
    }
  })
}
