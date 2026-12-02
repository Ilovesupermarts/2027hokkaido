import { BedDouble, Loader2, MapPin } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { findCuratedCityByName } from '../../utils/weatherAndCities'
import { INPUT_CLS } from '../ui'

export interface PlaceSuggestion {
  id: string
  name: string
  subtitle: string
  category: string
  isLodging: boolean
}

interface PlaceAutocompleteProps {
  id?: string
  value: string
  biasCity?: string
  savedPlaces?: { name: string; subtitle: string }[]
  onChange: (nextValue: string) => void
  placeholder?: string
}

interface PhotonFeature {
  properties?: {
    osm_id?: number
    name?: string
    osm_key?: string
    osm_value?: string
    locality?: string
    district?: string
    city?: string
    state?: string
    country?: string
  }
}

const CURATED_LODGING: PlaceSuggestion[] = [
  { id: 'h-nikko', name: 'JR Tower Hotel Nikko Sapporo', subtitle: 'Sapporo Station, Hokkaido, Japan', category: 'Hotel', isLodging: true },
  { id: 'h-furano-prince', name: 'New Furano Prince Hotel', subtitle: 'Furano, Hokkaido, Japan', category: 'Resort', isLodging: true },
  { id: 'h-takimotokan', name: 'Dai-ichi Takimotokan Ryokan', subtitle: 'Noboribetsu Onsen, Hokkaido, Japan', category: 'Ryokan', isLodging: true },
  { id: 'h-lavista', name: 'La Vista Hakodate Bay', subtitle: 'Hakodate, Hokkaido, Japan', category: 'Hotel', isLodging: true },
  { id: 'h-sapporo-grand', name: 'Sapporo Grand Hotel', subtitle: 'Chuo-ku, Sapporo, Hokkaido', category: 'Hotel', isLodging: true },
  { id: 'h-cross-sapporo', name: 'Cross Hotel Sapporo', subtitle: 'Chuo-ku, Sapporo, Hokkaido', category: 'Hotel', isLodging: true },
  { id: 'h-keio-sapporo', name: 'Keio Plaza Hotel Sapporo', subtitle: 'Sapporo Station, Hokkaido', category: 'Hotel', isLodging: true },
  { id: 'h-dormy-otaru', name: 'Dormy Inn Premium Otaru', subtitle: 'Otaru Station, Hokkaido', category: 'Hotel', isLodging: true },
  { id: 'h-jr-asahikawa', name: 'JR Inn Asahikawa', subtitle: 'Asahikawa Station, Hokkaido', category: 'Hotel', isLodging: true },
  { id: 'h-windsor-toya', name: 'The Windsor Hotel Toya', subtitle: 'Lake Toya, Hokkaido', category: 'Resort', isLodging: true },
  { id: 'h-hilton-niseko', name: 'Hilton Niseko Village', subtitle: 'Niseko, Hokkaido', category: 'Resort', isLodging: true },
  { id: 'h-shinagawa-prince', name: 'Shinagawa Prince Hotel', subtitle: 'Minato, Tokyo, Japan', category: 'Hotel', isLodging: true },
  { id: 'h-gracery-shinjuku', name: 'Hotel Gracery Shinjuku', subtitle: 'Shinjuku, Tokyo, Japan', category: 'Hotel', isLodging: true },
  { id: 'h-shinjuku-prince', name: 'Shinjuku Prince Hotel', subtitle: 'Shinjuku, Tokyo, Japan', category: 'Hotel', isLodging: true },
  { id: 'h-villa-haneda', name: 'Hotel Villa Fontaine Grand Haneda Airport', subtitle: 'Haneda Airport, Tokyo, Japan', category: 'Airport Hotel', isLodging: true },
  { id: 'h-haneda-excel', name: 'Haneda Excel Hotel Tokyu', subtitle: 'Haneda Terminal 2, Tokyo, Japan', category: 'Airport Hotel', isLodging: true },
  { id: 'h-tokyo-station', name: 'The Tokyo Station Hotel', subtitle: 'Marunouchi, Tokyo, Japan', category: 'Hotel', isLodging: true },
  { id: 'h-keio-shinjuku', name: 'Keio Plaza Hotel Tokyo', subtitle: 'Shinjuku, Tokyo, Japan', category: 'Hotel', isLodging: true },
]

const placeSearchCache = new Map<string, PlaceSuggestion[]>()

function formatCategoryLabel(key?: string, value?: string): {
  label: string
  isLodging: boolean
} {
  const v = (value ?? '').toLowerCase()
  const k = (key ?? '').toLowerCase()
  if (v === 'hotel' || v === 'motel') return { label: 'Hotel', isLodging: true }
  if (v === 'guest_house' || v === 'hostel' || v === 'chalet' || v === 'apartment') {
    return { label: 'Stay', isLodging: true }
  }
  if (v === 'resort') return { label: 'Resort', isLodging: true }
  if (v === 'station' || k === 'railway') return { label: 'Station', isLodging: false }
  if (v === 'aerodrome' || k === 'aeroway') return { label: 'Airport', isLodging: false }
  if (k === 'tourism') return { label: 'Place', isLodging: false }
  if (v === 'city' || v === 'town' || v === 'suburb' || v === 'neighbourhood') {
    return { label: 'Area', isLodging: false }
  }
  return { label: 'Location', isLodging: false }
}

async function searchMapPlaces(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  signal: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const cacheKey = `${query.toLowerCase()}|${biasCoords ? `${biasCoords.lat.toFixed(1)},${biasCoords.lng.toFixed(1)}` : 'global'}`
  const cached = placeSearchCache.get(cacheKey)
  if (cached) return cached

  try {
    const params = new URLSearchParams({
      q: query,
      limit: '6',
      lang: 'en',
    })
    if (biasCoords) {
      params.set('lat', String(biasCoords.lat))
      params.set('lon', String(biasCoords.lng))
    }

    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
    })
    if (!res.ok) throw new Error(`Photon HTTP ${res.status}`)

    const data = (await res.json()) as { features?: PhotonFeature[] }
    const results: PlaceSuggestion[] = []
    const seen = new Set<string>()

    for (const f of data.features ?? []) {
      const p = f.properties
      const name = p?.name?.trim()
      if (!name) continue

      const subtitleParts = [p?.locality, p?.district, p?.city, p?.country].filter(
        (part): part is string =>
          Boolean(part) && part!.toLowerCase() !== name.toLowerCase(),
      )
      const uniqueSub = Array.from(new Set(subtitleParts)).join(', ')
      const dedupeKey = `${name.toLowerCase()}|${uniqueSub.toLowerCase()}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)

      const { label, isLodging } = formatCategoryLabel(p?.osm_key, p?.osm_value)
      results.push({
        id: `photon-${p?.osm_id ?? results.length}-${name}`,
        name,
        subtitle: uniqueSub || p?.state || '',
        category: label,
        isLodging,
      })
    }

    placeSearchCache.set(cacheKey, results)
    return results
  } catch {
    if (signal.aborted) return []
    // Fallback to OpenStreetMap Nominatim
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
        query,
      )}`
      const res = await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) return []
      const hits = (await res.json()) as {
        place_id: number
        display_name: string
        type?: string
        class?: string
      }[]
      const mapped = hits.map((h) => {
        const parts = h.display_name.split(',').map((s) => s.trim())
        const { label, isLodging } = formatCategoryLabel(h.class, h.type)
        return {
          id: `nom-${h.place_id}`,
          name: parts[0] || h.display_name,
          subtitle: parts.slice(1, 4).join(', '),
          category: label,
          isLodging,
        }
      })
      placeSearchCache.set(cacheKey, mapped)
      return mapped
    } catch {
      return []
    }
  }
}

/**
 * Real-map-style place & hotel autocomplete for Overnight Base, combining
 * saved itinerary accommodations, curated Japan hotels, and live Photon/OSM map search
 * biased to the day's selected Region / City.
 */
export function PlaceAutocomplete({
  id,
  value,
  biasCity,
  savedPlaces = [],
  onChange,
  placeholder = 'Search hotel, ryokan, or area (like a map)...',
}: PlaceAutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const [remoteState, setRemoteState] = useState<{
    query: string
    items: PlaceSuggestion[]
    loading: boolean
  }>({ query: '', items: [], loading: false })
  const containerRef = useRef<HTMLDivElement>(null)

  const trimmed = value.trim()
  const biasCoords = useMemo(() => {
    if (!biasCity) return null
    const city = findCuratedCityByName(biasCity)
    return city ? { lat: city.lat, lng: city.lng } : null
  }, [biasCity])

  const localMatches = useMemo(() => {
    const q = trimmed.toLowerCase()
    const biasLower = (biasCity ?? '').trim().toLowerCase()

    const savedSuggestions: PlaceSuggestion[] = savedPlaces.map((p, idx) => ({
      id: `saved-${idx}-${p.name}`,
      name: p.name,
      subtitle: p.subtitle,
      category: 'Trip Hotel',
      isLodging: true,
    }))

    const pool: PlaceSuggestion[] = []
    const seen = new Set<string>()
    for (const item of [...savedSuggestions, ...CURATED_LODGING]) {
      const k = item.name.toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      pool.push(item)
    }

    const filtered = q
      ? pool.filter((item) =>
          `${item.name} ${item.subtitle}`.toLowerCase().includes(q),
        )
      : pool

    // Prioritize places matching the active day's city
    return filtered
      .sort((a, b) => {
        const aBias =
          biasLower &&
          `${a.name} ${a.subtitle}`.toLowerCase().includes(biasLower)
        const bBias =
          biasLower &&
          `${b.name} ${b.subtitle}`.toLowerCase().includes(biasLower)
        if (aBias && !bBias) return -1
        if (!aBias && bBias) return 1
        return 0
      })
      .slice(0, 6)
  }, [trimmed, biasCity, savedPlaces])

  const suggestions = useMemo(() => {
    const remoteItems = remoteState.query === trimmed ? remoteState.items : []
    const seen = new Set<string>()
    const merged: PlaceSuggestion[] = []
    for (const item of [...localMatches, ...remoteItems]) {
      const k = item.name.toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      merged.push(item)
    }
    return merged.slice(0, 8)
  }, [localMatches, remoteState, trimmed])

  const loading = open && trimmed.length >= 2 && remoteState.loading

  useEffect(() => {
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
    }
  }, [])

  useEffect(() => {
    if (!open || trimmed.length < 2) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setRemoteState((prev) => ({ ...prev, query: trimmed, loading: true }))
      void searchMapPlaces(trimmed, biasCoords, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setRemoteState({ query: trimmed, items, loading: false })
            setHighlightedIdx(0)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemoteState((prev) => ({ ...prev, loading: false }))
          }
        })
    }, 240)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, trimmed, biasCoords])

  const commitPlace = (place: PlaceSuggestion) => {
    onChange(place.name)
    setOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown') setOpen(true)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIdx((i) => Math.min(suggestions.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIdx((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && suggestions[highlightedIdx]) {
      e.preventDefault()
      commitPlace(suggestions[highlightedIdx])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <BedDouble className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1E7A6E]" />
        <input
          id={id}
          type="text"
          value={value}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className={`${INPUT_CLS} pr-8 pl-8.5`}
        />
        {loading && (
          <Loader2 className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#64748B]" />
        )}
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1 shadow-xl">
          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#64748B]">
              {loading
                ? 'Searching map locations...'
                : 'Type any hotel, ryokan, or neighborhood name.'}
            </div>
          ) : (
            <ul role="listbox" className="space-y-0.5">
              {suggestions.map((place, idx) => {
                const isActive = idx === highlightedIdx
                return (
                  <li key={place.id} role="option" aria-selected={isActive}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault()
                        commitPlace(place)
                      }}
                      onClick={() => commitPlace(place)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? 'bg-[#1E7A6E]/8 text-[#1E7A6E]'
                          : 'text-[#111827] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            place.isLodging
                              ? 'bg-[#1E7A6E]/10 text-[#1E7A6E]'
                              : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {place.isLodging ? (
                            <BedDouble className="h-3.5 w-3.5" />
                          ) : (
                            <MapPin className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#111827]">
                            {place.name}
                          </div>
                          {place.subtitle && (
                            <div className="truncate text-[11px] text-[#64748B]">
                              {place.subtitle}
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="shrink-0 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                        {place.category}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
