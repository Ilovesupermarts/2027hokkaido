import {
  getStopPurpose,
  STOP_PURPOSES,
  type StopPurposeOption,
} from '../data/purposes'
import type {
  AccommodationInfo,
  ItineraryDay,
  ItineraryStop,
  OptionalVisit,
} from '../types/itinerary'
import {
  getAccommodationCoords,
  resolveDayAccommodations,
} from './accommodations'
import { formatDistanceKm, haversineKm } from './routing'
import { CURATED_CITIES } from './weatherAndCities'

export type OptionalVisitGroupBy = 'purpose' | 'location'

export interface OptionalVisitGroup {
  key: string
  label: string
  subtitle?: string
  purposeOption?: StopPurposeOption | null
  items: OptionalVisit[]
}

const OTHER_LOCATION_KEY = '__other_location__'
const OTHER_LOCATION_LABEL = 'Other Locations'
const OTHER_PURPOSE_KEY = '__other_purpose__'
const OTHER_PURPOSE_LABEL = 'General / Other'

const PURPOSE_ORDER = new Map<string, number>(
  STOP_PURPOSES.map((p, idx) => [p.id, idx]),
)

const EXTRA_KNOWN_CITIES: { name: string; aliases: string[] }[] = [
  { name: 'Mikasa', aliases: ['mikasa', '三笠市', '三笠'] },
  { name: 'Lake Toya', aliases: ['lake toya', 'toyako', 'toya', '洞爺湖', '洞爺'] },
  { name: 'Kutchan', aliases: ['kutchan', '倶知安'] },
  { name: 'Chitose', aliases: ['new chitose', 'chitose', '千歳'] },
  { name: 'Sapporo', aliases: ['sapporo', '札幌'] },
  { name: 'Hakodate', aliases: ['hakodate', '函館'] },
  { name: 'Otaru', aliases: ['otaru', '小樽'] },
  { name: 'Furano', aliases: ['furano', '富良野'] },
  { name: 'Biei', aliases: ['biei', '美瑛'] },
  { name: 'Niseko', aliases: ['niseko', 'ニセコ'] },
  { name: 'Yoichi', aliases: ['yoichi', '余市'] },
  { name: 'Noboribetsu', aliases: ['noboribetsu', '登別'] },
  { name: 'Asahikawa', aliases: ['asahikawa', '旭川'] },
  { name: 'Tokyo', aliases: ['tokyo', 'haneda', 'shibuya', 'shinjuku', 'ginza', 'asakusa', '東京'] },
]

const IGNORED_ADDRESS_SEGMENTS = new Set([
  'japan',
  'jp',
  'jpn',
  '日本',
  'hokkaido',
  'hokkaidō',
  '北海道',
  'prefecture',
  'home',
])

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function cleanRegionToken(raw: string): string {
  const cleaned = raw
    .replace(/\b(?:West|East|North|South|Central)\b$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned || /^home$/i.test(cleaned)) return ''
  return cleaned
}

function looksLikeStreetAddress(raw: string): boolean {
  return /\d/.test(raw) || /(?:chome|chōme|丁目|番地|号)/i.test(raw)
}

/**
 * Extracts a deduplicated, route-ordered list of city/town names from itinerary
 * days, accommodations, and existing optional visits for quick-pick chips and
 * location-based sorting.
 */
export function extractTripCities(
  days: ItineraryDay[],
  accommodations: AccommodationInfo[] = [],
  existingVisits: OptionalVisit[] = [],
): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  const pushCity = (raw: string) => {
    const cleaned = cleanRegionToken(raw)
    if (!cleaned || looksLikeStreetAddress(cleaned)) return
    const key = normalizeKey(cleaned)
    if (!key || IGNORED_ADDRESS_SEGMENTS.has(key) || seen.has(key)) return
    seen.add(key)
    result.push(cleaned)
  }

  for (const day of days) {
    const parts = day.region
      .split(/[&➔→/,]/)
      .map((s) => s.trim())
      .filter(Boolean)
    for (const part of parts) {
      pushCity(part)
    }
  }

  for (const acc of accommodations) {
    if (acc.city?.trim() && !looksLikeStreetAddress(acc.city)) {
      pushCity(acc.city)
    } else {
      const inferred = inferCityFromPlace({
        name: acc.name,
        fullLabel: acc.address || acc.location || acc.city,
        lat: acc.lat,
        lng: acc.lng,
      })
      if (inferred) pushCity(inferred)
    }
  }

  for (const visit of existingVisits) {
    if (visit.city?.trim()) pushCity(visit.city)
  }

  return result
}

/**
 * Best-effort city/town extraction when a user picks a place from LocationAutocomplete
 * or enters a location string.
 */
export function inferCityFromPlace(
  place: {
    name?: string
    subtitle?: string
    fullLabel?: string
    lat?: number | null
    lng?: number | null
  },
  tripCities: string[] = [],
): string {
  const haystack = [place.subtitle, place.fullLabel, place.name]
    .filter(Boolean)
    .join(', ')
  const normHaystack = normalizeKey(haystack)

  // 1. Check explicit extra Hokkaido/Japan aliases first (handles Lake Toya, Mikasa, New Chitose, Tokyo wards)
  for (const entry of EXTRA_KNOWN_CITIES) {
    for (const alias of entry.aliases) {
      const normAlias = normalizeKey(alias)
      if (!normAlias) continue
      if (/[\u3040-\u30ff\u3400-\u9fff]/.test(alias)) {
        if (haystack.includes(alias)) return entry.name
      } else {
        const re = new RegExp(`(^|[^a-z])${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i')
        if (re.test(normHaystack)) return entry.name
      }
    }
  }

  // 2. Check curated cities (English or Japanese name)
  for (const city of CURATED_CITIES) {
    const normName = normalizeKey(city.name)
    if (normName.length >= 3) {
      const re = new RegExp(`(^|[^a-z])${normName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i')
      if (re.test(normHaystack)) return city.name
    }
    if (city.jpName) {
      const jpStem = city.jpName.replace(/[市区町村都府県]$/u, '')
      if (
        haystack.includes(city.jpName) ||
        (jpStem.length >= 2 && haystack.includes(jpStem))
      ) {
        return city.name
      }
    }
  }

  // 3. Check custom trip cities from the itinerary
  for (const tripCity of tripCities) {
    const normCity = normalizeKey(tripCity)
    if (normCity.length >= 3) {
      const re = new RegExp(`(^|[^a-z])${normCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i')
      if (re.test(normHaystack)) return tripCity
    }
  }

  // 4. Parse comma-separated address parts (preferring the city/town right before Hokkaido / Japan)
  const segments = (place.subtitle || place.fullLabel || '')
    .split(/[,、]/)
    .map((s) =>
      s
        .replace(/〒?\d{3}-?\d{4}/g, '')
        .replace(/\b(?:City|Town|Village|District|Ward)\b/gi, '')
        .trim(),
    )
    .filter((s) => {
      if (!s || /^\d/.test(s)) return false
      const norm = normalizeKey(s)
      if (!norm || IGNORED_ADDRESS_SEGMENTS.has(norm)) return false
      if (/\b(?:chome|cho|dori|street|st|ave|road|rd)\b/i.test(norm)) return false
      return true
    })

  if (segments.length > 0) {
    // Take the broadest remaining administrative segment (usually near the end before prefecture/country)
    const candidate = segments[segments.length - 1]
    if (candidate && candidate.length <= 32) {
      return candidate
    }
  }

  // 5. Fallback to nearest curated city within 25 km if coordinates are present
  if (
    typeof place.lat === 'number' &&
    typeof place.lng === 'number' &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng)
  ) {
    let bestCity: string | null = null
    let bestDist = 25
    for (const city of CURATED_CITIES) {
      const dist = haversineKm(place.lat, place.lng, city.lat, city.lng)
      if (dist < bestDist) {
        bestDist = dist
        bestCity = city.name
      }
    }
    if (bestCity) return bestCity
  }

  return ''
}

export function getOptionalVisitLocationLabel(visit: OptionalVisit): string {
  return (
    visit.location?.trim() ||
    visit.neighborhood?.trim() ||
    visit.city?.trim() ||
    ''
  )
}

export function getOptionalVisitCityLabel(visit: OptionalVisit): string {
  const explicit = visit.city?.trim()
  if (explicit) return explicit
  const inferred = inferCityFromPlace({
    name: visit.title,
    fullLabel: visit.location,
    lat: visit.lat,
    lng: visit.lng,
  })
  return inferred || OTHER_LOCATION_LABEL
}

export function hasOptionalVisitCoords(
  visit: OptionalVisit,
): visit is OptionalVisit & { lat: number; lng: number } {
  return (
    typeof visit.lat === 'number' &&
    typeof visit.lng === 'number' &&
    Number.isFinite(visit.lat) &&
    Number.isFinite(visit.lng)
  )
}

export function optionalVisitToVirtualStop(
  visit: OptionalVisit,
): ItineraryStop {
  return {
    id: visit.id,
    dayId: 'optional-visits',
    time: '',
    duration: '',
    title: visit.title,
    location: visit.location || visit.city,
    purpose: visit.purpose,
    japaneseName: visit.japaneseName ?? '',
    category: visit.category,
    neighborhood: visit.neighborhood || visit.city || '',
    address: visit.location || visit.city || '',
    googlePlaceId: visit.googlePlaceId,
    lat: hasOptionalVisitCoords(visit) ? visit.lat : 43.0621,
    lng: hasOptionalVisitCoords(visit) ? visit.lng : 141.3544,
    headerImage: visit.headerImage,
    headerImageAlt: visit.headerImageAlt,
    headerImageAttribution: visit.headerImageAttribution,
    headerPhotos: visit.headerPhotos,
    summary: visit.summary,
    familyTip: '',
    bookingStatus: 'walk-in',
    tags: [],
  }
}

/**
 * Groups optional visits under clean section headers by either Purpose or
 * Location (City / Town).
 */
export function groupOptionalVisits(
  visits: OptionalVisit[],
  groupBy: OptionalVisitGroupBy,
  days: ItineraryDay[] = [],
): OptionalVisitGroup[] {
  if (visits.length === 0) return []

  if (groupBy === 'purpose') {
    const buckets = new Map<string, OptionalVisitGroup>()

    for (const visit of visits) {
      const purposeOpt = getStopPurpose(visit.purpose)
      const key = purposeOpt ? purposeOpt.id.toLowerCase() : OTHER_PURPOSE_KEY
      const existing = buckets.get(key)
      if (existing) {
        existing.items.push(visit)
      } else {
        buckets.set(key, {
          key,
          label: purposeOpt ? purposeOpt.label : OTHER_PURPOSE_LABEL,
          subtitle: purposeOpt?.group,
          purposeOption: purposeOpt,
          items: [visit],
        })
      }
    }

    return Array.from(buckets.values()).sort((a, b) => {
      if (a.key === OTHER_PURPOSE_KEY) return 1
      if (b.key === OTHER_PURPOSE_KEY) return -1
      const aOrder = PURPOSE_ORDER.get(a.key)
      const bOrder = PURPOSE_ORDER.get(b.key)
      if (aOrder !== undefined && bOrder !== undefined) return aOrder - bOrder
      if (aOrder !== undefined) return -1
      if (bOrder !== undefined) return 1
      return a.label.localeCompare(b.label)
    })
  }

  // Group by Location (City / Town)
  const tripCityOrder = new Map<string, number>()
  extractTripCities(days).forEach((city, idx) => {
    tripCityOrder.set(normalizeKey(city), idx)
  })

  const buckets = new Map<string, OptionalVisitGroup>()

  for (const visit of visits) {
    const cityLabel = getOptionalVisitCityLabel(visit)
    const isFallback = cityLabel === OTHER_LOCATION_LABEL
    const key = isFallback ? OTHER_LOCATION_KEY : normalizeKey(cityLabel)
    const existing = buckets.get(key)
    if (existing) {
      existing.items.push(visit)
    } else {
      buckets.set(key, {
        key,
        label: cityLabel,
        items: [visit],
      })
    }
  }

  return Array.from(buckets.values()).sort((a, b) => {
    if (a.key === OTHER_LOCATION_KEY) return 1
    if (b.key === OTHER_LOCATION_KEY) return -1
    const aTrip = tripCityOrder.get(a.key)
    const bTrip = tripCityOrder.get(b.key)
    if (aTrip !== undefined && bTrip !== undefined) return aTrip - bTrip
    if (aTrip !== undefined) return -1
    if (bTrip !== undefined) return 1
    return a.label.localeCompare(b.label)
  })
}

export interface NearbyOptionalVisitMatch {
  visit: OptionalVisit
  /** Distance in km to the nearest stop/hotel or local route corridor (null for city-only fallback). */
  distanceKm: number | null
  /** Plain-English proximity note (e.g. "450 m from Stop #6 (Mt. Hakodate Ropeway)"). */
  proximityLabel: string
  matchKind: 'anchor' | 'corridor' | 'city'
  /** Chronological order along the day's stops for intuitive sorting. */
  sortOrder: number
}

export interface NearbyOptionalVisitOptions {
  /** Max straight-line distance (km) from any planned stop or day accommodation. Default: 12 km. */
  maxAnchorDistanceKm?: number
  /** Max perpendicular distance (km) from a local driving/transit leg between stops. Default: 5 km. */
  maxCorridorDistanceKm?: number
  /** Only check corridor legs shorter than this straight-line length (km) so flights/Shinkansen are excluded. Default: 100 km. */
  maxCorridorSegmentKm?: number
}

interface DayGeoAnchor {
  kind: 'stop' | 'accommodation'
  order: number
  shortLabel: string
  label: string
  lat: number
  lng: number
  transitModeToNext?: string
}

function isUsableCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (Math.abs(lat) > 0.0001 || Math.abs(lng) > 0.0001)
  )
}

function pointToSegmentDistanceKm(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const cosLat = Math.cos((((aLat + bLat) / 2) * Math.PI) / 180)
  const ax = aLng * cosLat
  const ay = aLat
  const bx = bLng * cosLat
  const by = bLat
  const px = pLng * cosLat
  const py = pLat
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  const rawT = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0
  const t = Math.max(0, Math.min(1, rawT))
  const projLat = aLat + t * (bLat - aLat)
  const projLng = aLng + t * (bLng - aLng)
  return haversineKm(pLat, pLng, projLat, projLng)
}

function truncateAnchorTitle(title: string, maxLen = 34): string {
  const trimmed = title.trim()
  if (trimmed.length <= maxLen) return trimmed
  return `${trimmed.slice(0, maxLen - 1).trimEnd()}…`
}

/**
 * Detects which optional visits lie in the vicinity of a given itinerary day's
 * planned stops, linked accommodations, or local route corridor between stops.
 * Falls back to city/region name matching for optional visits without coordinates.
 */
export function findNearbyOptionalVisitsForDay(
  day: ItineraryDay,
  optionalVisits: OptionalVisit[] = [],
  accommodations: AccommodationInfo[] = [],
  allDays: ItineraryDay[] = [],
  options: NearbyOptionalVisitOptions = {},
): NearbyOptionalVisitMatch[] {
  if (!optionalVisits || optionalVisits.length === 0) return []

  const maxAnchorKm = options.maxAnchorDistanceKm ?? 12
  const maxCorridorKm = options.maxCorridorDistanceKm ?? 5
  const maxCorridorSegKm = options.maxCorridorSegmentKm ?? 100

  const dayAcc = resolveDayAccommodations(day, accommodations, allDays)
  const anchors: DayGeoAnchor[] = []

  if (dayAcc.startAccommodation) {
    const coords = getAccommodationCoords(dayAcc.startAccommodation, allDays)
    if (coords && isUsableCoord(coords.lat, coords.lng)) {
      anchors.push({
        kind: 'accommodation',
        order: -1,
        shortLabel: truncateAnchorTitle(dayAcc.startAccommodation.name, 26),
        label: truncateAnchorTitle(dayAcc.startAccommodation.name, 38),
        lat: coords.lat,
        lng: coords.lng,
        transitModeToNext: day.startAccommodationTransit?.mode,
      })
    }
  }

  day.stops.forEach((stop, idx) => {
    if (isUsableCoord(stop.lat, stop.lng)) {
      anchors.push({
        kind: 'stop',
        order: idx,
        shortLabel: `Stop #${idx + 1}`,
        label: `Stop #${idx + 1} (${truncateAnchorTitle(stop.title)})`,
        lat: stop.lat,
        lng: stop.lng,
        transitModeToNext: stop.transitToNext?.mode,
      })
    }
  })

  if (dayAcc.endAccommodation) {
    const coords = getAccommodationCoords(dayAcc.endAccommodation, allDays)
    if (coords && isUsableCoord(coords.lat, coords.lng)) {
      anchors.push({
        kind: 'accommodation',
        order: day.stops.length,
        shortLabel: truncateAnchorTitle(dayAcc.endAccommodation.name, 26),
        label: truncateAnchorTitle(dayAcc.endAccommodation.name, 38),
        lat: coords.lat,
        lng: coords.lng,
      })
    }
  }

  // Build normalized city/region tokens for coordinate-less fallback matching
  const dayAreaTokens = new Set<string>()
  const addAreaToken = (raw?: string) => {
    if (!raw) return
    for (const part of raw.split(/[&➔→/,]/)) {
      const cleaned = cleanRegionToken(part)
      const key = normalizeKey(cleaned)
      if (key && !IGNORED_ADDRESS_SEGMENTS.has(key)) {
        dayAreaTokens.add(key)
      }
    }
  }
  addAreaToken(day.region)
  if (dayAcc.headerAccommodation?.city) addAreaToken(dayAcc.headerAccommodation.city)
  for (const stop of day.stops) {
    const inferred = inferCityFromPlace({
      name: stop.title,
      fullLabel: stop.location || stop.address || stop.neighborhood,
      lat: stop.lat,
      lng: stop.lng,
    })
    if (inferred) addAreaToken(inferred)
  }

  const matches: NearbyOptionalVisitMatch[] = []

  for (const visit of optionalVisits) {
    if (
      hasOptionalVisitCoords(visit) &&
      isUsableCoord(visit.lat, visit.lng) &&
      anchors.length > 0
    ) {
      let bestAnchor: { anchor: DayGeoAnchor; distKm: number } | null = null
      for (const anchor of anchors) {
        const distKm = haversineKm(visit.lat, visit.lng, anchor.lat, anchor.lng)
        if (
          !bestAnchor ||
          distKm < bestAnchor.distKm - 0.01 ||
          (Math.abs(distKm - bestAnchor.distKm) <= 0.01 &&
            anchor.kind === 'stop' &&
            bestAnchor.anchor.kind !== 'stop')
        ) {
          bestAnchor = { anchor, distKm }
        }
      }

      let bestCorridor: {
        from: DayGeoAnchor
        to: DayGeoAnchor
        distKm: number
      } | null = null

      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i]
        const b = anchors[i + 1]
        if (a.transitModeToNext === 'flight') continue
        const segLen = haversineKm(a.lat, a.lng, b.lat, b.lng)
        if (segLen < 0.2 || segLen > maxCorridorSegKm) continue
        const distKm = pointToSegmentDistanceKm(
          visit.lat,
          visit.lng,
          a.lat,
          a.lng,
          b.lat,
          b.lng,
        )
        if (!bestCorridor || distKm < bestCorridor.distKm) {
          bestCorridor = { from: a, to: b, distKm }
        }
      }

      const withinAnchor = Boolean(bestAnchor && bestAnchor.distKm <= maxAnchorKm)
      const withinCorridor = Boolean(
        bestCorridor && bestCorridor.distKm <= maxCorridorKm,
      )

      if (!withinAnchor && !withinCorridor) continue

      const preferCorridor =
        withinCorridor &&
        bestCorridor !== null &&
        (!withinAnchor ||
          (bestAnchor !== null && bestCorridor.distKm + 1.0 < bestAnchor.distKm))

      if (preferCorridor && bestCorridor) {
        matches.push({
          visit,
          distanceKm: bestCorridor.distKm,
          proximityLabel: `${formatDistanceKm(bestCorridor.distKm)} off route between ${bestCorridor.from.shortLabel} & ${bestCorridor.to.shortLabel}`,
          matchKind: 'corridor',
          sortOrder: (bestCorridor.from.order + bestCorridor.to.order) / 2,
        })
      } else if (bestAnchor) {
        matches.push({
          visit,
          distanceKm: bestAnchor.distKm,
          proximityLabel: `${formatDistanceKm(bestAnchor.distKm)} from ${bestAnchor.anchor.label}`,
          matchKind: 'anchor',
          sortOrder: bestAnchor.anchor.order,
        })
      }
      continue
    }

    // Fallback for optional visits without coordinates: match by city/region name
    const visitCity = getOptionalVisitCityLabel(visit)
    if (visitCity && visitCity !== OTHER_LOCATION_LABEL) {
      const key = normalizeKey(cleanRegionToken(visitCity))
      if (key && dayAreaTokens.has(key)) {
        matches.push({
          visit,
          distanceKm: null,
          proximityLabel: `In ${visitCity} area`,
          matchKind: 'city',
          sortOrder: Number.MAX_SAFE_INTEGER,
        })
      }
    }
  }

  return matches.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    const distA = a.distanceKm ?? Number.POSITIVE_INFINITY
    const distB = b.distanceKm ?? Number.POSITIVE_INFINITY
    if (Math.abs(distA - distB) > 0.01) return distA - distB
    return a.visit.title.localeCompare(b.visit.title)
  })
}

