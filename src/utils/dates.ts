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
const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

export interface FormattedDayDate {
  iso: string
  date: string // e.g. "18 Jun 2027"
  shortDate: string // e.g. "18 Jun"
  weekday: string // e.g. "Friday"
  weekdayShort: string // e.g. "Fri"
  fullDisplay: string // e.g. "18 Jun 2027, Friday"
  flightDate: string // e.g. "18 Jun 2027, Friday"
}

/**
 * Parse a YYYY-MM-DD string into year/month/day integers without timezone drift.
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
 * Format a YYYY-MM-DD string into the itinerary's display formats ("18 Jun 2027, Friday").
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
  const monthShort = MONTHS_SHORT[parts.month - 1]
  const weekdayShort = WEEKDAYS_SHORT[d.getUTCDay()]
  const weekdayLong = WEEKDAYS_LONG[d.getUTCDay()]
  const dateStr = `${parts.day} ${monthShort} ${parts.year}`
  const fullDisplay = `${dateStr}, ${weekdayLong}`

  return {
    iso,
    date: dateStr,
    shortDate: `${parts.day} ${monthShort}`,
    weekday: weekdayLong,
    weekdayShort,
    fullDisplay,
    flightDate: fullDisplay,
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

function findMonthIndex(rawMonth: string): number {
  const lower = rawMonth.toLowerCase()
  return MONTHS_LONG.findIndex(
    (m, i) =>
      m.toLowerCase() === lower || MONTHS_SHORT[i].toLowerCase() === lower,
  )
}

/**
 * Best-effort parse of human-readable date strings:
 * - "2027-06-18"
 * - "18 Jun 2027" / "18 Jun 2027, Friday" / "18 June 2027"
 * - "June 18, 2027" / "Feb 6, 2027"
 */
export function parseDisplayDateToIso(displayDate: string): string {
  const trimmed = displayDate.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed

  // Strip trailing ", Friday" or leading "Fri, "
  const cleaned = trimmed
    .replace(/,\s*(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/i, '')
    .replace(/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Wed|Thu|Fri|Sat),?\s+/i, '')
    .trim()

  // DD Mon YYYY (e.g. "18 Jun 2027" or "6 February 2027")
  const dmy = /^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/.exec(cleaned)
  if (dmy) {
    const day = Number(dmy[1])
    const monthIdx = findMonthIndex(dmy[2])
    const year = Number(dmy[3])
    if (monthIdx >= 0 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  // Month DD, YYYY (e.g. "February 6, 2027" or "Jun 18, 2027")
  const mdy = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(cleaned)
  if (mdy) {
    const monthIdx = findMonthIndex(mdy[1])
    const day = Number(mdy[2])
    const year = Number(mdy[3])
    if (monthIdx >= 0 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const parsed = new Date(cleaned)
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = String(parsed.getFullYear()).padStart(4, '0')
    const mm = String(parsed.getMonth() + 1).padStart(2, '0')
    const dd = String(parsed.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  return ''
}

/**
 * Format any ItineraryDay's date as "18 Jun 2027, Friday".
 */
export function formatDayDisplayDate(day: Pick<ItineraryDay, 'date' | 'weekday'>): string {
  const iso = parseDisplayDateToIso(day.date)
  if (iso) {
    const fmt = formatIsoDate(iso)
    if (fmt) return fmt.fullDisplay
  }
  return day.weekday ? `${day.date}, ${day.weekday}` : day.date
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
        dateRange: `${firstParts.day} ${fMonth} ${firstParts.year}`,
        shortDateRange: `${firstParts.day} ${fMonth}`,
      }
    }

    const sameYear = firstParts.year === lastParts.year
    const sameMonth = sameYear && firstParts.month === lastParts.month

    const dateRange = sameYear
      ? `${firstParts.day} ${fMonth} – ${lastParts.day} ${lMonth} ${lastParts.year}`
      : `${firstParts.day} ${fMonth} ${firstParts.year} – ${lastParts.day} ${lMonth} ${lastParts.year}`

    const shortDateRange = sameMonth
      ? `${firstParts.day}–${lastParts.day} ${fMonth}`
      : `${firstParts.day} ${fMonth}–${lastParts.day} ${lMonth}`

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

/**
 * Normalize a time string (e.g. "08:30", "8:30", "8.30am", "2:15 pm") to 24-hour "HH:mm"
 * suitable for `<input type="time">`. Returns "" if empty or unparseable.
 */
export function normalizeSetOffTimeTo24h(raw?: string): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const ampmMatch = /^(\d{1,2})[:.](\d{2})\s*(am|pm)$/i.exec(trimmed)
  if (ampmMatch) {
    const rawHour = Number(ampmMatch[1])
    const minute = Number(ampmMatch[2])
    const period = ampmMatch[3].toLowerCase()
    if (rawHour < 1 || rawHour > 12 || minute < 0 || minute > 59) return ''
    let hour24 = rawHour % 12
    if (period === 'pm') hour24 += 12
    return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  }

  const h24Match = /^(\d{1,2})[:.](\d{2})$/.exec(trimmed)
  if (h24Match) {
    const hour24 = Number(h24Match[1])
    const minute = Number(h24Match[2])
    if (hour24 < 0 || hour24 > 23 || minute < 0 || minute > 59) return ''
    return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  }

  return ''
}

/**
 * Format a set-off time (e.g. "08:30", "13:05") as "8.30am", "1.05pm", etc.
 * Returns "" if the input is blank.
 */
export function formatSetOffTime(raw?: string): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const normalized = normalizeSetOffTimeTo24h(trimmed)
  if (!normalized) return trimmed

  const [hourStr, minuteStr] = normalized.split(':')
  const hour24 = Number(hourStr)
  const period = hour24 >= 12 ? 'pm' : 'am'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${hour12}.${minuteStr}${period}`
}
