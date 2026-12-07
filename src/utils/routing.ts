import {
  PRECOMPUTED_ROAD_ROUTES,
  type PrecomputedRoadLeg,
  type RouteSegment,
} from '../data/routes'
import type { ItineraryStop, TransitMode } from '../types/itinerary'
import { googleComputeRoute, hasGoogleMapsApiKey } from './googleMaps'

const dynamicRouteCache = new Map<string, PrecomputedRoadLeg>()
const inFlightRequests = new Map<string, Promise<PrecomputedRoadLeg | null>>()

export function clearDynamicRouteCache(): void {
  dynamicRouteCache.clear()
}

export function getRouteKey(from: ItineraryStop, to: ItineraryStop): string {
  return `${from.id}->${to.id}`
}

function resolveRouteMode(
  from: ItineraryStop,
  mode?: TransitMode,
): TransitMode {
  return mode ?? from.transitToNext?.mode ?? 'drive'
}

function getCoordRouteKey(
  from: ItineraryStop,
  to: ItineraryStop,
  mode: TransitMode,
): string {
  return `${mode}:${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`
}

function isNearPoint(
  a: [number, number],
  lat: number,
  lng: number,
  maxKm = 0.25,
): boolean {
  return haversineKm(a[0], a[1], lat, lng) <= maxKm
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
      isNearPoint(firstCoords[0], from.lat, from.lng, 5) &&
      isNearPoint(lastCoords[lastCoords.length - 1], to.lat, to.lng, 5)
    )
  }
  if (leg.coordinates.length < 2) return false
  return (
    isNearPoint(leg.coordinates[0], from.lat, from.lng) &&
    isNearPoint(leg.coordinates[leg.coordinates.length - 1], to.lat, to.lng)
  )
}

function computePathDistanceKm(coords: [number, number][]): number {
  let total = 0
  for (let i = 1; i < coords.length; i++) {
    total += haversineKm(
      coords[i - 1][0],
      coords[i - 1][1],
      coords[i][0],
      coords[i][1],
    )
  }
  return Math.round(total * 10) / 10
}

function downsamplePath(
  coords: [number, number][],
  maxPoints = 1200,
): [number, number][] {
  if (coords.length <= maxPoints) return coords
  const result: [number, number][] = [coords[0]]
  const step = (coords.length - 1) / (maxPoints - 1)
  for (let i = 1; i < maxPoints - 1; i++) {
    result.push(coords[Math.round(i * step)])
  }
  result.push(coords[coords.length - 1])
  return result
}

function reverseSegmentLabel(label: string): string {
  const parenMatch = label.match(/^(.+?\()([^()]+)(\).*)$/)
  if (!parenMatch) return label
  const [, prefix, inner, suffix] = parenMatch
  if (!inner.includes('→')) return label
  const [routePart, ...restParts] = inner.split(' · ')
  const reversedStops = routePart
    .split(' → ')
    .map((s) => s.trim())
    .reverse()
    .join(' → ')
  const rebuilt = [reversedStops, ...restParts].join(' · ')
  return `${prefix}${rebuilt}${suffix}`
}

/**
 * Matches any intercity train leg along the bundled Tohoku & Hokkaido Shinkansen railway
 * geometry (in either direction, including full or partial corridors) and preserves
 * Seikan Undersea Tunnel segment metadata.
 */
function matchPrecomputedShinkansenRoute(
  from: ItineraryStop,
  to: ItineraryStop,
): PrecomputedRoadLeg | null {
  const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng)
  if (straightKm < 15) return null

  const baseLeg = PRECOMPUTED_ROAD_ROUTES['d8-s4->d8-s5']
  if (!baseLeg?.segments || baseLeg.segments.length === 0) return null

  interface FlatVertex {
    segIdx: number
    coord: [number, number]
  }
  const flat: FlatVertex[] = []
  baseLeg.segments.forEach((seg, segIdx) => {
    seg.coordinates.forEach((coord) => {
      flat.push({ segIdx, coord })
    })
  })
  if (flat.length < 2) return null

  let fromIdx = -1
  let fromMinKm = Infinity
  let toIdx = -1
  let toMinKm = Infinity

  for (let i = 0; i < flat.length; i++) {
    const [lat, lng] = flat[i].coord
    const dFrom = haversineKm(from.lat, from.lng, lat, lng)
    if (dFrom < fromMinKm) {
      fromMinKm = dFrom
      fromIdx = i
    }
    const dTo = haversineKm(to.lat, to.lng, lat, lng)
    if (dTo < toMinKm) {
      toMinKm = dTo
      toIdx = i
    }
  }

  if (fromMinKm > 18 || toMinKm > 18 || fromIdx === toIdx) {
    return null
  }

  const reversed = fromIdx > toIdx
  const sliced = reversed
    ? flat.slice(toIdx, fromIdx + 1).reverse()
    : flat.slice(fromIdx, toIdx + 1)

  const segments: RouteSegment[] = []
  const allCoords: [number, number][] = []

  for (const vertex of sliced) {
    const srcSeg = baseLeg.segments[vertex.segIdx]
    const lastSeg = segments[segments.length - 1]
    const label = reversed ? reverseSegmentLabel(srcSeg.label) : srcSeg.label
    if (!lastSeg || lastSeg.label !== label || lastSeg.kind !== srcSeg.kind) {
      const prevPt = allCoords[allCoords.length - 1]
      const segCoords: [number, number][] = prevPt
        ? [prevPt, vertex.coord]
        : [vertex.coord]
      segments.push({
        kind: srcSeg.kind,
        label,
        coordinates: segCoords,
      })
    } else {
      const lastPt = lastSeg.coordinates[lastSeg.coordinates.length - 1]
      if (
        !lastPt ||
        lastPt[0] !== vertex.coord[0] ||
        lastPt[1] !== vertex.coord[1]
      ) {
        lastSeg.coordinates.push(vertex.coord)
      }
    }

    const lastAll = allCoords[allCoords.length - 1]
    if (
      !lastAll ||
      lastAll[0] !== vertex.coord[0] ||
      lastAll[1] !== vertex.coord[1]
    ) {
      allCoords.push(vertex.coord)
    }
  }

  if (allCoords.length < 2) return null

  if (fromMinKm > 0.25) {
    const startPt: [number, number] = [from.lat, from.lng]
    allCoords.unshift(startPt)
    segments[0]?.coordinates.unshift(startPt)
  }
  if (toMinKm > 0.25) {
    const endPt: [number, number] = [to.lat, to.lng]
    allCoords.push(endPt)
    segments[segments.length - 1]?.coordinates.push(endPt)
  }

  const validSegments = segments.filter((s) => s.coordinates.length >= 2)

  return {
    kind: 'shinkansen',
    distanceKm: computePathDistanceKm(allCoords),
    coordinates: allCoords,
    segments: validSegments.length > 0 ? validSegments : undefined,
  }
}

function matchPrecomputedRoadByCoords(
  from: ItineraryStop,
  to: ItineraryStop,
): PrecomputedRoadLeg | null {
  for (const leg of Object.values(PRECOMPUTED_ROAD_ROUTES)) {
    if (leg.kind === 'shinkansen' || leg.coordinates.length < 2) continue
    if (precomputedMatchesStops(leg, from, to)) {
      return leg
    }
    if (
      isNearPoint(leg.coordinates[0], to.lat, to.lng) &&
      isNearPoint(leg.coordinates[leg.coordinates.length - 1], from.lat, from.lng)
    ) {
      return {
        ...leg,
        coordinates: [...leg.coordinates].reverse(),
      }
    }
  }
  return null
}

/**
 * Synchronously returns a precomputed or cached transit-mode route for a pair of stops,
 * or null if an asynchronous mode-specific lookup is needed.
 */
export function getCachedRoadRoute(
  from: ItineraryStop,
  to: ItineraryStop,
  mode?: TransitMode,
): PrecomputedRoadLeg | null {
  const effectiveMode = resolveRouteMode(from, mode)

  if (effectiveMode === 'ropeway') {
    const coords: [number, number][] = [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ]
    return {
      kind: 'road',
      distanceKm: computePathDistanceKm(coords),
      coordinates: coords,
    }
  }

  if (effectiveMode === 'flight') {
    const steps = 32
    const coords: [number, number][] = []
    const dLat = to.lat - from.lat
    const dLng = to.lng - from.lng
    // Gentle eastward/outward curve so the flight path reads cleanly separate from Shinkansen
    const curveLng = Math.max(0.6, Math.hypot(dLat, dLng) * 0.14)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const arc = Math.sin(Math.PI * t)
      coords.push([from.lat + dLat * t, from.lng + dLng * t + curveLng * arc])
    }
    return {
      kind: 'road',
      distanceKm: Math.round(haversineKm(from.lat, from.lng, to.lat, to.lng)),
      coordinates: coords,
    }
  }

  const cached = dynamicRouteCache.get(
    getCoordRouteKey(from, to, effectiveMode),
  )
  if (cached) return cached

  if (effectiveMode === 'train') {
    const shinkansen = matchPrecomputedShinkansenRoute(from, to)
    if (shinkansen) {
      dynamicRouteCache.set(
        getCoordRouteKey(from, to, effectiveMode),
        shinkansen,
      )
      return shinkansen
    }
    return null
  }

  if (effectiveMode === 'drive' || effectiveMode === 'bus') {
    if (hasGoogleMapsApiKey()) {
      return null
    }
    const idKey = getRouteKey(from, to)
    const precomputed = PRECOMPUTED_ROAD_ROUTES[idKey]
    if (
      precomputed &&
      precomputed.kind !== 'shinkansen' &&
      precomputedMatchesStops(precomputed, from, to)
    ) {
      return precomputed
    }
    return matchPrecomputedRoadByCoords(from, to)
  }

  return null
}

async function fetchOsrmGeometry(
  baseUrl: string,
  profile: 'driving' | 'foot',
  from: ItineraryStop,
  to: ItineraryStop,
): Promise<PrecomputedRoadLeg | null> {
  try {
    const url = `${baseUrl}/${profile}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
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
    const coords = downsamplePath(
      route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    )
    if (coords.length < 2) return null
    return {
      kind: 'road',
      distanceKm: Math.round((route.distance / 1000) * 10) / 10,
      coordinates: coords,
    }
  } catch {
    return null
  }
}

async function fetchBRouterRailGeometry(
  from: ItineraryStop,
  to: ItineraryStop,
): Promise<PrecomputedRoadLeg | null> {
  try {
    const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng)
    if (straightKm < 0.8) return null

    const url = `https://brouter.de/brouter?lonlats=${from.lng},${from.lat}|${to.lng},${to.lat}&profile=rail&alternativeidx=0&format=geojson`
    const res = await fetch(url)
    if (!res.ok) return null
    const data = (await res.json()) as {
      features?: {
        properties?: { 'track-length'?: string }
        geometry?: { coordinates?: [number, number, ...number[]][] }
      }[]
    }
    const feature = data.features?.[0]
    const rawCoords = feature?.geometry?.coordinates
    if (!rawCoords || rawCoords.length < 2) return null

    const trackMeters = Number.parseFloat(
      feature.properties?.['track-length'] ?? '',
    )
    const coords: [number, number][] = downsamplePath(
      rawCoords.map(([lng, lat]) => [lat, lng]),
    )
    const distKm = Number.isFinite(trackMeters)
      ? Math.round((trackMeters / 1000) * 10) / 10
      : computePathDistanceKm(coords)

    // Guard against track-gauge snapping detours (e.g. Shinkansen vs narrow-gauge loops)
    if (distKm > Math.max(straightKm * 2.4, straightKm + 20)) {
      return null
    }

    if (
      haversineKm(from.lat, from.lng, coords[0][0], coords[0][1]) > 0.15
    ) {
      coords.unshift([from.lat, from.lng])
    }
    const last = coords[coords.length - 1]
    if (haversineKm(to.lat, to.lng, last[0], last[1]) > 0.15) {
      coords.push([to.lat, to.lng])
    }

    return {
      kind: 'shinkansen',
      distanceKm: distKm,
      coordinates: coords,
    }
  } catch {
    return null
  }
}

/**
 * Fetches a real transit-mode route between any two stops and caches the result:
 * - Uses Google Maps Routes API polylines when an API key is configured
 * - Uses bundled Shinkansen tracks / BRouter OSM rail tracks for Train mode
 * - Uses OpenStreetMap pedestrian routing for Walk mode
 * - Uses full-detail OSRM driving routing for Car/Bus mode
 */
export async function fetchRoadRoute(
  from: ItineraryStop,
  to: ItineraryStop,
  mode?: TransitMode,
): Promise<PrecomputedRoadLeg | null> {
  const effectiveMode = resolveRouteMode(from, mode)
  const cached = getCachedRoadRoute(from, to, effectiveMode)
  if (cached) return cached

  const key = getCoordRouteKey(from, to, effectiveMode)
  const existing = inFlightRequests.get(key)
  if (existing) return existing

  const promise = (async () => {
    try {
      // 1. Official Google Maps Routes API polyline when API key is configured
      if (
        hasGoogleMapsApiKey() &&
        effectiveMode !== 'ropeway' &&
        effectiveMode !== 'flight'
      ) {
        const gRoute = await googleComputeRoute(
          { lat: from.lat, lng: from.lng, placeId: from.googlePlaceId },
          { lat: to.lat, lng: to.lng, placeId: to.googlePlaceId },
          effectiveMode,
        )
        if (gRoute?.coordinates && gRoute.coordinates.length >= 2) {
          const leg: PrecomputedRoadLeg = {
            kind: effectiveMode === 'train' ? 'shinkansen' : 'road',
            distanceKm:
              gRoute.distanceKm > 0
                ? gRoute.distanceKm
                : computePathDistanceKm(gRoute.coordinates),
            coordinates: downsamplePath(gRoute.coordinates),
          }
          dynamicRouteCache.set(key, leg)
          return leg
        }
      }

      // 2. Mode-specific open routing fallbacks
      let leg: PrecomputedRoadLeg | null = null

      if (effectiveMode === 'train') {
        leg = await fetchBRouterRailGeometry(from, to)
        if (!leg) {
          leg = await fetchOsrmGeometry(
            'https://router.project-osrm.org/route/v1',
            'driving',
            from,
            to,
          )
        }
      } else if (effectiveMode === 'walk') {
        leg = await fetchOsrmGeometry(
          'https://routing.openstreetmap.de/routed-foot/route/v1',
          'foot',
          from,
          to,
        )
        if (!leg) {
          leg = await fetchOsrmGeometry(
            'https://router.project-osrm.org/route/v1',
            'driving',
            from,
            to,
          )
        }
      } else {
        leg = await fetchOsrmGeometry(
          'https://router.project-osrm.org/route/v1',
          'driving',
          from,
          to,
        )
      }

      if (leg) {
        dynamicRouteCache.set(key, leg)
      }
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
  mode: TransitMode,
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

export function haversineKm(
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

export function formatDistanceKm(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.max(50, Math.round((distanceKm * 1000) / 10) * 10)} m`
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1)} km`
  }
  return `${Math.round(distanceKm)} km`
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
  const initialStraightKm = haversineKm(from.lat, from.lng, to.lat, to.lng)
  if (initialStraightKm < 0.05) {
    const modeWord =
      mode === 'train' ? 'Train' : mode === 'drive' ? 'Car' : 'Walk'
    return {
      mode,
      duration: '1 min',
      distanceKm: 0,
      label: `${modeWord} · 0 m`,
    }
  }

  if (hasGoogleMapsApiKey()) {
    const gRoute = await googleComputeRoute(
      { lat: from.lat, lng: from.lng, placeId: from.googlePlaceId },
      { lat: to.lat, lng: to.lng, placeId: to.googlePlaceId },
      mode,
    )
    if (gRoute && gRoute.durationSec > 0) {
      const duration = formatMinutesDuration(gRoute.durationSec / 60)
      const distText = formatDistanceKm(gRoute.distanceKm)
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
  const fallbackFactor = mode === 'walk' ? 1.2 : 1.28
  const roundKm = (km: number) =>
    km < 1 ? Math.round(km * 100) / 100 : Math.round(km * 10) / 10

  let distanceKm = roundKm(straightKm * fallbackFactor)
  let osrmDurationSec: number | null = null

  // Use a real pedestrian OSRM server for walk mode; router.project-osrm.org only runs a car profile
  const osrmBaseUrl =
    mode === 'walk'
      ? 'https://routing.openstreetmap.de/routed-foot/route/v1/foot'
      : 'https://router.project-osrm.org/route/v1/driving'

  try {
    const url = `${osrmBaseUrl}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`
    const res = await fetch(url)
    if (res.ok) {
      const data = (await res.json()) as {
        code?: string
        routes?: { distance: number; duration: number }[]
      }
      const route = data.routes?.[0]
      if (data.code === 'Ok' && route && route.distance > 0) {
        const rawKm = route.distance / 1000
        // Guard against station-track / viaduct detours when a station pin is on the far side of tracks
        const isUnrealisticWalkDetour =
          mode === 'walk' && rawKm > Math.max(straightKm * 1.9, straightKm + 0.45)
        if (!isUnrealisticWalkDetour) {
          distanceKm = roundKm(rawKm)
          osrmDurationSec = route.duration
        }
      }
    }
  } catch {
    // Fall back to calibrated Haversine estimation
  }

  let minutes: number
  if (mode === 'walk') {
    // Verify implied walking speed is realistic (2.5–7.5 km/h); otherwise use ~4.8 km/h
    const impliedKmh =
      osrmDurationSec && osrmDurationSec > 0
        ? distanceKm / (osrmDurationSec / 3600)
        : 99
    if (osrmDurationSec && impliedKmh <= 7.5 && impliedKmh >= 2.5) {
      minutes = osrmDurationSec / 60
    } else {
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
  const distText = formatDistanceKm(distanceKm)
  const modeWord =
    mode === 'train' ? 'Train' : mode === 'drive' ? 'Car' : 'Walk'

  return {
    mode,
    duration,
    distanceKm,
    label: `${modeWord} · ${distText}`,
  }
}
