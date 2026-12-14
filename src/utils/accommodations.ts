import type {
  AccommodationInfo,
  ItineraryDay,
  ItineraryStop,
  TransitLeg,
  TransitMode,
} from '../types/itinerary'
import {
  formatIsoDate,
  parseDisplayDateToIso,
  parseIsoParts,
} from './dates'
import {
  calculateTransitDuration,
  type SimpleTransitMode,
} from './routing'
import { buildStopPhotoFields, getAccommodationPhotos } from './stopImages'

export interface AccommodationDateBounds {
  checkInIso: string
  checkOutIso: string
}

export interface DayAccommodationResolution {
  /** Accommodation shown under the daily title (tonight's stay, or check-out hotel on departure day) */
  headerAccommodation: AccommodationInfo | null
  /** True when the day only has a morning check-out and no overnight stay */
  isCheckoutOnlyDay: boolean
  /** Active accommodation at the start of the day (respects check-in date logic and per-day override) */
  startAccommodation: AccommodationInfo | null
  /** Candidate accommodation available if the user enables Start of Day in Admin */
  availableStartAccommodation: AccommodationInfo | null
  /** True when starting from accommodation by default (lodged the previous night) */
  defaultShowStart: boolean
  /** True when departing this accommodation in the morning to check into a different stay or depart */
  isStartCheckout: boolean
  /** Active accommodation at the end of the day (respects check-out date logic and per-day override) */
  endAccommodation: AccommodationInfo | null
  /** Candidate accommodation available if the user enables End of Day in Admin */
  availableEndAccommodation: AccommodationInfo | null
  /** True when ending at accommodation by default (lodged tonight) */
  defaultShowEnd: boolean
  /** True when checking in on this day */
  isEndCheckin: boolean
}

export function normalizeSimpleTransitMode(
  mode?: TransitMode,
): SimpleTransitMode {
  if (mode === 'drive') return 'drive'
  if (mode === 'walk') return 'walk'
  return 'train'
}

function getFallbackTripYear(days?: ItineraryDay[]): number {
  if (days) {
    for (const d of days) {
      const iso = parseDisplayDateToIso(d.date)
      const parts = iso ? parseIsoParts(iso) : null
      if (parts) return parts.year
    }
  }
  return new Date().getFullYear()
}

function parseSingleLooseDate(raw: string, fallbackYear: number): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/\b\d{4}\b/.test(trimmed)) {
    const direct = parseDisplayDateToIso(trimmed)
    if (direct) return direct
  }
  // Append fallbackYear for yearless formats like "Feb 6" or "6 Feb"
  const withCommaYear = parseDisplayDateToIso(`${trimmed}, ${fallbackYear}`)
  if (withCommaYear) return withCommaYear
  const withYear = parseDisplayDateToIso(`${trimmed} ${fallbackYear}`)
  if (withYear) return withYear
  return ''
}

/**
 * Resolves ISO check-in and check-out dates for an accommodation.
 * Prefers structured checkInDate/checkOutDate, with fallback parsing of legacy `dates` strings.
 */
export function getAccommodationDateBounds(
  acc: AccommodationInfo,
  days?: ItineraryDay[],
): AccommodationDateBounds {
  const directIn = acc.checkInDate ? parseDisplayDateToIso(acc.checkInDate) : ''
  const directOut = acc.checkOutDate
    ? parseDisplayDateToIso(acc.checkOutDate)
    : ''

  if (directIn && directOut) {
    return {
      checkInIso: directIn,
      checkOutIso: directOut < directIn ? directIn : directOut,
    }
  }
  if (directIn) {
    return { checkInIso: directIn, checkOutIso: directIn }
  }

  // Fallback for legacy bundles that only have `dates` like "Feb 6 – Feb 9"
  const fallbackYear = getFallbackTripYear(days)
  const rawDates = acc.dates?.trim() ?? ''
  if (rawDates) {
    const parts = rawDates.split(/\s*[–—-]\s*|\s+to\s+/i).filter(Boolean)
    if (parts.length >= 2) {
      const startIso = parseSingleLooseDate(parts[0], fallbackYear)
      let endIso = parseSingleLooseDate(parts[1], fallbackYear)
      if (startIso && endIso && endIso < startIso) {
        // Handle year rollover (e.g. Dec 30 – Jan 2)
        const nextYearEnd = parseSingleLooseDate(parts[1], fallbackYear + 1)
        if (nextYearEnd) endIso = nextYearEnd
      }
      if (startIso && endIso) {
        return { checkInIso: startIso, checkOutIso: endIso }
      }
    } else if (parts.length === 1) {
      const single = parseSingleLooseDate(parts[0], fallbackYear)
      if (single) {
        return { checkInIso: single, checkOutIso: single }
      }
    }
  }

  return { checkInIso: '', checkOutIso: '' }
}

/**
 * Computes night count and human-readable date range for an accommodation.
 */
export function formatLodgingDateSummary(
  checkInIso: string,
  checkOutIso: string,
): { dates: string; nights: string; nightCount: number } {
  const inParts = checkInIso ? parseIsoParts(checkInIso) : null
  const outParts = checkOutIso ? parseIsoParts(checkOutIso) : null
  const inFmt = checkInIso ? formatIsoDate(checkInIso) : null
  const outFmt = checkOutIso ? formatIsoDate(checkOutIso) : null

  if (!inParts || !inFmt) {
    return { dates: '', nights: '', nightCount: 0 }
  }
  if (!outParts || !outFmt || checkOutIso <= checkInIso) {
    return {
      dates: inFmt.shortDate,
      nights: '1 Night',
      nightCount: 1,
    }
  }

  const inUtc = Date.UTC(inParts.year, inParts.month - 1, inParts.day)
  const outUtc = Date.UTC(outParts.year, outParts.month - 1, outParts.day)
  const nightCount = Math.max(1, Math.round((outUtc - inUtc) / 86400000))
  const nights = `${nightCount} ${nightCount === 1 ? 'Night' : 'Nights'}`
  const dates = `${inFmt.shortDate} – ${outFmt.shortDate}`
  return { dates, nights, nightCount }
}

/**
 * Resolves coordinates & Google Place ID for an accommodation, falling back to linked stopId if needed.
 */
export function getAccommodationCoords(
  acc: AccommodationInfo,
  days?: ItineraryDay[],
): { lat: number; lng: number; googlePlaceId?: string } | null {
  if (
    typeof acc.lat === 'number' &&
    typeof acc.lng === 'number' &&
    Number.isFinite(acc.lat) &&
    Number.isFinite(acc.lng) &&
    (acc.lat !== 0 || acc.lng !== 0)
  ) {
    return {
      lat: acc.lat,
      lng: acc.lng,
      googlePlaceId: acc.googlePlaceId,
    }
  }

  if (acc.stopId && days) {
    for (const day of days) {
      const stop = day.stops.find((s) => s.id === acc.stopId)
      if (
        stop &&
        Number.isFinite(stop.lat) &&
        Number.isFinite(stop.lng) &&
        (stop.lat !== 0 || stop.lng !== 0)
      ) {
        return {
          lat: stop.lat,
          lng: stop.lng,
          googlePlaceId: acc.googlePlaceId ?? stop.googlePlaceId,
        }
      }
    }
  }

  return null
}

export function getAccommodationLocationLabel(acc: AccommodationInfo): string {
  return acc.location?.trim() || acc.address?.trim() || acc.city?.trim() || ''
}

/**
 * Converts an AccommodationInfo into a virtual ItineraryStop so routing,
 * Google Maps URLs, and map polylines work seamlessly.
 */
export function accommodationToVirtualStop(
  acc: AccommodationInfo,
  dayId: string,
  days?: ItineraryDay[],
): ItineraryStop {
  const coords = getAccommodationCoords(acc, days)
  const loc = getAccommodationLocationLabel(acc)
  const photoFields = buildStopPhotoFields(
    getAccommodationPhotos(acc),
    acc.name,
  )
  return {
    id: `acc-stop-${dayId}-${acc.id}`,
    dayId,
    time: '',
    duration: '',
    title: acc.name,
    location: loc || acc.name,
    japaneseName: acc.japaneseName ?? '',
    category: 'stay',
    neighborhood: acc.city ?? '',
    address: acc.address || loc,
    googlePlaceId: coords?.googlePlaceId ?? acc.googlePlaceId,
    lat: coords?.lat ?? 0,
    lng: coords?.lng ?? 0,
    ...photoFields,
    summary: '',
    familyTip: '',
    bookingStatus: acc.status ?? 'booked',
    tags: [],
  }
}

/**
 * Resolves the header, start-of-day, and end-of-day accommodations for a given itinerary day
 * based on lodging check-in and check-out dates.
 */
export function resolveDayAccommodations(
  day: ItineraryDay,
  accommodations: AccommodationInfo[],
  allDays?: ItineraryDay[],
): DayAccommodationResolution {
  const empty: DayAccommodationResolution = {
    headerAccommodation: null,
    isCheckoutOnlyDay: false,
    startAccommodation: null,
    availableStartAccommodation: null,
    defaultShowStart: false,
    isStartCheckout: false,
    endAccommodation: null,
    availableEndAccommodation: null,
    defaultShowEnd: false,
    isEndCheckin: false,
  }

  const dayIso = parseDisplayDateToIso(day.date)
  if (!dayIso || accommodations.length === 0) {
    return empty
  }

  const withBounds = accommodations.map((acc) => ({
    acc,
    bounds: getAccommodationDateBounds(acc, allDays),
  }))

  // Tonight's lodging: checkIn <= dayIso < checkOut (or checkIn === checkOut === dayIso)
  const stayEntry = withBounds.find(({ bounds }) => {
    if (!bounds.checkInIso) return false
    if (bounds.checkOutIso > bounds.checkInIso) {
      return bounds.checkInIso <= dayIso && dayIso < bounds.checkOutIso
    }
    return bounds.checkInIso === dayIso
  })

  // Previous night's lodging (where traveler wakes up this morning): checkIn < dayIso <= checkOut
  const prevNightEntry = withBounds.find(({ bounds }) => {
    if (!bounds.checkInIso || bounds.checkOutIso <= bounds.checkInIso) {
      return false
    }
    return bounds.checkInIso < dayIso && dayIso <= bounds.checkOutIso
  })

  const stayAcc = stayEntry?.acc ?? null
  const prevNightAcc = prevNightEntry?.acc ?? null

  const availableStartAcc = prevNightAcc ?? stayAcc
  const defaultShowStart = Boolean(prevNightAcc)
  const effectiveShowStart = day.showStartAccommodation ?? defaultShowStart
  const startAcc = effectiveShowStart ? availableStartAcc : null

  const availableEndAcc = stayAcc
  const defaultShowEnd = Boolean(stayAcc)
  const effectiveShowEnd = day.showEndAccommodation ?? defaultShowEnd
  const endAcc = effectiveShowEnd ? availableEndAcc : null

  const headerAcc = stayAcc ?? prevNightAcc

  const isStartCheckout = Boolean(
    startAcc &&
      prevNightEntry &&
      startAcc.id === prevNightEntry.acc.id &&
      prevNightEntry.bounds.checkOutIso === dayIso &&
      (!stayAcc || stayAcc.id !== prevNightAcc?.id),
  )

  const isEndCheckin = Boolean(
    endAcc && stayEntry && stayEntry.bounds.checkInIso === dayIso,
  )

  const isCheckoutOnlyDay = Boolean(!stayAcc && prevNightAcc)

  return {
    headerAccommodation: headerAcc,
    isCheckoutOnlyDay,
    startAccommodation: startAcc,
    availableStartAccommodation: availableStartAcc,
    defaultShowStart,
    isStartCheckout,
    endAccommodation: endAcc,
    availableEndAccommodation: availableEndAcc,
    defaultShowEnd,
    isEndCheckin,
  }
}

/**
 * Returns which itinerary days are covered by an accommodation's lodging dates.
 */
export function getCoveredDaysForAccommodation(
  acc: AccommodationInfo,
  days: ItineraryDay[],
): { stayDays: ItineraryDay[]; checkoutDay: ItineraryDay | null } {
  const { checkInIso, checkOutIso } = getAccommodationDateBounds(acc, days)
  if (!checkInIso) return { stayDays: [], checkoutDay: null }

  const stayDays: ItineraryDay[] = []
  let checkoutDay: ItineraryDay | null = null

  for (const day of days) {
    const dayIso = parseDisplayDateToIso(day.date)
    if (!dayIso) continue
    if (checkOutIso > checkInIso) {
      if (checkInIso <= dayIso && dayIso < checkOutIso) {
        stayDays.push(day)
      } else if (dayIso === checkOutIso) {
        checkoutDay = day
      }
    } else if (dayIso === checkInIso) {
      stayDays.push(day)
    }
  }

  return { stayDays, checkoutDay }
}

/**
 * Sorts accommodations chronologically by check-in date (preserving order when undated).
 */
export function sortAccommodationsByDate(
  accommodations: AccommodationInfo[],
  days?: ItineraryDay[],
): AccommodationInfo[] {
  return [...accommodations].sort((a, b) => {
    const aBounds = getAccommodationDateBounds(a, days)
    const bBounds = getAccommodationDateBounds(b, days)
    if (aBounds.checkInIso && bBounds.checkInIso) {
      return aBounds.checkInIso.localeCompare(bBounds.checkInIso)
    }
    if (aBounds.checkInIso) return -1
    if (bBounds.checkInIso) return 1
    return 0
  })
}

/**
 * Calculates a TransitLeg between an accommodation and a stop (in either direction).
 */
export async function calculateAccommodationTransitLeg(
  acc: AccommodationInfo,
  stop: ItineraryStop,
  direction: 'from-acc' | 'to-acc',
  mode: SimpleTransitMode,
  days?: ItineraryDay[],
): Promise<TransitLeg | null> {
  const coords = getAccommodationCoords(acc, days)
  if (!coords) return null
  const accStop = accommodationToVirtualStop(acc, stop.dayId, days)
  const from = direction === 'from-acc' ? accStop : stop
  const to = direction === 'from-acc' ? stop : accStop
  const calc = await calculateTransitDuration(from, to, mode)
  return {
    mode: calc.mode,
    duration: calc.duration,
    distanceKm: calc.distanceKm,
    label: calc.label,
  }
}

const ROOM_LINE_RE = /^Room\s+\d+\s*:\s*(.*)$/i

/**
 * Parses `bookingNotes` into room entries (`Room 1`, `Room 2`, ...).
 * Structured lines (`Room 1: ...`) are extracted in order (`structured: true`);
 * legacy free-text notes are preserved in Room 1 (`structured: false`).
 */
export function parseAccommodationRooms(bookingNotes: string | undefined): {
  rooms: string[]
  structured: boolean
} {
  const raw = bookingNotes?.trim() ?? ''
  if (!raw) return { rooms: [], structured: false }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length > 0 && lines.every((line) => ROOM_LINE_RE.test(line))) {
    return {
      rooms: lines.map((line) => line.replace(ROOM_LINE_RE, '$1').trim()),
      structured: true,
    }
  }

  return {
    rooms: [lines.join(' · ')],
    structured: false,
  }
}

/**
 * Serializes room entries back into `bookingNotes` (`Room 1: ...`, `Room 2: ...`).
 * Empty rows are dropped; returns `undefined` when no room has text.
 */
export function serializeAccommodationRooms(
  rooms: readonly string[],
): string | undefined {
  const cleaned = rooms
    .map((entry) => entry.trim().replace(ROOM_LINE_RE, '$1').trim())
    .filter(Boolean)
  if (cleaned.length === 0) return undefined
  return cleaned.map((text, idx) => `Room ${idx + 1}: ${text}`).join('\n')
}
