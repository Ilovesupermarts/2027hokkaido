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

/**
 * Synchronously returns a precomputed or cached real road route for a pair of stops,
 * or null if it needs an asynchronous OSRM lookup (e.g., non-consecutive filtered stops).
 */
export function getCachedRoadRoute(
  from: ItineraryStop,
  to: ItineraryStop,
): PrecomputedRoadLeg | null {
  const key = getRouteKey(from, to)
  return PRECOMPUTED_ROAD_ROUTES[key] ?? dynamicRouteCache.get(key) ?? null
}

/**
 * Fetches a real road route between any two stops via OSRM and caches the result.
 * Used as a dynamic fallback when category/search filters connect non-adjacent stops.
 */
export async function fetchRoadRoute(
  from: ItineraryStop,
  to: ItineraryStop,
): Promise<PrecomputedRoadLeg | null> {
  const cached = getCachedRoadRoute(from, to)
  if (cached) return cached

  const key = getRouteKey(from, to)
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
