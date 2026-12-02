import { CheckCircle2, Loader2, MapPin, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { findCuratedCityByName } from '../../utils/weatherAndCities'
import { INPUT_CLS } from '../ui'

export interface LocationSuggestion {
  id: string
  name: string
  subtitle: string
  fullLabel: string
  lat: number
  lng: number
  category: string
}

interface LocationAutocompleteProps {
  id?: string
  value: string
  hasCoordinates?: boolean
  biasCity?: string
  onChangeText: (text: string) => void
  onSelectLocation: (place: LocationSuggestion) => void
  placeholder?: string
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number] // [lng, lat]
  }
  properties?: {
    osm_id?: number
    name?: string
    osm_key?: string
    osm_value?: string
    street?: string
    housenumber?: string
    locality?: string
    district?: string
    city?: string
    state?: string
    country?: string
  }
}

const CURATED_LOCATIONS: LocationSuggestion[] = [
  // Tokyo
  { id: 'loc-hnd', name: 'Haneda Airport (HND)', subtitle: 'Ota City, Tokyo, Japan', fullLabel: 'Haneda Airport (HND), Ota City, Tokyo', lat: 35.5494, lng: 139.7798, category: 'Airport' },
  { id: 'loc-nrt', name: 'Narita International Airport (NRT)', subtitle: 'Narita, Chiba, Japan', fullLabel: 'Narita International Airport (NRT), Chiba', lat: 35.772, lng: 140.3929, category: 'Airport' },
  { id: 'loc-tokyo-stn', name: 'Tokyo Station', subtitle: 'Marunouchi, Chiyoda City, Tokyo', fullLabel: 'Tokyo Station, Chiyoda City, Tokyo', lat: 35.6812, lng: 139.7671, category: 'Station' },
  { id: 'loc-shibuya', name: 'Shibuya Crossing', subtitle: 'Shibuya City, Tokyo, Japan', fullLabel: 'Shibuya Crossing, Shibuya, Tokyo', lat: 35.6595, lng: 139.7004, category: 'Landmark' },
  { id: 'loc-sensoji', name: 'Senso-ji Temple', subtitle: 'Asakusa, Taito City, Tokyo', fullLabel: 'Senso-ji Temple, Asakusa, Tokyo', lat: 35.7148, lng: 139.7967, category: 'Temple' },
  { id: 'loc-shinjuku', name: 'Shinjuku Station', subtitle: 'Shinjuku City, Tokyo, Japan', fullLabel: 'Shinjuku Station, Shinjuku, Tokyo', lat: 35.6896, lng: 139.7006, category: 'Station' },
  { id: 'loc-ginza', name: 'Ginza', subtitle: 'Chuo City, Tokyo, Japan', fullLabel: 'Ginza, Chuo City, Tokyo', lat: 35.6721, lng: 139.7654, category: 'District' },
  { id: 'loc-tsukiji', name: 'Tsukiji Outer Market', subtitle: 'Chuo City, Tokyo, Japan', fullLabel: 'Tsukiji Outer Market, Chuo City, Tokyo', lat: 35.6655, lng: 139.7707, category: 'Market' },
  { id: 'loc-skytree', name: 'Tokyo Skytree', subtitle: 'Sumida City, Tokyo, Japan', fullLabel: 'Tokyo Skytree, Sumida, Tokyo', lat: 35.7101, lng: 139.8107, category: 'Landmark' },
  { id: 'loc-teamlab', name: 'teamLab Planets TOKYO', subtitle: 'Toyosu, Koto City, Tokyo', fullLabel: 'teamLab Planets TOKYO, Toyosu, Tokyo', lat: 35.6491, lng: 139.7898, category: 'Museum' },
  // Hokkaido
  { id: 'loc-cts', name: 'New Chitose Airport (CTS)', subtitle: 'Bibi, Chitose, Hokkaido', fullLabel: 'New Chitose Airport (CTS), Chitose, Hokkaido', lat: 42.7752, lng: 141.6923, category: 'Airport' },
  { id: 'loc-sapporo-stn', name: 'Sapporo Station', subtitle: 'Kita-ku, Sapporo, Hokkaido', fullLabel: 'Sapporo Station, Sapporo, Hokkaido', lat: 43.0687, lng: 141.3508, category: 'Station' },
  { id: 'loc-odori', name: 'Odori Park', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Odori Park, Chuo-ku, Sapporo, Hokkaido', lat: 43.0598, lng: 141.3489, category: 'Park' },
  { id: 'loc-susukino', name: 'Susukino', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Susukino, Chuo-ku, Sapporo, Hokkaido', lat: 43.0554, lng: 141.3534, category: 'District' },
  { id: 'loc-nijo', name: 'Nijo Market', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Nijo Market, Sapporo, Hokkaido', lat: 43.0587, lng: 141.3592, category: 'Market' },
  { id: 'loc-shiroi', name: 'Shiroi Koibito Park', subtitle: 'Nishi-ku, Sapporo, Hokkaido', fullLabel: 'Shiroi Koibito Park, Sapporo, Hokkaido', lat: 43.0887, lng: 141.2708, category: 'Attraction' },
  { id: 'loc-moiwa', name: 'Mt. Moiwa Ropeway', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Mt. Moiwa Ropeway, Sapporo, Hokkaido', lat: 43.0355, lng: 141.3315, category: 'Viewpoint' },
  { id: 'loc-otaru-canal', name: 'Otaru Canal', subtitle: 'Minatomachi, Otaru, Hokkaido', fullLabel: 'Otaru Canal, Otaru, Hokkaido', lat: 43.1995, lng: 141.0017, category: 'Landmark' },
  { id: 'loc-otaru-stn', name: 'Otaru Station', subtitle: 'Inaho, Otaru, Hokkaido', fullLabel: 'Otaru Station, Otaru, Hokkaido', lat: 43.1977, lng: 140.9937, category: 'Station' },
  { id: 'loc-asahiyama', name: 'Asahiyama Zoo', subtitle: 'Kuranuma, Asahikawa, Hokkaido', fullLabel: 'Asahiyama Zoo, Asahikawa, Hokkaido', lat: 43.7685, lng: 142.4796, category: 'Zoo' },
  { id: 'loc-furano-farm', name: 'Farm Tomita', subtitle: 'Nakafurano, Sorachi, Hokkaido', fullLabel: 'Farm Tomita, Nakafurano, Hokkaido', lat: 43.4188, lng: 142.4272, category: 'Farm' },
  { id: 'loc-blue-pond', name: 'Shirogane Blue Pond', subtitle: 'Shirogane, Biei, Hokkaido', fullLabel: 'Shirogane Blue Pond, Biei, Hokkaido', lat: 43.4934, lng: 142.614, category: 'Nature' },
  { id: 'loc-jigokudani', name: 'Noboribetsu Jigokudani (Hell Valley)', subtitle: 'Noboribetsu Onsen, Hokkaido', fullLabel: 'Noboribetsu Jigokudani, Noboribetsu, Hokkaido', lat: 42.4979, lng: 141.1481, category: 'Nature' },
  { id: 'loc-hakodate-mt', name: 'Mt. Hakodate Ropeway', subtitle: 'Motomachi, Hakodate, Hokkaido', fullLabel: 'Mt. Hakodate Ropeway, Hakodate, Hokkaido', lat: 41.7606, lng: 140.7132, category: 'Viewpoint' },
  { id: 'loc-goryokaku', name: 'Goryokaku Tower & Fort', subtitle: 'Goryokakucho, Hakodate, Hokkaido', fullLabel: 'Goryokaku Tower, Hakodate, Hokkaido', lat: 41.7946, lng: 140.7539, category: 'Landmark' },
  { id: 'loc-hakodate-mkt', name: 'Hakodate Morning Market', subtitle: 'Wakamatsucho, Hakodate, Hokkaido', fullLabel: 'Hakodate Morning Market, Hakodate, Hokkaido', lat: 41.7717, lng: 140.7254, category: 'Market' },
]

const searchCache = new Map<string, LocationSuggestion[]>()

function formatCategory(key?: string, value?: string): string {
  const k = (key ?? '').toLowerCase()
  const v = (value ?? '').toLowerCase()
  if (v === 'aerodrome' || k === 'aeroway') return 'Airport'
  if (v === 'station' || k === 'railway') return 'Station'
  if (v === 'hotel' || v === 'motel' || v === 'resort' || v === 'guest_house') return 'Hotel'
  if (v === 'restaurant' || v === 'cafe' || v === 'fast_food') return 'Dining'
  if (v === 'park' || k === 'leisure') return 'Park'
  if (k === 'tourism') return 'Attraction'
  if (k === 'shop') return 'Shop'
  if (v === 'city' || v === 'town' || v === 'suburb' || v === 'neighbourhood') return 'Area'
  return 'Place'
}

async function searchPlacesWithCoords(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  signal: AbortSignal,
): Promise<LocationSuggestion[]> {
  const cacheKey = `${query.toLowerCase()}|${biasCoords ? `${biasCoords.lat.toFixed(1)},${biasCoords.lng.toFixed(1)}` : 'global'}`
  const cached = searchCache.get(cacheKey)
  if (cached) return cached

  try {
    const params = new URLSearchParams({
      q: query,
      limit: '7',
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
    const results: LocationSuggestion[] = []
    const seen = new Set<string>()

    for (const f of data.features ?? []) {
      const p = f.properties
      const coords = f.geometry?.coordinates
      const name = p?.name?.trim()
      if (!name || !coords || coords.length < 2) continue
      const [lng, lat] = coords
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

      const subtitleParts = [
        p?.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : undefined,
        p?.locality,
        p?.district,
        p?.city,
        p?.state,
        p?.country,
      ].filter(
        (part): part is string =>
          Boolean(part) && part!.toLowerCase() !== name.toLowerCase(),
      )
      const uniqueSub = Array.from(new Set(subtitleParts)).slice(0, 3).join(', ')
      const dedupeKey = `${name.toLowerCase()}|${uniqueSub.toLowerCase()}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)

      results.push({
        id: `photon-${p?.osm_id ?? results.length}-${lat.toFixed(3)}`,
        name,
        subtitle: uniqueSub,
        fullLabel: uniqueSub ? `${name}, ${uniqueSub}` : name,
        lat: Math.round(lat * 10000) / 10000,
        lng: Math.round(lng * 10000) / 10000,
        category: formatCategory(p?.osm_key, p?.osm_value),
      })
    }

    if (results.length > 0) {
      searchCache.set(cacheKey, results)
      return results
    }
    throw new Error('Empty photon results')
  } catch {
    if (signal.aborted) return []
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(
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
        lat: string
        lon: string
        type?: string
        class?: string
      }[]
      const mapped: LocationSuggestion[] = []
      for (const h of hits) {
        const lat = Number.parseFloat(h.lat)
        const lng = Number.parseFloat(h.lon)
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
        const parts = h.display_name.split(',').map((s) => s.trim())
        const name = parts[0] || h.display_name
        const subtitle = parts.slice(1, 4).join(', ')
        mapped.push({
          id: `nom-${h.place_id}`,
          name,
          subtitle,
          fullLabel: subtitle ? `${name}, ${subtitle}` : name,
          lat: Math.round(lat * 10000) / 10000,
          lng: Math.round(lng * 10000) / 10000,
          category: formatCategory(h.class, h.type),
        })
      }
      searchCache.set(cacheKey, mapped)
      return mapped
    } catch {
      return []
    }
  }
}

export function LocationAutocomplete({
  id,
  value,
  hasCoordinates = false,
  biasCity,
  onChangeText,
  onSelectLocation,
  placeholder = 'Search a place, station, restaurant, or address...',
}: LocationAutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const [remoteState, setRemoteState] = useState<{
    query: string
    items: LocationSuggestion[]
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
    const filtered = q
      ? CURATED_LOCATIONS.filter((loc) =>
          `${loc.name} ${loc.subtitle} ${loc.category}`.toLowerCase().includes(q),
        )
      : CURATED_LOCATIONS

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
      .slice(0, 5)
  }, [trimmed, biasCity])

  const suggestions = useMemo(() => {
    const remoteItems = remoteState.query === trimmed ? remoteState.items : []
    const seen = new Set<string>()
    const merged: LocationSuggestion[] = []
    for (const item of [...remoteItems, ...localMatches]) {
      const k = `${item.name.toLowerCase()}|${item.subtitle.toLowerCase()}`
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
      void searchPlacesWithCoords(trimmed, biasCoords, controller.signal)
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

  const commitPlace = (place: LocationSuggestion) => {
    onSelectLocation(place)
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
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
        <input
          id={id}
          type="text"
          value={value}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className={`${INPUT_CLS} pr-8 pl-8.5`}
        />
        {loading ? (
          <Loader2 className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#64748B]" />
        ) : hasCoordinates ? (
          <CheckCircle2
            className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#1E7A6E]"
            aria-label="Location pinned on map"
          />
        ) : null}
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1 shadow-2xl">
          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#64748B]">
              {loading
                ? 'Searching locations...'
                : 'Type a place name, landmark, or address to see suggestions.'}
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
                          ? 'bg-[#1B365D]/8 text-[#1B365D]'
                          : 'text-[#111827] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1B365D]/8 text-[#1B365D]">
                          <MapPin className="h-3.5 w-3.5" />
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
