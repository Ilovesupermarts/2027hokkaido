import type {
  ItineraryDay,
  ItineraryStop,
  StopOperatingHours,
  VisitDayOpenStatus,
} from '../types/itinerary'
import { parseDisplayDateToIso, parseIsoParts } from './dates'
import {
  googleFetchPlaceOpeningHours,
  hasGoogleMapsApiKey,
} from './googleMaps'

export const VISIT_DAY_OPEN_LABEL = 'Opened during day of visit'
export const VISIT_DAY_CLOSED_LABEL = 'Closed during day of visit'

const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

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

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'] as const

const WEEKDAY_TOKEN_MAP: Record<string, number> = {
  su: 0,
  sun: 0,
  sunday: 0,
  sundays: 0,
  '日': 0,
  '日曜': 0,
  '日曜日': 0,
  mo: 1,
  mon: 1,
  monday: 1,
  mondays: 1,
  '月': 1,
  '月曜': 1,
  '月曜日': 1,
  tu: 2,
  tue: 2,
  tues: 2,
  tuesday: 2,
  tuesdays: 2,
  '火': 2,
  '火曜': 2,
  '火曜日': 2,
  we: 3,
  wed: 3,
  weds: 3,
  wednesday: 3,
  wednesdays: 3,
  '水': 3,
  '水曜': 3,
  '水曜日': 3,
  th: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  thursdays: 4,
  '木': 4,
  '木曜': 4,
  '木曜日': 4,
  fr: 5,
  fri: 5,
  friday: 5,
  fridays: 5,
  '金': 5,
  '金曜': 5,
  '金曜日': 5,
  sa: 6,
  sat: 6,
  saturday: 6,
  saturdays: 6,
  '土': 6,
  '土曜': 6,
  '土曜日': 6,
}

const MONTH_TOKEN_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

export interface VisitDateInfo {
  iso: string
  year: number
  month: number // 1-12
  day: number // 1-31
  weekday: number // 0=Sun..6=Sat
  weekdayLong: string
  weekdayShort: string
  nthOfMonth: number // 1-5
  ordinalNth: string // "1st".."5th"
  isLastOfMonth: boolean
  summaryLabel: string // e.g. "Tue, 22 Jun 2027 (4th Tuesday of Jun)"
}

export interface RuleEvaluationResult {
  status: VisitDayOpenStatus | null
  matchedReason?: string
}

export interface ResolvedVisitDayStatus {
  status: VisitDayOpenStatus
  label: string
  reason?: string
  dayHours?: string
  hoursSummary?: string
  closedRule?: string
  notes?: string
  source?: string
  websiteUrl?: string
  visitDateLabel?: string
  isManualOverride: boolean
}

export function getVisitDateInfo(dayDate: string): VisitDateInfo | null {
  const iso = parseDisplayDateToIso(dayDate)
  if (!iso) return null
  const parts = parseIsoParts(iso)
  if (!parts) return null

  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day))
  if (
    dt.getUTCFullYear() !== parts.year ||
    dt.getUTCMonth() !== parts.month - 1 ||
    dt.getUTCDate() !== parts.day
  ) {
    return null
  }

  const weekday = dt.getUTCDay()
  const weekdayLong = WEEKDAYS_LONG[weekday]
  const weekdayShort = WEEKDAYS_SHORT[weekday]
  const monthShort = MONTHS_SHORT[parts.month - 1]
  const nthOfMonth = Math.ceil(parts.day / 7)
  const ordinalNth = ORDINALS[nthOfMonth - 1] ?? `${nthOfMonth}th`
  const daysInMonth = new Date(Date.UTC(parts.year, parts.month, 0)).getUTCDate()
  const isLastOfMonth = parts.day + 7 > daysInMonth

  return {
    iso,
    year: parts.year,
    month: parts.month,
    day: parts.day,
    weekday,
    weekdayLong,
    weekdayShort,
    nthOfMonth,
    ordinalNth,
    isLastOfMonth,
    summaryLabel: `${weekdayShort}, ${parts.day} ${monthShort} ${parts.year} (${ordinalNth} ${weekdayLong} of ${monthShort})`,
  }
}

function parseWeekdayToken(token: string): number | null {
  const clean = token.trim().toLowerCase().replace(/\.$/, '')
  return clean in WEEKDAY_TOKEN_MAP ? WEEKDAY_TOKEN_MAP[clean] : null
}

function parseMonthToken(token: string): number | null {
  const clean = token.trim().toLowerCase().replace(/\.$/, '')
  return clean in MONTH_TOKEN_MAP ? MONTH_TOKEN_MAP[clean] : null
}

function expandWeekdayRange(start: number, end: number): number[] {
  const days: number[] = []
  let curr = start
  for (let i = 0; i < 7; i += 1) {
    days.push(curr)
    if (curr === end) break
    curr = (curr + 1) % 7
  }
  return days
}

function mmddKey(month: number, day: number): number {
  return month * 100 + day
}

function isDateInMmddRange(
  month: number,
  day: number,
  startMonth: number,
  startDay: number,
  endMonth: number,
  endDay: number,
): boolean {
  const target = mmddKey(month, day)
  const start = mmddKey(startMonth, startDay)
  const end = mmddKey(endMonth, endDay)
  if (start <= end) {
    return target >= start && target <= end
  }
  // Wraps across year end (e.g., Dec 31 – Jan 3 or Nov – Apr)
  return target >= start || target <= end
}

/**
 * Checks whether a visit date falls within a date/month scope string such as:
 * "Nov-Apr", "Jan-Jun, Oct-Nov", "Jan 1-Mar 19", "12/31-1/3", "Nov 9-13",
 * "Dec 30-Jan 1", "Jun 13", "11月10日〜11月14日".
 */
function matchesDateOrMonthRanges(
  text: string,
  dateInfo: VisitDateInfo,
): { hasDateSpec: boolean; matched: boolean } {
  const normalized = text
    .replace(/[–—〜～~]/g, '-')
    .replace(/(\d{1,2})月(\d{1,2})日?/g, '$1/$2')
    .replace(/(\d{1,2})月/g, (_, m: string) => {
      const idx = Number(m) - 1
      return idx >= 0 && idx < 12 ? MONTHS_SHORT[idx] : `${m}月`
    })

  let hasDateSpec = false
  let matched = false

  // 1. Numeric slash range: "12/31-1/3" or single "1/1"
  const slashRangeRe = /\b(\d{1,2})\/(\d{1,2})(?:\s*-\s*(\d{1,2})\/(\d{1,2}))?\b/g
  for (const m of normalized.matchAll(slashRangeRe)) {
    const sm = Number(m[1])
    const sd = Number(m[2])
    const em = m[3] ? Number(m[3]) : sm
    const ed = m[4] ? Number(m[4]) : sd
    if (sm >= 1 && sm <= 12 && sd >= 1 && sd <= 31 && em >= 1 && em <= 12 && ed >= 1 && ed <= 31) {
      hasDateSpec = true
      if (isDateInMmddRange(dateInfo.month, dateInfo.day, sm, sd, em, ed)) {
        matched = true
      }
    }
  }

  // 2. Named month + day range or single day: "Dec 31-Jan 3", "Jan 1-2", "Nov 9-13", "Jun 13", "Nov 10, 11, 12"
  const monthDayRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:\s*-\s*(?:(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+)?(\d{1,2}))?(?:\s*,\s*(\d{1,2}(?:\s*,\s*\d{1,2})*))?/gi
  for (const m of normalized.matchAll(monthDayRe)) {
    const sm = parseMonthToken(m[1])
    const sd = Number(m[2])
    if (!sm || sd < 1 || sd > 31) continue
    hasDateSpec = true

    if (m[4]) {
      const em = m[3] ? parseMonthToken(m[3]) ?? sm : sm
      const ed = Number(m[4])
      if (ed >= 1 && ed <= 31 && isDateInMmddRange(dateInfo.month, dateInfo.day, sm, sd, em, ed)) {
        matched = true
      }
    } else {
      if (dateInfo.month === sm && dateInfo.day === sd) {
        matched = true
      }
      if (m[5]) {
        const extraDays = m[5]
          .split(',')
          .map((d) => Number(d.trim()))
          .filter((d) => d >= 1 && d <= 31)
        if (dateInfo.month === sm && extraDays.includes(dateInfo.day)) {
          matched = true
        }
      }
    }
  }

  // 3. Month-only ranges or single months: "Nov-Apr", "Jan-Jun", "Oct-Nov", "June"
  // Strip already-matched "Mon DD" fragments first so we don't misread "Dec 31-Jan 3" as full Dec-Jan!
  const withoutMonthDays = normalized.replace(monthDayRe, ' ')
  const monthOnlyRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*-\s*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))?\b/gi
  for (const m of withoutMonthDays.matchAll(monthOnlyRe)) {
    const sm = parseMonthToken(m[1])
    if (!sm) continue
    const em = m[2] ? parseMonthToken(m[2]) ?? sm : sm
    hasDateSpec = true
    if (isDateInMmddRange(dateInfo.month, dateInfo.day, sm, 1, em, 31)) {
      matched = true
    }
  }

  return { hasDateSpec, matched }
}

function parseWeekdaySet(text: string): Set<number> {
  const result = new Set<number>()
  const normalized = text.replace(/[–—〜～~]/g, '-')

  // English / OSM weekday ranges: "Tue-Thu", "Mo-Fr", "Fri-Sun"
  const enRangeRe =
    /\b(sun(?:day)?s?|mon(?:day)?s?|tues?(?:day)?s?|wed(?:s|nesday)?s?|thu(?:r|rs|rsday)?s?|fri(?:day)?s?|sat(?:urday)?s?|su|mo|tu|we|th|fr|sa)\s*-\s*(sun(?:day)?s?|mon(?:day)?s?|tues?(?:day)?s?|wed(?:s|nesday)?s?|thu(?:r|rs|rsday)?s?|fri(?:day)?s?|sat(?:urday)?s?|su|mo|tu|we|th|fr|sa)\b/gi
  for (const m of normalized.matchAll(enRangeRe)) {
    const s = parseWeekdayToken(m[1])
    const e = parseWeekdayToken(m[2])
    if (s !== null && e !== null) {
      for (const wd of expandWeekdayRange(s, e)) result.add(wd)
    }
  }

  // Japanese weekday ranges: "火-木", "月-水"
  const jpRangeRe = /([日月火水木金土])曜?日?\s*-\s*([日月火水木金土])曜?日?/g
  for (const m of normalized.matchAll(jpRangeRe)) {
    const s = parseWeekdayToken(m[1])
    const e = parseWeekdayToken(m[2])
    if (s !== null && e !== null) {
      for (const wd of expandWeekdayRange(s, e)) result.add(wd)
    }
  }

  // Individual English / OSM weekdays
  const enSingleRe =
    /\b(sun(?:day)?s?|mon(?:day)?s?|tues?(?:day)?s?|wed(?:s|nesday)?s?|thu(?:r|rs|rsday)?s?|fri(?:day)?s?|sat(?:urday)?s?|su|mo|tu|we|th|fr|sa)\b/gi
  for (const m of normalized.matchAll(enSingleRe)) {
    const wd = parseWeekdayToken(m[1])
    if (wd !== null) result.add(wd)
  }

  // Individual Japanese weekdays: "水曜", "火・水定休", "毎週木曜日"
  const jpSingleRe = /([日月火水木金土])(?:曜|曜日|(?=[・,、\s]|定休|休))/g
  for (const m of normalized.matchAll(jpSingleRe)) {
    const wd = parseWeekdayToken(m[1])
    if (wd !== null) result.add(wd)
  }

  return result
}

interface NthWeekdayMatch {
  weekday: number
  ordinals: number[] // 1..5 or -1 for last
  monthFilter?: number
  raw: string
}

function extractNthWeekdayClosures(clause: string): NthWeekdayMatch[] {
  const matches: NthWeekdayMatch[] = []

  // 1. OSM syntax: "Tu[3] off", "Mo[1,3] off", "We[-1] off"
  const osmRe =
    /\b(su|mo|tu|we|th|fr|sa)\s*\[([0-9,\s-]+)\]\s*(?:off|closed)/gi
  for (const m of clause.matchAll(osmRe)) {
    const wd = parseWeekdayToken(m[1])
    if (wd === null) continue
    const ords = m[2]
      .split(',')
      .map((n) => Number(n.trim()))
      .filter((n) => (n >= 1 && n <= 5) || n === -1)
    if (ords.length > 0) {
      matches.push({ weekday: wd, ordinals: ords, raw: m[0].trim() })
    }
  }

  // 2. English syntax: "3rd Tuesday", "1st & 3rd Mon", "2nd and 4th Wed", "last Monday", "2nd Sun of Jun"
  const enNthRe =
    /\b((?:(?:1st|2nd|3rd|4th|5th|first|second|third|fourth|fifth|last)(?:\s*(?:&|and|,|\/)\s*)?)+)\s+(sun(?:day)?s?|mon(?:day)?s?|tues?(?:day)?s?|wed(?:s|nesday)?s?|thu(?:r|rs|rsday)?s?|fri(?:day)?s?|sat(?:urday)?s?)(?:\s+of\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))?/gi
  const ordWordMap: Record<string, number> = {
    '1st': 1,
    first: 1,
    '2nd': 2,
    second: 2,
    '3rd': 3,
    third: 3,
    '4th': 4,
    fourth: 4,
    '5th': 5,
    fifth: 5,
    last: -1,
  }
  for (const m of clause.matchAll(enNthRe)) {
    const wd = parseWeekdayToken(m[2])
    if (wd === null) continue
    const ordTokens = m[1]
      .toLowerCase()
      .match(/1st|2nd|3rd|4th|5th|first|second|third|fourth|fifth|last/g)
    const ords = (ordTokens ?? [])
      .map((t) => ordWordMap[t])
      .filter((n): n is number => typeof n === 'number')
    const monthFilter = m[3] ? parseMonthToken(m[3]) ?? undefined : undefined
    if (ords.length > 0) {
      matches.push({
        weekday: wd,
        ordinals: ords,
        monthFilter,
        raw: m[0].trim(),
      })
    }
  }

  // 3. Japanese syntax: "第3火曜", "第1・第3月曜日", "第2・4水曜", "最終月曜"
  const jpNthRe =
    /(?:(最終)|第([1-5１-５](?:[・,、/第\s]+[1-5１-５])*))\s*([日月火水木金土])曜?日?/g
  for (const m of clause.matchAll(jpNthRe)) {
    const wd = parseWeekdayToken(m[3])
    if (wd === null) continue
    const ords: number[] = []
    if (m[1]) {
      ords.push(-1)
    } else if (m[2]) {
      const normalizedNums = m[2].replace(/[１-５]/g, (c) =>
        String.fromCharCode(c.charCodeAt(0) - 0xfee0),
      )
      for (const n of normalizedNums.match(/[1-5]/g) ?? []) {
        ords.push(Number(n))
      }
    }
    if (ords.length > 0) {
      matches.push({ weekday: wd, ordinals: ords, raw: m[0].trim() })
    }
  }

  return matches
}

function isExplicitlyAlwaysOpenClause(clause: string): boolean {
  const lower = clause.trim().toLowerCase()
  return (
    /^(?:open\s+daily|open\s+year[- ]?round|daily|none|no\s+regular\s+(?:holidays?|closures?)|24\/7|year[- ]?round)$/i.test(
      lower,
    ) || /^(?:年中無休|無休|定休日なし|休みなし|毎日営業)$/.test(clause.trim())
  )
}

/**
 * Evaluates a structured `closedRule` string against a specific visit date.
 * Handles weekly closures, nth-weekday-of-month rules (e.g. "3rd Tue", "第3火曜", "Tu[3] off"),
 * seasonal qualifiers ("Wed (Nov-Apr)"), fixed holiday dates ("Dec 31-Jan 3"),
 * open-only weekday schedules ("Open Mon, Fri-Sun"), and seasonal open windows ("Open Apr 24-Nov 20").
 */
export function evaluateClosedRuleForDate(
  closedRule: string,
  dateInfo: VisitDateInfo,
): RuleEvaluationResult {
  const trimmed = closedRule.trim()
  if (!trimmed) return { status: null }

  const rawClauses = trimmed
    .split(/[;\n]+/)
    .map((c) => c.trim())
    .filter(Boolean)

  if (rawClauses.length === 0) return { status: null }

  let sawAnyRecognizedRule = false

  for (const clause of rawClauses) {
    if (isExplicitlyAlwaysOpenClause(clause)) {
      sawAnyRecognizedRule = true
      continue
    }

    // Check optional seasonal / month scope in parentheses: e.g. "(Nov-Apr)" or "(Jan-Jun, Oct-Nov)"
    const parenMatches = Array.from(clause.matchAll(/\(([^)]+)\)/g))
    let seasonalScopeFailed = false
    let clauseWithoutSeasonalParens = clause
    for (const pm of parenMatches) {
      const inner = pm[1].trim()
      const scope = matchesDateOrMonthRanges(inner, dateInfo)
      if (scope.hasDateSpec) {
        sawAnyRecognizedRule = true
        clauseWithoutSeasonalParens = clauseWithoutSeasonalParens
          .replace(pm[0], ' ')
          .trim()
        if (!scope.matched) {
          seasonalScopeFailed = true
        }
      }
    }
    if (seasonalScopeFailed) {
      // Seasonal closure rule does not apply during this visit date's season
      continue
    }

    const activeText = clauseWithoutSeasonalParens

    // "Open ..." positive-allowlist rules:
    // - Seasonal open window: "Open Apr 24-Nov 20" or "Open May-Oct"
    // - Open-days-only schedule: "Open Mon, Fri-Sun"
    if (/^open\b/i.test(activeText) && !/\b(?:off|closed)\b/i.test(activeText)) {
      const openBody = activeText.replace(/^open\b\s*/i, '').trim()
      const openWeekdays = parseWeekdaySet(openBody)
      const openDates = matchesDateOrMonthRanges(openBody, dateInfo)

      if (openDates.hasDateSpec) {
        sawAnyRecognizedRule = true
        if (!openDates.matched) {
          return {
            status: 'closed',
            matchedReason: `Outside operating season (${clause})`,
          }
        }
      }
      if (openWeekdays.size > 0) {
        sawAnyRecognizedRule = true
        if (!openWeekdays.has(dateInfo.weekday)) {
          return {
            status: 'closed',
            matchedReason: `Not open on ${dateInfo.weekdayLong} (${clause})`,
          }
        }
      }
      continue
    }

    // OSM-style positive opening_hours snippet with explicit "off" tokens:
    // e.g. "Mo-Fr 09:00-17:00" without "off" -> check if visit weekday is listed!
    if (
      /\b\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\b/.test(activeText) &&
      !/\b(?:off|closed)\b/i.test(activeText)
    ) {
      const osmDays = parseWeekdaySet(activeText)
      if (osmDays.size > 0) {
        sawAnyRecognizedRule = true
        if (!osmDays.has(dateInfo.weekday)) {
          return {
            status: 'closed',
            matchedReason: `Closed on ${dateInfo.weekdayLong} (${clause})`,
          }
        }
        continue
      }
    }

    // Nth-weekday-of-month closures: e.g. "Closed 3rd Tuesday", "1st & 3rd Mon", "第3火曜", "Tu[3] off"
    const nthMatches = extractNthWeekdayClosures(activeText)
    if (nthMatches.length > 0) {
      sawAnyRecognizedRule = true
      for (const nm of nthMatches) {
        if (nm.monthFilter && nm.monthFilter !== dateInfo.month) continue
        if (nm.weekday !== dateInfo.weekday) continue
        const matchesOrdinal =
          nm.ordinals.includes(dateInfo.nthOfMonth) ||
          (nm.ordinals.includes(-1) && dateInfo.isLastOfMonth)
        if (matchesOrdinal) {
          return {
            status: 'closed',
            matchedReason: `Closed on ${dateInfo.ordinalNth} ${dateInfo.weekdayLong} (${clause})`,
          }
        }
      }
      // Do not fall through to generic weekday matching for this nth-weekday clause!
      continue
    }

    // Regular weekday closures: e.g. "Closed Wednesdays", "Tue-Thu", "Wed", "毎週水曜", "We off"
    // Strip explicit date tokens first so "May" doesn't confuse anything and weekday checks stay exact
    const weekdays = parseWeekdaySet(activeText)
    if (weekdays.size > 0) {
      sawAnyRecognizedRule = true
      if (weekdays.has(dateInfo.weekday)) {
        return {
          status: 'closed',
          matchedReason: `Closed on ${dateInfo.weekdayLong} (${clause})`,
        }
      }
      continue
    }

    // Fixed calendar date / date-range closures: e.g. "Dec 31-Jan 3", "Jan 1-2", "Nov 9-13"
    const dateRange = matchesDateOrMonthRanges(activeText, dateInfo)
    if (dateRange.hasDateSpec) {
      sawAnyRecognizedRule = true
      if (dateRange.matched) {
        return {
          status: 'closed',
          matchedReason: `Closed on ${dateInfo.iso} (${clause})`,
        }
      }
      continue
    }
  }

  return {
    status: sawAnyRecognizedRule ? 'open' : null,
  }
}

/**
 * Evaluates Google Places API `weekdayDescriptions` (e.g. ["Monday: 9:00 AM – 5:00 PM", "Tuesday: Closed", ...])
 * for the visit date's weekday.
 */
export function evaluateWeekdayDescriptionsForDate(
  weekdayDescriptions: string[] | undefined,
  dateInfo: VisitDateInfo,
): { status: VisitDayOpenStatus | null; dayHours?: string } {
  if (!weekdayDescriptions || weekdayDescriptions.length === 0) {
    return { status: null }
  }

  const targetLong = dateInfo.weekdayLong.toLowerCase()
  const targetShort = dateInfo.weekdayShort.toLowerCase()
  const jpDayChars = ['日', '月', '火', '水', '木', '金', '土']
  const targetJp = `${jpDayChars[dateInfo.weekday]}曜日`

  const matchedLine = weekdayDescriptions.find((line) => {
    const lower = line.trim().toLowerCase()
    return (
      lower.startsWith(`${targetLong}:`) ||
      lower.startsWith(`${targetShort}:`) ||
      line.trim().startsWith(`${targetJp}:`) ||
      line.trim().startsWith(`${targetJp}：`)
    )
  })

  if (!matchedLine) return { status: null }

  const colonIdx = matchedLine.search(/[:：]/)
  const valuePart =
    colonIdx >= 0 ? matchedLine.slice(colonIdx + 1).trim() : matchedLine.trim()

  if (!valuePart) return { status: null }

  if (/^(?:closed|休業|定休日)$/i.test(valuePart) || /\bclosed\b/i.test(valuePart)) {
    return { status: 'closed', dayHours: valuePart }
  }

  return { status: 'open', dayHours: valuePart }
}

/**
 * Derives a compact human-readable closure rule from Google Places 7-day `weekdayDescriptions`.
 */
export function deriveClosedRuleFromWeekdayDescriptions(
  weekdayDescriptions: string[],
): string {
  if (weekdayDescriptions.length === 0) return ''
  const closedDays: string[] = []
  const openCount = weekdayDescriptions.filter((line) => {
    const colonIdx = line.search(/[:：]/)
    const dayLabel = colonIdx >= 0 ? line.slice(0, colonIdx).trim() : ''
    const value = colonIdx >= 0 ? line.slice(colonIdx + 1).trim() : ''
    if (/^(?:closed|休業|定休日)$/i.test(value) || /\bclosed\b/i.test(value)) {
      const wd = parseWeekdayToken(dayLabel)
      if (wd !== null) closedDays.push(WEEKDAYS_SHORT[wd])
      return false
    }
    return Boolean(value)
  }).length

  if (closedDays.length > 0) {
    return `Closed ${closedDays.join(', ')}`
  }
  if (openCount >= 7) {
    return 'Open daily'
  }
  return ''
}

/**
 * Summarizes 7-day Google Places `weekdayDescriptions` into a concise single-line string.
 */
export function summarizeWeekdayDescriptions(
  weekdayDescriptions: string[],
): string {
  if (weekdayDescriptions.length === 0) return ''
  const hoursList = weekdayDescriptions
    .map((line) => {
      const idx = line.search(/[:：]/)
      return idx >= 0 ? line.slice(idx + 1).trim() : ''
    })
    .filter(Boolean)

  if (hoursList.length === 0) return ''
  const unique = Array.from(new Set(hoursList))
  if (unique.length === 1) {
    return unique[0].toLowerCase() === 'open 24 hours'
      ? 'Open 24 hours daily'
      : `${unique[0]} daily`
  }
  const openHours = unique.filter((h) => !/\bclosed\b/i.test(h))
  if (openHours.length === 1) {
    return openHours[0]
  }
  return hoursList[0]
}

/**
 * Resolves the live Opened / Closed status of a stop against its day of visit.
 * Dynamically re-evaluates `closedRule` and `weekdayDescriptions` against `day.date`
 * unless `manualOverride` is set.
 */
export function resolveStopVisitDayStatus(
  stop: Pick<ItineraryStop, 'operatingHours'>,
  day: Pick<ItineraryDay, 'date' | 'weekday'>,
): ResolvedVisitDayStatus | null {
  const oh = stop.operatingHours
  if (!oh) return null

  const dateInfo = getVisitDateInfo(day.date)
  const weekdayEval = dateInfo
    ? evaluateWeekdayDescriptionsForDate(oh.weekdayDescriptions, dateInfo)
    : { status: null }

  let resolvedStatus: VisitDayOpenStatus | null = null
  let reason: string | undefined

  if (oh.manualOverride && oh.status) {
    resolvedStatus = oh.status
  } else if (dateInfo) {
    const ruleEval = oh.closedRule
      ? evaluateClosedRuleForDate(oh.closedRule, dateInfo)
      : { status: null }

    if (ruleEval.status === 'closed') {
      resolvedStatus = 'closed'
      reason = ruleEval.matchedReason
    } else if (weekdayEval.status === 'closed') {
      resolvedStatus = 'closed'
      reason = `Closed on ${dateInfo.weekdayLong} (Google Maps hours)`
    } else if (ruleEval.status === 'open' || weekdayEval.status === 'open') {
      resolvedStatus = 'open'
    } else if (oh.status) {
      resolvedStatus = oh.status
    }
  } else if (oh.status) {
    resolvedStatus = oh.status
  }

  if (!resolvedStatus) return null

  return {
    status: resolvedStatus,
    label:
      resolvedStatus === 'open'
        ? VISIT_DAY_OPEN_LABEL
        : VISIT_DAY_CLOSED_LABEL,
    reason,
    dayHours: weekdayEval.dayHours,
    hoursSummary: oh.hoursSummary?.trim() || undefined,
    closedRule: oh.closedRule?.trim() || undefined,
    notes: oh.notes?.trim() || undefined,
    source: oh.source?.trim() || undefined,
    websiteUrl: oh.websiteUrl?.trim() || undefined,
    visitDateLabel: dateInfo?.summaryLabel,
    isManualOverride: Boolean(oh.manualOverride),
  }
}

export interface OsmOpeningHoursResult {
  openingHours: string
  website?: string
  matchedName?: string
}

/**
 * Free, zero-API-key lookup of OpenStreetMap `opening_hours` tags near the stop's
 * coordinates via Overpass API. OSM `opening_hours` frequently captures monthly rules
 * like `Tu[3] off` (3rd Tuesday closed) and seasonal ranges.
 */
export async function fetchOsmOpeningHours(
  target: {
    title: string
    japaneseName?: string
    lat?: number
    lng?: number
  },
  signal?: AbortSignal,
): Promise<OsmOpeningHoursResult | null> {
  if (
    typeof target.lat !== 'number' ||
    typeof target.lng !== 'number' ||
    !Number.isFinite(target.lat) ||
    !Number.isFinite(target.lng) ||
    (target.lat === 0 && target.lng === 0)
  ) {
    return null
  }

  const query = `[out:json][timeout:10];(node["opening_hours"](around:120,${target.lat},${target.lng});way["opening_hours"](around:120,${target.lat},${target.lng}););out center tags 15;`

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal,
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      elements?: {
        lat?: number
        lon?: number
        center?: { lat?: number; lon?: number }
        tags?: Record<string, string>
      }[]
    }

    const elements = data.elements ?? []
    if (elements.length === 0) return null

    const needleParts = [target.title, target.japaneseName ?? '']
      .join(' ')
      .toLowerCase()
      .split(/[\s()（）・,/]+/)
      .filter((w) => w.length >= 2)

    let best: { score: number; result: OsmOpeningHoursResult } | null = null

    for (const el of elements) {
      const tags = el.tags
      const oh = tags?.opening_hours?.trim()
      if (!oh) continue
      const names = [tags?.name, tags?.['name:en'], tags?.['name:ja']]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      const elLat = el.lat ?? el.center?.lat ?? target.lat
      const elLng = el.lon ?? el.center?.lon ?? target.lng
      const distDeg = Math.hypot(elLat - target.lat, elLng - target.lng)

      let nameMatches = 0
      for (const part of needleParts) {
        if (names.includes(part)) nameMatches += 1
      }

      // Require either a name match OR very close proximity (~35m)
      if (nameMatches === 0 && distDeg > 0.00035) continue

      const score = nameMatches * 10 - distDeg * 10000
      if (!best || score > best.score) {
        best = {
          score,
          result: {
            openingHours: oh,
            website: tags?.website || tags?.['contact:website'] || undefined,
            matchedName: tags?.name || tags?.['name:en'] || undefined,
          },
        }
      }
    }

    return best?.result ?? null
  } catch {
    return null
  }
}

export interface StopHoursLookupResult {
  operatingHours: StopOperatingHours
  resolvedPlaceId?: string
  sourceLabel: string
  warning?: string
}

/**
 * Automated client-side operating-hours check for any stop input in Admin Studio.
 * Combines Google Maps Places API (New) (if API key is configured) and OpenStreetMap
 * Overpass `opening_hours` (free, supports nth-weekday rules like `Tu[3] off`),
 * then evaluates the result against the visit date.
 */
export async function checkStopOperatingHours(
  target: {
    placeId?: string
    title: string
    japaneseName?: string
    location?: string
    lat?: number
    lng?: number
    existing?: StopOperatingHours
  },
  dayDate: string,
  options: {
    forceRefresh?: boolean
    signal?: AbortSignal
  } = {},
): Promise<StopHoursLookupResult> {
  const dateInfo = getVisitDateInfo(dayDate)
  const todayIso = new Date().toISOString().slice(0, 10)

  const [googleRes, osmRes] = await Promise.all([
    hasGoogleMapsApiKey()
      ? googleFetchPlaceOpeningHours(
          {
            placeId: target.placeId,
            title: target.title,
            japaneseName: target.japaneseName,
            location: target.location,
            lat: target.lat,
            lng: target.lng,
          },
          { forceRefresh: options.forceRefresh, signal: options.signal },
        )
      : Promise.resolve(null),
    fetchOsmOpeningHours(
      {
        title: target.title,
        japaneseName: target.japaneseName,
        lat: target.lat,
        lng: target.lng,
      },
      options.signal,
    ),
  ])

  const weekdayDescriptions = googleRes?.weekdayDescriptions ?? []
  const websiteUrl =
    googleRes?.websiteUri || osmRes?.website || target.existing?.websiteUrl

  const isPermanentlyOrTempClosed =
    googleRes?.businessStatus === 'CLOSED_PERMANENTLY' ||
    googleRes?.businessStatus === 'CLOSED_TEMPORARILY'

  const googleDerivedRule =
    deriveClosedRuleFromWeekdayDescriptions(weekdayDescriptions)

  // Prefer an OSM rule if it includes nth-weekday/seasonal syntax (e.g. "Tu[3] off"),
  // otherwise keep any user-entered nth-weekday rule, or fall back to Google/OSM rule.
  const osmHasMonthlyOrOffRule = Boolean(
    osmRes?.openingHours &&
      (/\[[0-9,-]+\]/.test(osmRes.openingHours) || /\boff\b/i.test(osmRes.openingHours)),
  )
  const existingHasNthOrSeasonalRule = Boolean(
    target.existing?.closedRule &&
      /(?:1st|2nd|3rd|4th|5th|last|第[1-5１-５]|最終|\([A-Za-z0-9/,\s-]+\))/i.test(
        target.existing.closedRule,
      ),
  )

  const closedRule = existingHasNthOrSeasonalRule
    ? target.existing?.closedRule ?? ''
    : osmHasMonthlyOrOffRule && osmRes
      ? osmRes.openingHours
      : googleDerivedRule || osmRes?.openingHours || target.existing?.closedRule || ''

  const hoursSummary =
    summarizeWeekdayDescriptions(weekdayDescriptions) ||
    osmRes?.openingHours ||
    target.existing?.hoursSummary ||
    ''

  const sources: string[] = []
  if (googleRes && weekdayDescriptions.length > 0) sources.push('Google Maps')
  if (osmRes?.openingHours) sources.push('OpenStreetMap')
  const sourceLabel = sources.join(' + ') || 'Needs manual verification'

  let evaluatedStatus: VisitDayOpenStatus | undefined
  if (isPermanentlyOrTempClosed) {
    evaluatedStatus = 'closed'
  } else if (dateInfo) {
    const tempStop: Pick<ItineraryStop, 'operatingHours'> = {
      operatingHours: {
        hoursSummary,
        closedRule,
        weekdayDescriptions:
          weekdayDescriptions.length > 0 ? weekdayDescriptions : undefined,
      },
    }
    const resolved = resolveStopVisitDayStatus(tempStop, {
      date: dayDate,
      weekday: dateInfo.weekdayLong,
    })
    evaluatedStatus = resolved?.status
  }

  let warning: string | undefined
  if (isPermanentlyOrTempClosed) {
    warning = `Google Maps reports this place as ${googleRes?.businessStatus?.replace(/_/g, ' ').toLowerCase()}.`
  } else if (sources.length === 0) {
    warning = hasGoogleMapsApiKey()
      ? googleRes?.error ||
        'No public opening hours were returned by Google Maps or OpenStreetMap. Use "Research Official Hours" to verify and set a closure rule.'
      : 'No OpenStreetMap opening_hours tag found nearby. Add a Google Maps API key in Publish & Sync or use "Research Official Hours" to verify.'
  } else if (!osmHasMonthlyOrOffRule) {
    warning =
      'Google Maps only provides a 7-day weekly schedule. For venues with monthly closures (e.g. 3rd Tuesday), double-check the official site via "Research Official Hours".'
  }

  return {
    operatingHours: {
      status: evaluatedStatus,
      manualOverride: false,
      hoursSummary: hoursSummary || undefined,
      closedRule: closedRule || undefined,
      weekdayDescriptions:
        weekdayDescriptions.length > 0 ? weekdayDescriptions : undefined,
      notes: isPermanentlyOrTempClosed
        ? `Google Maps status: ${googleRes?.businessStatus}`
        : target.existing?.notes,
      websiteUrl,
      source: sourceLabel,
      verifiedAt: todayIso,
    },
    resolvedPlaceId: googleRes?.placeId || undefined,
    sourceLabel,
    warning,
  }
}

/**
 * Builds a targeted Google Search URL to research official Japanese & English
 * operating hours and irregular/monthly closure days (営業時間・定休日).
 */
export function buildOfficialHoursSearchUrl(
  title: string,
  location?: string,
): string {
  const cleanTitle = title.trim()
  const regionHint = location
    ? location
        .split(',')
        .slice(-2)
        .join(' ')
        .replace(/\d{3}-\d{4}/g, '')
        .trim()
    : 'Hokkaido'
  const query = `"${cleanTitle}" ${regionHint} 営業時間 定休日 opening hours`.trim()
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`
}
