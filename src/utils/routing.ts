import {
  PRECOMPUTED_ROAD_ROUTES,
  type PrecomputedRoadLeg,
} from '../data/routes'
import type { ItineraryStop } from '../types/itinerary'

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

export function buildGoogleMapsPlaceUrl(stop: ItineraryStop): string {
  const loc = getStopLocationLabel(stop)
  const query = loc
    ? `${stop.title}, ${loc}`
    : stop.lat && stop.lng
      ? `${stop.lat},${stop.lng}`
      : stop.title
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function buildGoogleMapsDirectionsUrl(
  from: ItineraryStop,
  to: ItineraryStop,
  mode: 'walk' | 'train' | 'bus' | 'drive' | 'ropeway',
): string {
  const origin =
    from.lat && from.lng
      ? `${from.lat},${from.lng}`
      : getStopLocationLabel(from) || from.title
  const destination =
    to.lat && to.lng
      ? `${to.lat},${to.lng}`
      : getStopLocationLabel(to) || to.title
  const travelmode =
    mode === 'drive' ? 'driving' : mode === 'walk' ? 'walking' : 'transit'
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=${travelmode}`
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

/**
 * Auto-calculates travel time between two stops for Train, Car, or Walk
 * using live OSRM road/foot routing with realistic speed calibration and Haversine fallback.
 */
export async function calculateTransitDuration(
  from: ItineraryStop,
  to: ItineraryStop,
  mode: SimpleTransitMode,
): Promise<CalculatedTransit> {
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
    // Train / rail transit calibration for Japan (station access + wait + rail travel)
    if (distanceKm < 1.5) {
      minutes = 8 + (distanceKm / 20) * 60
    } else if (distanceKm < 15) {
      // Urban metro / JR local + station transfer/walk
      minutes = 10 + (distanceKm / 30) * 60
    } else if (distanceKm < 80) {
      // Rapid / suburban rail
      minutes = 12 + (distanceKm / 58) * 60
    } else if (distanceKm < 250) {
      // Limited Express
      minutes = 15 + (distanceKm / 82) * 60
    } else {
      // Shinkansen / inter-regional rail
      minutes = 20 + (distanceKm / 165) * 60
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
