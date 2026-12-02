import { CheckCircle2, Loader2, MapPin, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CURATED_CITIES,
  findCuratedCityByName,
} from '../../utils/weatherAndCities'
import { INPUT_CLS } from '../ui'

export interface LocationSuggestion {
  id: string
  name: string
  jpName?: string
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

interface ArcGisCandidate {
  address?: string
  score?: number
  location?: { x: number; y: number }
  attributes?: {
    PlaceName?: string
    Place_addr?: string
    City?: string
    Region?: string
    Country?: string
    Type?: string
  }
}

const HAS_CJK_RE = /[\u3040-\u30ff\u3400-\u9fff]/

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

const CURATED_LOCATIONS: LocationSuggestion[] = [
  // Tokyo
  { id: 'loc-hnd', name: 'Haneda Airport (HND)', jpName: '羽田空港', subtitle: 'Ota City, Tokyo, Japan', fullLabel: 'Haneda Airport (HND), Ota City, Tokyo', lat: 35.5494, lng: 139.7798, category: 'Airport' },
  { id: 'loc-nrt', name: 'Narita International Airport (NRT)', jpName: '成田国際空港', subtitle: 'Narita, Chiba, Japan', fullLabel: 'Narita International Airport (NRT), Chiba', lat: 35.772, lng: 140.3929, category: 'Airport' },
  { id: 'loc-tokyo-stn', name: 'Tokyo Station', jpName: '東京駅', subtitle: 'Marunouchi, Chiyoda City, Tokyo', fullLabel: 'Tokyo Station, Chiyoda City, Tokyo', lat: 35.6812, lng: 139.7671, category: 'Station' },
  { id: 'loc-shibuya', name: 'Shibuya Crossing', jpName: '渋谷スクランブル交差点', subtitle: 'Shibuya City, Tokyo, Japan', fullLabel: 'Shibuya Crossing, Shibuya, Tokyo', lat: 35.6595, lng: 139.7004, category: 'Landmark' },
  { id: 'loc-shibuya-sky', name: 'Shibuya Sky', jpName: '渋谷スカイ', subtitle: 'Shibuya Scramble Square, Tokyo', fullLabel: 'Shibuya Sky, Shibuya, Tokyo', lat: 35.6585, lng: 139.7022, category: 'Viewpoint' },
  { id: 'loc-sensoji', name: 'Senso-ji Temple', jpName: '浅草寺', subtitle: 'Asakusa, Taito City, Tokyo', fullLabel: 'Senso-ji Temple, Asakusa, Tokyo', lat: 35.7148, lng: 139.7967, category: 'Temple' },
  { id: 'loc-shinjuku', name: 'Shinjuku Station', jpName: '新宿駅', subtitle: 'Shinjuku City, Tokyo, Japan', fullLabel: 'Shinjuku Station, Shinjuku, Tokyo', lat: 35.6896, lng: 139.7006, category: 'Station' },
  { id: 'loc-ginza', name: 'Ginza', jpName: '銀座', subtitle: 'Chuo City, Tokyo, Japan', fullLabel: 'Ginza, Chuo City, Tokyo', lat: 35.6721, lng: 139.7654, category: 'District' },
  { id: 'loc-tsukiji', name: 'Tsukiji Outer Market', jpName: '築地場外市場', subtitle: 'Chuo City, Tokyo, Japan', fullLabel: 'Tsukiji Outer Market, Chuo City, Tokyo', lat: 35.6655, lng: 139.7707, category: 'Market' },
  { id: 'loc-skytree', name: 'Tokyo Skytree', jpName: '東京スカイツリー', subtitle: 'Sumida City, Tokyo, Japan', fullLabel: 'Tokyo Skytree, Sumida, Tokyo', lat: 35.7101, lng: 139.8107, category: 'Landmark' },
  { id: 'loc-teamlab', name: 'teamLab Planets TOKYO', jpName: 'チームラボプラネッツ', subtitle: 'Toyosu, Koto City, Tokyo', fullLabel: 'teamLab Planets TOKYO, Toyosu, Tokyo', lat: 35.6491, lng: 139.7898, category: 'Museum' },
  // Hokkaido
  { id: 'loc-cts', name: 'New Chitose Airport (CTS)', jpName: '新千歳空港', subtitle: 'Bibi, Chitose, Hokkaido', fullLabel: 'New Chitose Airport (CTS), Chitose, Hokkaido', lat: 42.7752, lng: 141.6923, category: 'Airport' },
  { id: 'loc-sapporo-stn', name: 'Sapporo Station', jpName: '札幌駅', subtitle: 'Kita-ku, Sapporo, Hokkaido', fullLabel: 'Sapporo Station, Sapporo, Hokkaido', lat: 43.0687, lng: 141.3508, category: 'Station' },
  { id: 'loc-odori', name: 'Odori Park', jpName: '大通公園', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Odori Park, Chuo-ku, Sapporo, Hokkaido', lat: 43.0598, lng: 141.3489, category: 'Park' },
  { id: 'loc-susukino', name: 'Susukino', jpName: 'すすきの', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Susukino, Chuo-ku, Sapporo, Hokkaido', lat: 43.0554, lng: 141.3534, category: 'District' },
  { id: 'loc-nijo', name: 'Nijo Market', jpName: '二条市場', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Nijo Market, Sapporo, Hokkaido', lat: 43.0587, lng: 141.3592, category: 'Market' },
  { id: 'loc-shiroi', name: 'Shiroi Koibito Park', jpName: '白い恋人パーク', subtitle: 'Nishi-ku, Sapporo, Hokkaido', fullLabel: 'Shiroi Koibito Park, Sapporo, Hokkaido', lat: 43.0887, lng: 141.2708, category: 'Attraction' },
  { id: 'loc-moiwa', name: 'Mt. Moiwa Ropeway', jpName: '藻岩山ロープウェイ', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Mt. Moiwa Ropeway, Sapporo, Hokkaido', lat: 43.0355, lng: 141.3315, category: 'Viewpoint' },
  { id: 'loc-otaru-canal', name: 'Otaru Canal', jpName: '小樽運河', subtitle: 'Minatomachi, Otaru, Hokkaido', fullLabel: 'Otaru Canal, Otaru, Hokkaido', lat: 43.1995, lng: 141.0017, category: 'Landmark' },
  { id: 'loc-otaru-stn', name: 'Otaru Station', jpName: '小樽駅', subtitle: 'Inaho, Otaru, Hokkaido', fullLabel: 'Otaru Station, Otaru, Hokkaido', lat: 43.1977, lng: 140.9937, category: 'Station' },
  { id: 'loc-asahiyama', name: 'Asahiyama Zoo', jpName: '旭山動物園', subtitle: 'Kuranuma, Asahikawa, Hokkaido', fullLabel: 'Asahiyama Zoo, Asahikawa, Hokkaido', lat: 43.7685, lng: 142.4796, category: 'Zoo' },
  { id: 'loc-furano-farm', name: 'Farm Tomita', jpName: 'ファーム富田', subtitle: 'Nakafurano, Sorachi, Hokkaido', fullLabel: 'Farm Tomita, Nakafurano, Hokkaido', lat: 43.4188, lng: 142.4272, category: 'Farm' },
  { id: 'loc-blue-pond', name: 'Shirogane Blue Pond', jpName: '白金青い池', subtitle: 'Shirogane, Biei, Hokkaido', fullLabel: 'Shirogane Blue Pond, Biei, Hokkaido', lat: 43.4934, lng: 142.614, category: 'Nature' },
  { id: 'loc-jigokudani', name: 'Noboribetsu Jigokudani (Hell Valley)', jpName: '登別地獄谷', subtitle: 'Noboribetsu Onsen, Hokkaido', fullLabel: 'Noboribetsu Jigokudani, Noboribetsu, Hokkaido', lat: 42.4979, lng: 141.1481, category: 'Nature' },
  { id: 'loc-shin-hakodate', name: 'Shin-Hakodate-Hokuto Station', jpName: '新函館北斗駅', subtitle: 'Ichinowatari, Hokuto, Hokkaido', fullLabel: 'Shin-Hakodate-Hokuto Station, Hokuto, Hokkaido', lat: 41.9046, lng: 140.6484, category: 'Station' },
  { id: 'loc-hakodate-stn', name: 'Hakodate Station', jpName: '函館駅', subtitle: 'Wakamatsucho, Hakodate, Hokkaido', fullLabel: 'Hakodate Station, Hakodate, Hokkaido', lat: 41.7737, lng: 140.7264, category: 'Station' },
  { id: 'loc-shin-aomori', name: 'Shin-Aomori Station', jpName: '新青森駅', subtitle: 'Ishie, Aomori, Japan', fullLabel: 'Shin-Aomori Station, Aomori', lat: 40.8275, lng: 140.6934, category: 'Station' },
  { id: 'loc-sendai-stn', name: 'Sendai Station', jpName: '仙台駅', subtitle: 'Aoba-ku, Sendai, Miyagi', fullLabel: 'Sendai Station, Sendai, Miyagi', lat: 38.2601, lng: 140.8824, category: 'Station' },
  { id: 'loc-morioka-stn', name: 'Morioka Station', jpName: '盛岡駅', subtitle: 'Morioka, Iwate, Japan', fullLabel: 'Morioka Station, Morioka, Iwate', lat: 39.7016, lng: 141.1362, category: 'Station' },
  { id: 'loc-noboribetsu-stn', name: 'Noboribetsu Station', jpName: '登別駅', subtitle: 'Noboribetsuminatocho, Noboribetsu, Hokkaido', fullLabel: 'Noboribetsu Station, Noboribetsu, Hokkaido', lat: 42.4526, lng: 141.1679, category: 'Station' },
  { id: 'loc-toya-stn', name: 'Toya Station', jpName: '洞爺駅', subtitle: 'Asahimachi, Toyako, Hokkaido', fullLabel: 'Toya Station, Toyako, Hokkaido', lat: 42.5488, lng: 140.7644, category: 'Station' },
  { id: 'loc-asahikawa-stn', name: 'Asahikawa Station', jpName: '旭川駅', subtitle: 'Miyashitadori, Asahikawa, Hokkaido', fullLabel: 'Asahikawa Station, Asahikawa, Hokkaido', lat: 43.7627, lng: 142.3587, category: 'Station' },
  { id: 'loc-furano-stn', name: 'Furano Station', jpName: '富良野駅', subtitle: 'Hinodecho, Furano, Hokkaido', fullLabel: 'Furano Station, Furano, Hokkaido', lat: 43.3468, lng: 142.3917, category: 'Station' },
  { id: 'loc-hakodate-mt', name: 'Mt. Hakodate Ropeway', jpName: '函館山ロープウェイ', subtitle: 'Motomachi, Hakodate, Hokkaido', fullLabel: 'Mt. Hakodate Ropeway, Hakodate, Hokkaido', lat: 41.7606, lng: 140.7132, category: 'Viewpoint' },
  { id: 'loc-goryokaku', name: 'Goryokaku Tower & Fort', jpName: '五稜郭タワー', subtitle: 'Goryokakucho, Hakodate, Hokkaido', fullLabel: 'Goryokaku Tower, Hakodate, Hokkaido', lat: 41.7946, lng: 140.7539, category: 'Landmark' },
  { id: 'loc-hakodate-mkt', name: 'Hakodate Morning Market', jpName: '函館朝市', subtitle: 'Wakamatsucho, Hakodate, Hokkaido', fullLabel: 'Hakodate Morning Market, Hakodate, Hokkaido', lat: 41.7717, lng: 140.7254, category: 'Market' },
  { id: 'loc-kanemori', name: 'Kanemori Red Brick Warehouse', jpName: '金森赤レンガ倉庫', subtitle: 'Suehirocho, Hakodate, Hokkaido', fullLabel: 'Kanemori Red Brick Warehouse, Hakodate, Hokkaido', lat: 41.7662, lng: 140.7171, category: 'Landmark' },
  { id: 'loc-lavista-hkd', name: 'La Vista Hakodate Bay', jpName: 'ラビスタ函館ベイ', subtitle: 'Toyokawacho, Hakodate, Hokkaido', fullLabel: 'La Vista Hakodate Bay, Hakodate, Hokkaido', lat: 41.7676, lng: 140.7198, category: 'Hotel' },
  // Include curated cities as selectable locations too
  ...CURATED_CITIES.map((c) => ({
    id: `city-${c.id}`,
    name: c.name,
    jpName: c.jpName,
    subtitle: [c.admin, c.country]
      .filter((part) => part && part.toLowerCase() !== c.name.toLowerCase())
      .join(', '),
    fullLabel: [c.name, c.admin, c.country]
      .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx)
      .join(', '),
    lat: c.lat,
    lng: c.lng,
    category: 'City',
  })),
]

const searchCache = new Map<string, LocationSuggestion[]>()

function formatCategory(key?: string, value?: string): string {
  const k = (key ?? '').toLowerCase()
  const v = (value ?? '').toLowerCase()
  if (v === 'city' || v === 'town' || v === 'village') return 'City'
  if (v === 'aerodrome' || k === 'aeroway' || v === 'airport') return 'Airport'
  if (v === 'station' || k === 'railway' || v.includes('station')) return 'Station'
  if (v === 'hotel' || v === 'motel' || v === 'resort' || v === 'guest_house') return 'Hotel'
  if (v === 'restaurant' || v === 'cafe' || v === 'fast_food' || v.includes('food')) return 'Dining'
  if (v === 'park' || k === 'leisure') return 'Park'
  if (k === 'tourism' || v.includes('museum') || v.includes('landmark')) return 'Attraction'
  if (k === 'shop') return 'Shop'
  if (v === 'suburb' || v === 'neighbourhood' || v === 'quarter') return 'Area'
  return 'Place'
}

async function fetchPhotonPlaces(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  signal: AbortSignal,
): Promise<LocationSuggestion[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      limit: '8',
    })
    if (!HAS_CJK_RE.test(query)) {
      params.set('lang', 'en')
    }
    if (biasCoords) {
      params.set('lat', String(biasCoords.lat))
      params.set('lon', String(biasCoords.lng))
    }

    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
    })
    if (!res.ok) return []

    const data = (await res.json()) as { features?: PhotonFeature[] }
    const results: LocationSuggestion[] = []

    for (const f of data.features ?? []) {
      const p = f.properties
      const coords = f.geometry?.coordinates
      const name = p?.name?.trim()
      if (!name || !coords || coords.length < 2) continue
      // Skip noisy transit platform/bus stop duplicates
      if (p?.osm_value === 'bus_stop' || p?.osm_value === 'stop' || p?.osm_value === 'platform') {
        continue
      }
      const [lng, lat] = coords
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

      const subtitleParts = [
        p?.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : undefined,
        p?.locality,
        p?.district,
        p?.city,
        p?.state?.replace(/\s+Prefecture$/i, ''),
        p?.country,
      ].filter(
        (part): part is string =>
          Boolean(part) && part!.toLowerCase() !== name.toLowerCase(),
      )
      const uniqueSub = Array.from(new Set(subtitleParts)).slice(0, 3).join(', ')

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
    return results
  } catch {
    return []
  }
}

async function fetchArcGisPlaces(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  signal: AbortSignal,
): Promise<LocationSuggestion[]> {
  try {
    const params = new URLSearchParams({
      f: 'json',
      maxLocations: '6',
      outFields: 'PlaceName,Place_addr,City,Region,Country,Type',
      SingleLine: query,
    })
    if (biasCoords) {
      params.set('location', `${biasCoords.lng},${biasCoords.lat}`)
    }

    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
      { signal },
    )
    if (!res.ok) return []

    const data = (await res.json()) as { candidates?: ArcGisCandidate[] }
    const results: LocationSuggestion[] = []

    for (const c of data.candidates ?? []) {
      const loc = c.location
      if (!loc || !Number.isFinite(loc.x) || !Number.isFinite(loc.y)) continue
      if (typeof c.score === 'number' && c.score < 72) continue

      const attr = c.attributes
      const name = (attr?.PlaceName || c.address?.split(',')[0] || '').trim()
      if (!name) continue

      const subParts = [attr?.City, attr?.Region, attr?.Country].filter(
        (part): part is string =>
          Boolean(part) && part!.toLowerCase() !== name.toLowerCase(),
      )
      const subtitle =
        attr?.Place_addr && attr.Place_addr.toLowerCase() !== name.toLowerCase()
          ? attr.Place_addr
          : Array.from(new Set(subParts)).join(', ')

      results.push({
        id: `arcgis-${results.length}-${loc.y.toFixed(4)}-${loc.x.toFixed(4)}`,
        name,
        subtitle,
        fullLabel: subtitle ? `${name}, ${subtitle}` : name,
        lat: Math.round(loc.y * 10000) / 10000,
        lng: Math.round(loc.x * 10000) / 10000,
        category: formatCategory(undefined, attr?.Type),
      })
    }
    return results
  } catch {
    return []
  }
}

async function searchPlacesWithCoords(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  signal: AbortSignal,
): Promise<LocationSuggestion[]> {
  const cacheKey = `${query.toLowerCase()}|${biasCoords ? `${biasCoords.lat.toFixed(1)},${biasCoords.lng.toFixed(1)}` : 'global'}`
  const cached = searchCache.get(cacheKey)
  if (cached) return cached

  const [photonItems, arcgisItems] = await Promise.all([
    fetchPhotonPlaces(query, biasCoords, signal),
    fetchArcGisPlaces(query, biasCoords, signal),
  ])

  const combined = [...photonItems, ...arcgisItems]
  if (combined.length > 0) {
    searchCache.set(cacheKey, combined)
  }
  return combined
}

function scorePlace(
  place: LocationSuggestion,
  query: string,
  biasLower: string,
): number {
  const qNorm = normalizeText(query)
  const nameNorm = normalizeText(place.name)
  const subNorm = normalizeText(place.subtitle)
  let score = 0

  const isCurated = place.id.startsWith('loc-') || place.id.startsWith('city-')
  if (isCurated) score += 35

  if (HAS_CJK_RE.test(query)) {
    const cleanQ = query.trim().replace(/[市区町村都府県]$/u, '')
    if (
      place.jpName &&
      (place.jpName.includes(query.trim()) || place.jpName.includes(cleanQ))
    ) {
      score += 110
    }
    if (place.name.includes(query.trim())) score += 90
  } else if (qNorm) {
    if (nameNorm === qNorm) score += 105
    else if (nameNorm.startsWith(qNorm)) score += 95
    else if (nameNorm.includes(qNorm)) score += 60
    else if (subNorm.includes(qNorm)) score += 20
    else score -= 35
  }

  if (biasLower && subNorm.includes(biasLower)) {
    score += 40
  } else if (biasLower && nameNorm.includes(biasLower)) {
    score += 18
  }
  if (
    subNorm.includes('japan') ||
    subNorm.includes('jpn') ||
    subNorm.includes('hokkaido')
  ) {
    score += 15
  }
  if (place.category === 'City') score += 20
  if (
    place.category === 'Station' ||
    place.category === 'Landmark' ||
    place.category === 'Market' ||
    place.category === 'Viewpoint' ||
    place.category === 'Hotel'
  ) {
    score += 12
  }
  return score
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
  const shouldFetchRemote =
    trimmed.length >= 2 || (trimmed.length >= 1 && HAS_CJK_RE.test(trimmed))

  const biasCoords = useMemo(() => {
    if (!biasCity) return null
    const city = findCuratedCityByName(biasCity)
    return city ? { lat: city.lat, lng: city.lng } : null
  }, [biasCity])

  const biasLower = (biasCity ?? '').trim().toLowerCase()

  const localMatches = useMemo(() => {
    const qNorm = normalizeText(trimmed)
    const isCjk = HAS_CJK_RE.test(trimmed)
    const strippedJp = trimmed.replace(/[市区町村都府県]$/u, '')

    const filtered = trimmed
      ? CURATED_LOCATIONS.filter((loc) => {
          if (isCjk) {
            return (
              (loc.jpName
                ? loc.jpName.includes(trimmed) || loc.jpName.includes(strippedJp)
                : false) ||
              loc.name.includes(trimmed) ||
              loc.subtitle.includes(trimmed)
            )
          }
          return normalizeText(`${loc.name} ${loc.subtitle} ${loc.category}`).includes(
            qNorm,
          )
        })
      : CURATED_LOCATIONS

    return filtered
      .sort((a, b) => scorePlace(b, trimmed, biasLower) - scorePlace(a, trimmed, biasLower))
      .slice(0, 6)
  }, [trimmed, biasLower])

  const suggestions = useMemo(() => {
    const remoteItems = remoteState.query === trimmed ? remoteState.items : []
    const seen = new Set<string>()
    const merged: LocationSuggestion[] = []
    for (const item of [...localMatches, ...remoteItems]) {
      const k = `${normalizeText(item.name)}|${item.lat.toFixed(2)},${item.lng.toFixed(2)}`
      if (seen.has(k)) continue
      seen.add(k)
      merged.push(item)
    }

    return merged
      .sort((a, b) => scorePlace(b, trimmed, biasLower) - scorePlace(a, trimmed, biasLower))
      .slice(0, 8)
  }, [localMatches, remoteState, trimmed, biasLower])

  const loading = open && shouldFetchRemote && remoteState.loading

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
    if (!open || !shouldFetchRemote) return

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
    }, 220)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, trimmed, biasCoords, shouldFetchRemote])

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
          className={`${INPUT_CLS} pr-12 pl-8.5`}
        />
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#64748B]" />
          ) : hasCoordinates ? (
            <CheckCircle2
              className="h-3.5 w-3.5 text-[#1E7A6E]"
              aria-label="Location pinned on map"
            />
          ) : null}
          {value && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChangeText('')
                setOpen(true)
              }}
              className="rounded-md p-0.5 text-[#94A3B8] hover:bg-slate-100 hover:text-[#334155]"
              aria-label="Clear location"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1 shadow-2xl">
          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#64748B]">
              {loading
                ? 'Searching locations...'
                : 'Type a place name, city, landmark, or Japanese name.'}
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
                          <div className="flex items-baseline gap-1.5">
                            <span className="truncate text-xs font-bold text-[#111827]">
                              {place.name}
                            </span>
                            {place.jpName && (
                              <span className="font-jp shrink-0 text-[10.5px] text-[#64748B]">
                                {place.jpName}
                              </span>
                            )}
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
