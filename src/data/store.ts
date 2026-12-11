import { useCallback, useEffect, useState } from 'react'
import type { ItineraryBundle } from '../types/itinerary'
import { toComparableBundle } from '../utils/bookingSecrets'
import { buildDateRangesFromDays } from '../utils/dates'
import { DEFAULT_ITINERARY_BUNDLE } from './itinerary'

export const ITINERARY_OVERRIDE_KEY = 'hokkaido2027_itinerary_bundle_v1'
export const ITINERARY_BACKUP_KEY = 'hokkaido2027_itinerary_bundle_v1_backup'
export const ITINERARY_BASE_REMOTE_TS_KEY = 'hokkaido2027_base_remote_ts_v1'
const ITINERARY_UPDATED_EVENT = 'hokkaido2027:itinerary-updated'

export type BundleSource = 'bundled' | 'local-override'

export interface LoadedBundle {
  bundle: ItineraryBundle
  source: BundleSource
}

export function cloneBundle(bundle: ItineraryBundle): ItineraryBundle {
  return JSON.parse(JSON.stringify(bundle)) as ItineraryBundle
}

export function isValidItineraryBundle(value: unknown): value is ItineraryBundle {
  if (!value || typeof value !== 'object') return false
  const obj = value as Record<string, unknown>
  if (!obj.tripMetadata || typeof obj.tripMetadata !== 'object') return false
  if (!Array.isArray(obj.days)) return false
  if (!Array.isArray(obj.flights)) return false
  if (!Array.isArray(obj.accommodations)) return false
  if (!Array.isArray(obj.transitGuide)) return false
  if (!Array.isArray(obj.packingList)) return false
  if (!Array.isArray(obj.phrases)) return false
  if (!Array.isArray(obj.budgetBreakdown)) return false
  return true
}

function parseTimestamp(iso: string | undefined): number {
  if (!iso) return 0
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? 0 : ms
}

/** JSON.stringify with object keys sorted, so key order never matters. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, val: unknown) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const sorted: Record<string, unknown> = {}
      for (const k of Object.keys(val as Record<string, unknown>).sort()) {
        sorted[k] = (val as Record<string, unknown>)[k]
      }
      return sorted
    }
    return val
  })
}

function normalizeForContentCompare(bundle: ItineraryBundle): string {
  // An Admin draft with unlocked (opened) booking details compares equal to the
  // sealed bundle it was opened from, as long as those details are unchanged.
  const { updatedAt: _ignored, ...rest } = toComparableBundle(bundle)
  return stableStringify(rest)
}

/**
 * Compares two itinerary bundles by actual content, ignoring `updatedAt` timestamps.
 */
export function bundlesHaveSameContent(
  a: ItineraryBundle,
  b: ItineraryBundle,
): boolean {
  try {
    return normalizeForContentCompare(a) === normalizeForContentCompare(b)
  } catch {
    return false
  }
}

export function saveLocalBackupBundle(bundle: ItineraryBundle): void {
  try {
    window.localStorage.setItem(ITINERARY_BACKUP_KEY, JSON.stringify(bundle))
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalBackupBundle(): ItineraryBundle | null {
  try {
    const raw = window.localStorage.getItem(ITINERARY_BACKUP_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isValidItineraryBundle(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function clearLocalBackupBundle(): void {
  try {
    window.localStorage.removeItem(ITINERARY_BACKUP_KEY)
  } catch {
    // ignore storage errors
  }
}

export function loadBaseRemoteUpdatedAt(): string {
  try {
    const stored = window.localStorage.getItem(ITINERARY_BASE_REMOTE_TS_KEY)
    const storedMs = parseTimestamp(stored ?? undefined)
    const bundledMs = parseTimestamp(DEFAULT_ITINERARY_BUNDLE.updatedAt)
    if (stored && storedMs >= bundledMs) {
      return stored
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ITINERARY_BUNDLE.updatedAt
}

export function saveBaseRemoteUpdatedAt(iso: string): void {
  try {
    if (iso.trim()) {
      window.localStorage.setItem(ITINERARY_BASE_REMOTE_TS_KEY, iso.trim())
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Loads the active itinerary bundle.
 * If a local admin update exists in localStorage AND is newer than the currently deployed build,
 * it is used immediately for instant preview.
 * If a newer build was deployed from another device while this browser had DIFFERENT unpublished
 * local edits, those edits are preserved in `ITINERARY_BACKUP_KEY` so Admin Studio can recover them
 * instead of silently losing work.
 */
export function loadItineraryBundle(): LoadedBundle {
  try {
    const raw = window.localStorage.getItem(ITINERARY_OVERRIDE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isValidItineraryBundle(parsed)) {
        if (bundlesHaveSameContent(parsed, DEFAULT_ITINERARY_BUNDLE)) {
          // Deployed site matches local edits verbatim — safe to clear override
          window.localStorage.removeItem(ITINERARY_OVERRIDE_KEY)
        } else {
          const overrideMs = parseTimestamp(parsed.updatedAt)
          const bundledMs = parseTimestamp(DEFAULT_ITINERARY_BUNDLE.updatedAt)
          if (overrideMs > bundledMs) {
            return { bundle: parsed, source: 'local-override' }
          }
          // Deployed build is newer AND content differs: preserve unpublished local edits in backup!
          try {
            window.localStorage.setItem(ITINERARY_BACKUP_KEY, raw)
          } catch {
            // ignore backup storage quota errors
          }
          window.localStorage.removeItem(ITINERARY_OVERRIDE_KEY)
        }
      }
    }
  } catch {
    // ignore storage read errors
  }

  return {
    bundle: cloneBundle(DEFAULT_ITINERARY_BUNDLE),
    source: 'bundled',
  }
}

export function saveLocalItineraryBundle(
  bundle: ItineraryBundle,
  explicitTimestamp?: string,
): ItineraryBundle {
  const stamped: ItineraryBundle = {
    ...bundle,
    version: bundle.version || 1,
    updatedAt: explicitTimestamp ?? new Date().toISOString(),
  }
  const serialized = JSON.stringify(stamped)
  try {
    window.localStorage.setItem(ITINERARY_OVERRIDE_KEY, serialized)
  } catch {
    // Free up space from any older backup copy and retry once
    try {
      window.localStorage.removeItem(ITINERARY_BACKUP_KEY)
    } catch {
      // ignore
    }
    window.localStorage.setItem(ITINERARY_OVERRIDE_KEY, serialized)
  }
  window.dispatchEvent(new CustomEvent(ITINERARY_UPDATED_EVENT))
  return stamped
}

/**
 * Attempts to persist the itinerary bundle in localStorage without throwing if
 * pending embedded base64 photos exceed the browser's ~5 MB localStorage quota.
 */
export function trySaveLocalItineraryBundle(
  bundle: ItineraryBundle,
  explicitTimestamp?: string,
): { bundle: ItineraryBundle; savedLocally: boolean; error?: Error } {
  const stamped: ItineraryBundle = {
    ...bundle,
    version: bundle.version || 1,
    updatedAt: explicitTimestamp ?? new Date().toISOString(),
  }
  try {
    const saved = saveLocalItineraryBundle(stamped, stamped.updatedAt)
    return { bundle: saved, savedLocally: true }
  } catch (err) {
    return {
      bundle: stamped,
      savedLocally: false,
      error: err instanceof Error ? err : new Error(String(err)),
    }
  }
}

export function clearLocalItineraryOverride(): void {
  try {
    window.localStorage.removeItem(ITINERARY_OVERRIDE_KEY)
    window.dispatchEvent(new CustomEvent(ITINERARY_UPDATED_EVENT))
  } catch {
    // ignore storage errors
  }
}

export function deriveShortDateRange(bundle: ItineraryBundle): string {
  if (bundle.tripMetadata.shortDateRange?.trim()) {
    return bundle.tripMetadata.shortDateRange.trim()
  }
  const derived = buildDateRangesFromDays(bundle.days).shortDateRange
  return derived || bundle.tripMetadata.dateRange
}

export function deriveCircuitRoute(bundle: ItineraryBundle): string {
  if (bundle.tripMetadata.circuitRoute?.trim()) {
    return bundle.tripMetadata.circuitRoute.trim()
  }
  const uniqueRegions: string[] = []
  for (const day of bundle.days) {
    const region = day.region.trim()
    if (region && uniqueRegions[uniqueRegions.length - 1] !== region) {
      uniqueRegions.push(region)
    }
  }
  return uniqueRegions.join(' → ')
}

/**
 * React hook used by the main site so updates saved in admin.html apply immediately
 * across tabs (via window storage events) and on page reload.
 */
export function useItineraryBundle() {
  const [loaded, setLoaded] = useState<LoadedBundle>(() => loadItineraryBundle())

  const refresh = useCallback(() => {
    setLoaded(loadItineraryBundle())
  }, [])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === ITINERARY_OVERRIDE_KEY) {
        refresh()
      }
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(ITINERARY_UPDATED_EVENT, refresh)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(ITINERARY_UPDATED_EVENT, refresh)
    }
  }, [refresh])

  return {
    bundle: loaded.bundle,
    source: loaded.source,
    refresh,
  }
}
