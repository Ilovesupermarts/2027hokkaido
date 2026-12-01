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
