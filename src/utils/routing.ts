import {
  PRECOMPUTED_ROAD_ROUTES,
  type PrecomputedRoadLeg,
} from '../data/routes'
import type { ItineraryStop } from '../types/itinerary'
import { googleComputeRoute, hasGoogleMapsApiKey } from './googleMaps'

const dynamicRouteCache = new Map<string, PrecomputedRoadLeg>()
const inFlightRequests = new Map<string, Promise<PrecomputedRoadLeg | null>>()

export function getRouteKey(from: ItineraryStop, to: ItineraryStop): string {
  return `${from.id}->${to.id}`
}

function getCoordRouteKey(from: ItineraryStop, to: ItineraryStop): string {
  return `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`
}

function isNearPoint(
  a: [number, number],
  lat: number,
  lng: number,
  toleranceDeg = 0.015,
): boolean {
  return Math.abs(a[0] - lat) <= toleranceDeg && Math.abs(a[1] - lng) <= toleranceDeg
}

function precomputedMatchesStops(
  leg: PrecomputedRoadLeg,
  from: ItineraryStop,
  to: ItineraryStop,
): boolean {
  if (leg.segments && leg.segments.length > 0) {
    const firstCoords = leg.segments[0].coordinates
    const lastCoords = leg.segments[leg.segments.length - 1].coordinates
    if (firstCoords.length === 0 || lastCoords.length === 0) return false
    return (
      isNearPoint(firstCoords[0], from.lat, from.lng, 0.05) &&
      isNearPoint(lastCoords[lastCoords.length - 1], to.lat, to.lng, 0.05)
    )
  }
  if (leg.coordinates.length < 2) return false
  return (
    isNearPoint(leg.coordinates[0], from.lat, from.lng) &&
    isNearPoint(leg.coordinates[leg.coordinates.length - 1], to.lat, to.lng)
  )
}

/**
 * Synchronously returns a precomputed or cached real road route for a pair of stops,
 * or null if coordinates changed or an asynchronous OSRM lookup is needed.
 */
export function getCachedRoadRoute(
  from: ItineraryStop,
  to: ItineraryStop,
): PrecomputedRoadLeg | null {
  const idKey = getRouteKey(from, to)
  const precomputed = PRECOMPUTED_ROAD_ROUTES[idKey]
  if (precomputed && precomputedMatchesStops(precomputed, from, to)) {
    return precomputed
  }
  return dynamicRouteCache.get(getCoordRouteKey(from, to)) ?? null
}

/**
 * Fetches a real road route between any two stops via OSRM and caches the result.
 * Used as a dynamic fallback when category/search filters connect non-adjacent stops
 * or when stop coordinates have been edited in Admin Studio.
 */
export async function fetchRoadRoute(
  from: ItineraryStop,
  to: ItineraryStop,
): Promise<PrecomputedRoadLeg | null> {
  const cached = getCachedRoadRoute(from, to)
  if (cached) return cached

  const key = getCoordRouteKey(from, to)
  const existing = inFlightRequests.get(key)
  if (existing) return existing

  const promise = (async () => {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`
      const res = await fetch(url)
      if (!res.ok) return null
      const data = (await res.json()) as {
        code?: string
        routes?: {
          distance: number
          geometry: { coordinates: [number, number][] }
        }[]
      }
      const route = data.routes?.[0]
      if (data.code !== 'Ok' || !route?.geometry?.coordinates?.length) {
        return null
      }
      const leg: PrecomputedRoadLeg = {
        distanceKm: Math.round((route.distance / 1000) * 10) / 10,
        coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      }
      dynamicRouteCache.set(key, leg)
      return leg
    } catch {
      return null
    } finally {
      inFlightRequests.delete(key)
    }
  })()

  inFlightRequests.set(key, promise)
  return promise
}

export type SimpleTransitMode = 'train' | 'drive' | 'walk'

export function getStopLocationLabel(stop: ItineraryStop): string {
  return (
    stop.location?.trim() ||
    stop.address?.trim() ||
    stop.neighborhood?.trim() ||
    ''
  )
}

const COORD_ONLY_RE = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/

function cleanStopTitleForMaps(title: string): string {
  // Strip editorial subtitle after em-dash, e.g. "Odori Park — Sapporo Snow Festival" -> "Odori Park"
  return title.split(/\s+—\s+/)[0]?.trim() || title.trim()
}

export function buildGoogleMapsStopQuery(stop: ItineraryStop): string {
  const explicitLoc = stop.location?.trim() ?? ''
  if (explicitLoc) {
    const coordMatch = explicitLoc.match(COORD_ONLY_RE)
    if (coordMatch) {
      return `${coordMatch[1]},${coordMatch[2]}`
    }
    const nb = stop.neighborhood?.trim() ?? ''
    if (
      !explicitLoc.includes(',') &&
      nb &&
      !/^pinned from google maps/i.test(nb) &&
      !explicitLoc.toLowerCase().includes(nb.toLowerCase())
    ) {
      return `${explicitLoc}, ${nb}`
    }
    return explicitLoc
  }

  const rawTitle = stop.title?.trim() ?? ''
  const cleanTitle = cleanStopTitleForMaps(rawTitle)
  const addr = stop.address?.trim() ?? ''
  const nb = stop.neighborhood?.trim() ?? ''
  const fallbackLoc = addr || nb

  const isTransitTitle =
    rawTitle.includes('→') || /^transfer\b/i.test(rawTitle)
  if (isTransitTitle && fallbackLoc) {
    if (nb && addr && !addr.toLowerCase().includes(nb.toLowerCase())) {
      return `${nb}, ${addr}`
    }
    return fallbackLoc
  }

  if (cleanTitle && fallbackLoc) {
    if (fallbackLoc.toLowerCase().includes(cleanTitle.toLowerCase())) {
      return fallbackLoc
    }
    return `${cleanTitle}, ${fallbackLoc}`
  }

  if (cleanTitle) return cleanTitle
  if (fallbackLoc) return fallbackLoc

  if (
    Number.isFinite(stop.lat) &&
    Number.isFinite(stop.lng) &&
    (stop.lat !== 0 || stop.lng !== 0)
  ) {
    return `${stop.lat},${stop.lng}`
  }
  return ''
}

export function buildGoogleMapsPlaceUrl(stop: ItineraryStop): string {
  const query = buildGoogleMapsStopQuery(stop)
  let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  if (stop.googlePlaceId?.trim()) {
    url += `&query_place_id=${encodeURIComponent(stop.googlePlaceId.trim())}`
  }
  return url
}

export function buildGoogleMapsDirectionsUrl(
  from: ItineraryStop,
  to: ItineraryStop,
  mode: 'walk' | 'train' | 'bus' | 'drive' | 'ropeway',
): string {
  const origin = buildGoogleMapsStopQuery(from)
  const destination = buildGoogleMapsStopQuery(to)
  const travelmode =
    mode === 'drive' ? 'driving' : mode === 'walk' ? 'walking' : 'transit'
  let url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=${travelmode}`
  if (from.googlePlaceId?.trim()) {
    url += `&origin_place_id=${encodeURIComponent(from.googlePlaceId.trim())}`
  }
  if (to.googlePlaceId?.trim()) {
    url += `&destination_place_id=${encodeURIComponent(to.googlePlaceId.trim())}`
  }
  return url
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export function formatMinutesDuration(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes))
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`
}

export interface CalculatedTransit {
  mode: SimpleTransitMode
  duration: string
  distanceKm: number
  label: string
}

interface RailHub {
  id: string
  lat: number
  lng: number
  radiusKm: number
  keywords: string[]
}

const RAIL_HUBS: RailHub[] = [
  { id: 'tokyo', lat: 35.6812, lng: 139.7671, radiusKm: 10, keywords: ['tokyo station', '東京駅', 'marunouchi', 'tokyo'] },
  { id: 'ueno', lat: 35.7141, lng: 139.7774, radiusKm: 3.5, keywords: ['ueno', '上野'] },
  { id: 'omiya', lat: 35.9062, lng: 139.6238, radiusKm: 5, keywords: ['omiya', '大宮'] },
  { id: 'haneda', lat: 35.5494, lng: 139.7798, radiusKm: 4.5, keywords: ['haneda', '羽田'] },
  { id: 'narita', lat: 35.772, lng: 140.3929, radiusKm: 6, keywords: ['narita', '成田'] },
  { id: 'sendai', lat: 38.2601, lng: 140.8824, radiusKm: 8, keywords: ['sendai', '仙台'] },
  { id: 'morioka', lat: 39.7016, lng: 141.1362, radiusKm: 8, keywords: ['morioka', '盛岡'] },
  { id: 'shin-aomori', lat: 40.8275, lng: 140.6934, radiusKm: 9, keywords: ['shin-aomori', 'aomori', '新青森', '青森'] },
  { id: 'shin-hakodate', lat: 41.9046, lng: 140.6484, radiusKm: 4.5, keywords: ['shin-hakodate', 'hokuto', '新函館北斗'] },
  { id: 'hakodate', lat: 41.7737, lng: 140.7264, radiusKm: 8, keywords: ['hakodate', '函館'] },
  { id: 'toya', lat: 42.5488, lng: 140.7644, radiusKm: 10, keywords: ['toya', '洞爺'] },
  { id: 'noboribetsu', lat: 42.4526, lng: 141.1679, radiusKm: 10, keywords: ['noboribetsu', '登別'] },
  { id: 'cts', lat: 42.7752, lng: 141.6923, radiusKm: 5, keywords: ['new chitose', 'chitose airport', '新千歳'] },
  { id: 'sapporo', lat: 43.0687, lng: 141.3508, radiusKm: 9, keywords: ['sapporo', '札幌'] },
  { id: 'otaru', lat: 43.1977, lng: 140.9937, radiusKm: 7, keywords: ['otaru', '小樽'] },
  { id: 'asahikawa', lat: 43.7627, lng: 142.3587, radiusKm: 10, keywords: ['asahikawa', '旭川'] },
  { id: 'biei', lat: 43.5905, lng: 142.4637, radiusKm: 9, keywords: ['biei', '美瑛'] },
  { id: 'furano', lat: 43.3468, lng: 142.3917, radiusKm: 10, keywords: ['furano', '富良野'] },
  { id: 'obihiro', lat: 42.918, lng: 143.202, radiusKm: 8, keywords: ['obihiro', '帯広'] },
  { id: 'kushiro', lat: 42.9906, lng: 144.382, radiusKm: 8, keywords: ['kushiro', '釧路'] },
  { id: 'abashiri', lat: 44.0199, lng: 144.2537, radiusKm: 8, keywords: ['abashiri', '網走'] },
  { id: 'nagoya', lat: 35.1709, lng: 136.8815, radiusKm: 9, keywords: ['nagoya', '名古屋'] },
  { id: 'kyoto', lat: 34.9858, lng: 135.7588, radiusKm: 9, keywords: ['kyoto', '京都'] },
  { id: 'osaka', lat: 34.7335, lng: 135.5003, radiusKm: 12, keywords: ['osaka', 'shin-osaka', '大阪', '新大阪'] },
  { id: 'kanazawa', lat: 36.5781, lng: 136.6478, radiusKm: 8, keywords: ['kanazawa', '金沢'] },
]

interface RailCorridor {
  a: string
  b: string
  minutes: number
  distanceKm: number
  service: string
}

/**
 * Fastest scheduled train corridors (Shinkansen, JR Hokkaido Limited Express & Rapid services).
 * Bi-directional lookup; timings reflect the fastest regular train on each corridor.
 */
const FASTEST_RAIL_CORRIDORS: RailCorridor[] = [
  // Tohoku & Hokkaido Shinkansen (Hayabusa)
  { a: 'tokyo', b: 'shin-hakodate', minutes: 237, distanceKm: 824, service: 'Tohoku / Hokkaido Shinkansen (Hayabusa)' },
  { a: 'ueno', b: 'shin-hakodate', minutes: 231, distanceKm: 820, service: 'Tohoku / Hokkaido Shinkansen (Hayabusa)' },
  { a: 'omiya', b: 'shin-hakodate', minutes: 212, distanceKm: 793, service: 'Tohoku / Hokkaido Shinkansen (Hayabusa)' },
  { a: 'sendai', b: 'shin-hakodate', minutes: 146, distanceKm: 498, service: 'Tohoku / Hokkaido Shinkansen (Hayabusa)' },
  { a: 'morioka', b: 'shin-hakodate', minutes: 107, distanceKm: 327, service: 'Tohoku / Hokkaido Shinkansen (Hayabusa)' },
  { a: 'shin-aomori', b: 'shin-hakodate', minutes: 57, distanceKm: 149, service: 'Hokkaido Shinkansen (Hayabusa)' },
  { a: 'tokyo', b: 'hakodate', minutes: 262, distanceKm: 842, service: 'Tohoku / Hokkaido Shinkansen + Hakodate Liner' },
  { a: 'tokyo', b: 'shin-aomori', minutes: 179, distanceKm: 714, service: 'Tohoku Shinkansen (Hayabusa)' },
  { a: 'tokyo', b: 'morioka', minutes: 130, distanceKm: 535, service: 'Tohoku Shinkansen (Hayabusa)' },
  { a: 'tokyo', b: 'sendai', minutes: 91, distanceKm: 352, service: 'Tohoku Shinkansen (Hayabusa)' },

  // JR Hokkaido Express & Rapid
  { a: 'shin-hakodate', b: 'hakodate', minutes: 15, distanceKm: 18, service: 'JR Hakodate Liner (Rapid)' },
  { a: 'shin-hakodate', b: 'sapporo', minutes: 192, distanceKm: 301, service: 'JR Limited Express Hokuto' },
  { a: 'hakodate', b: 'sapporo', minutes: 210, distanceKm: 319, service: 'JR Limited Express Hokuto' },
  { a: 'shin-hakodate', b: 'toya', minutes: 88, distanceKm: 140, service: 'JR Limited Express Hokuto' },
  { a: 'hakodate', b: 'toya', minutes: 104, distanceKm: 158, service: 'JR Limited Express Hokuto' },
  { a: 'shin-hakodate', b: 'noboribetsu', minutes: 122, distanceKm: 190, service: 'JR Limited Express Hokuto' },
  { a: 'hakodate', b: 'noboribetsu', minutes: 140, distanceKm: 208, service: 'JR Limited Express Hokuto' },
  { a: 'toya', b: 'noboribetsu', minutes: 37, distanceKm: 50, service: 'JR Limited Express Hokuto' },
  { a: 'noboribetsu', b: 'sapporo', minutes: 72, distanceKm: 112, service: 'JR Limited Express Hokuto / Suzuran' },
  { a: 'noboribetsu', b: 'cts', minutes: 52, distanceKm: 68, service: 'JR Limited Express + Rapid Airport' },
  { a: 'cts', b: 'sapporo', minutes: 37, distanceKm: 47, service: 'JR Rapid Airport Express' },
  { a: 'sapporo', b: 'otaru', minutes: 32, distanceKm: 34, service: 'JR Rapid Airport' },
  { a: 'sapporo', b: 'asahikawa', minutes: 85, distanceKm: 137, service: 'JR Limited Express Lilac / Kamui' },
  { a: 'asahikawa', b: 'biei', minutes: 33, distanceKm: 24, service: 'JR Furano Line' },
  { a: 'biei', b: 'furano', minutes: 35, distanceKm: 31, service: 'JR Furano Line' },
  { a: 'asahikawa', b: 'furano', minutes: 65, distanceKm: 55, service: 'JR Furano Line' },
  { a: 'sapporo', b: 'furano', minutes: 118, distanceKm: 136, service: 'JR Furano Lavender Express' },
  { a: 'sapporo', b: 'obihiro', minutes: 155, distanceKm: 220, service: 'JR Limited Express Ozora / Tokachi' },
  { a: 'sapporo', b: 'kushiro', minutes: 240, distanceKm: 348, service: 'JR Limited Express Ozora' },
  { a: 'sapporo', b: 'abashiri', minutes: 315, distanceKm: 375, service: 'JR Limited Express Okhotsk' },

  // Other Major Japan Shinkansen & Airport Express
  { a: 'tokyo', b: 'nagoya', minutes: 94, distanceKm: 342, service: 'Tokaido Shinkansen (Nozomi)' },
  { a: 'tokyo', b: 'kyoto', minutes: 128, distanceKm: 476, service: 'Tokaido Shinkansen (Nozomi)' },
  { a: 'tokyo', b: 'osaka', minutes: 141, distanceKm: 515, service: 'Tokaido Shinkansen (Nozomi)' },
  { a: 'tokyo', b: 'kanazawa', minutes: 145, distanceKm: 451, service: 'Hokuriku Shinkansen (Kagayaki)' },
  { a: 'tokyo', b: 'haneda', minutes: 24, distanceKm: 20, service: 'Tokyo Monorail / Keikyu Express' },
  { a: 'tokyo', b: 'narita', minutes: 53, distanceKm: 79, service: "JR Narita Express (N'EX)" },
]

function matchRailHub(stop: ItineraryStop): { hub: RailHub; offsetKm: number } | null {
  const haystack = `${stop.title} ${stop.location ?? ''} ${stop.address} ${stop.neighborhood}`.toLowerCase()

  // Prefer closest hub within radius (checking more specific hubs like shin-hakodate before hakodate)
  let best: { hub: RailHub; offsetKm: number; keywordHit: boolean } | null = null
  for (const hub of RAIL_HUBS) {
    const dist = haversineKm(stop.lat, stop.lng, hub.lat, hub.lng)
    const keywordHit = hub.keywords.some((kw) => haystack.includes(kw))
    const withinRadius = dist <= hub.radiusKm
    if (!withinRadius && !(keywordHit && dist <= 25)) continue

    if (
      !best ||
      (keywordHit && !best.keywordHit && dist <= best.offsetKm + 5) ||
      dist < best.offsetKm
    ) {
      best = { hub, offsetKm: dist, keywordHit }
    }
  }
  return best ? { hub: best.hub, offsetKm: best.offsetKm } : null
}

function findFastestRailCorridor(
  from: ItineraryStop,
  to: ItineraryStop,
): CalculatedTransit | null {
  const fromMatch = matchRailHub(from)
  const toMatch = matchRailHub(to)
  if (!fromMatch || !toMatch || fromMatch.hub.id === toMatch.hub.id) {
    return null
  }

  const corridor = FASTEST_RAIL_CORRIDORS.find(
    (c) =>
      (c.a === fromMatch.hub.id && c.b === toMatch.hub.id) ||
      (c.a === toMatch.hub.id && c.b === fromMatch.hub.id),
  )
  if (!corridor) return null

  // Add modest local access time only if a stop is >2 km from the rail hub station
  const extraAccessMin =
    (fromMatch.offsetKm > 2 ? Math.round(fromMatch.offsetKm * 2.2) : 0) +
    (toMatch.offsetKm > 2 ? Math.round(toMatch.offsetKm * 2.2) : 0)

  const totalMinutes = corridor.minutes + extraAccessMin
  return {
    mode: 'train',
    duration: formatMinutesDuration(totalMinutes),
    distanceKm: corridor.distanceKm,
    label: corridor.service,
  }
}

/**
 * Auto-calculates travel time between two stops for Train, Car, or Walk.
 * For Train, uses the fastest scheduled rail corridor (e.g. Tohoku/Hokkaido Shinkansen Hayabusa,
 * JR Limited Express Hokuto, Rapid Airport) when matched, falling back to calibrated rail/OSRM routing.
 */
export async function calculateTransitDuration(
  from: ItineraryStop,
  to: ItineraryStop,
  mode: SimpleTransitMode,
): Promise<CalculatedTransit> {
  if (hasGoogleMapsApiKey()) {
    const gRoute = await googleComputeRoute(
      { lat: from.lat, lng: from.lng },
      { lat: to.lat, lng: to.lng },
      mode,
    )
    if (gRoute && gRoute.durationSec > 0) {
      const duration = formatMinutesDuration(gRoute.durationSec / 60)
      const distText =
        gRoute.distanceKm >= 1
          ? `${gRoute.distanceKm.toFixed(1)} km`
          : `${Math.max(50, Math.round(gRoute.distanceKm * 1000))} m`
      const modeWord =
        mode === 'train' ? 'Train' : mode === 'drive' ? 'Car' : 'Walk'
      return {
        mode,
        duration,
        distanceKm: gRoute.distanceKm,
        label: gRoute.transitService || `${modeWord} · ${distText}`,
      }
    }
  }

  if (mode === 'train') {
    const fastestRail = findFastestRailCorridor(from, to)
    if (fastestRail) {
      return fastestRail
    }
  }

  const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng)
  let distanceKm = Math.round(straightKm * 1.28 * 10) / 10
  let osrmDurationSec: number | null = null

  const profile = mode === 'walk' ? 'foot' : 'driving'
  try {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`
    const res = await fetch(url)
    if (res.ok) {
      const data = (await res.json()) as {
        code?: string
        routes?: { distance: number; duration: number }[]
      }
      const route = data.routes?.[0]
      if (data.code === 'Ok' && route && route.distance > 0) {
        distanceKm = Math.round((route.distance / 1000) * 10) / 10
        osrmDurationSec = route.duration
      }
    }
  } catch {
    // Fall back to calibrated Haversine estimation
  }

  let minutes: number
  if (mode === 'walk') {
    // Public OSRM demo server often uses car speeds even for /foot/; verify implied speed
    const impliedKmh =
      osrmDurationSec && osrmDurationSec > 0
        ? distanceKm / (osrmDurationSec / 3600)
        : 99
    if (osrmDurationSec && impliedKmh <= 7.5 && impliedKmh >= 2.5) {
      minutes = osrmDurationSec / 60
    } else {
      // Realistic walking pace ~4.8 km/h (12.5 min per km)
      minutes = (distanceKm / 4.8) * 60
    }
  } else if (mode === 'drive') {
    if (osrmDurationSec && osrmDurationSec > 0) {
      // Slight urban traffic calibration factor matching Google Maps typical driving ETA
      minutes = (osrmDurationSec / 60) * 1.12
    } else {
      const avgSpeedKmh = distanceKm < 15 ? 32 : distanceKm < 60 ? 52 : 68
      minutes = (distanceKm / avgSpeedKmh) * 60
    }
  } else {
    // Fastest train / rail fallback for unmatched corridors in Japan
    if (distanceKm < 1.5) {
      minutes = 8 + (distanceKm / 20) * 60
    } else if (distanceKm < 15) {
      // Urban metro / JR local + station transfer/walk
      minutes = 10 + (distanceKm / 30) * 60
    } else if (distanceKm < 80) {
      // Rapid / Express rail
      minutes = 10 + (distanceKm / 62) * 60
    } else if (distanceKm < 250) {
      // Limited Express
      minutes = 12 + (distanceKm / 92) * 60
    } else {
      // Shinkansen high-speed rail average (~215 km/h including station stops)
      minutes = 10 + (distanceKm / 215) * 60
    }
  }

  const duration = formatMinutesDuration(minutes)
  const distText =
    distanceKm >= 1
      ? `${distanceKm.toFixed(1)} km`
      : `${Math.max(50, Math.round(distanceKm * 1000))} m`
  const modeWord =
    mode === 'train' ? 'Train' : mode === 'drive' ? 'Car' : 'Walk'

  return {
    mode,
    duration,
    distanceKm,
    label: `${modeWord} · ${distText}`,
  }
}
