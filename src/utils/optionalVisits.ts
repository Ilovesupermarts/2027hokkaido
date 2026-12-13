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
import { haversineKm } from './routing'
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
