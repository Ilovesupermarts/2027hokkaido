import { CheckCircle2, Link2, Loader2, MapPin, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  googlePlaceDetails,
  googlePlacesAutocomplete,
  hasGoogleMapsApiKey,
  parseGoogleMapsUrlOrCoords,
  subscribeGoogleMapsKeyChange,
} from '../../utils/googleMaps'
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
  /** Optional Google Maps placeId for Place Details coordinate resolution on click */
  googlePlaceId?: string
  /** Optional ArcGIS magicKey for deferred coordinate resolution on click */
  magicKey?: string
  rawArcGisText?: string
  source?: 'curated' | 'google' | 'arcgis' | 'photon' | 'pasted'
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

interface ArcGisSuggestItem {
  text?: string
  magicKey?: string
  isCollection?: boolean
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

const GENERIC_STOPWORDS = new Set([
  'road',
  'roadside',
  'station',
  'sta',
  'airport',
  'michi',
  'no',
  'eki',
  'street',
  'st',
  'ave',
  'avenue',
  'park',
  'hotel',
  'inn',
  'resort',
  'temple',
  'shrine',
  'museum',
  'market',
  'store',
  'shop',
  'cafe',
  'restaurant',
  'jr',
  'mt',
  'mount',
  'lake',
  'cape',
  'bay',
  'the',
  'of',
  'in',
  'at',
  'to',
  'and',
])

const PLACE_PREFIX_PATTERNS = [
  /^(?:roadside|road)\s+station\s+/i,
  /^michi[- ]?no[- ]?eki\s+/i,
  /^道の駅[\s　]*/u,
  /^jr\s+/i,
  /^(?:mount|mt\.?)\s+/i,
]

const COUNTRY_TO_ISO3: Record<string, string> = {
  japan: 'JPN',
  singapore: 'SGP',
  taiwan: 'TWN',
  'south korea': 'KOR',
  thailand: 'THA',
  malaysia: 'MYS',
  china: 'CHN',
  australia: 'AUS',
  'united kingdom': 'GBR',
  'united states': 'USA',
  canada: 'CAN',
}

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function extractDistinctiveTokens(query: string): string[] {
  return normalizeText(query)
    .split(/[\s\-・,/()]+/)
    .filter((t) => t.length >= 2 && !GENERIC_STOPWORDS.has(t))
}

function stripPlacePrefix(query: string): string | null {
  const trimmed = query.trim()
  for (const re of PLACE_PREFIX_PATTERNS) {
    if (re.test(trimmed)) {
      const rest = trimmed.replace(re, '').trim()
      if (rest.length >= 2 || (rest.length >= 1 && HAS_CJK_RE.test(rest))) {
        return rest
      }
    }
  }
  return null
}

const CURATED_LOCATIONS: LocationSuggestion[] = [
  // Tokyo
  { id: 'loc-hnd', name: 'Haneda Airport (HND)', jpName: '羽田空港', subtitle: 'Ota City, Tokyo, Japan', fullLabel: 'Haneda Airport (HND), Ota City, Tokyo', lat: 35.5494, lng: 139.7798, category: 'Airport', source: 'curated' },
  { id: 'loc-nrt', name: 'Narita International Airport (NRT)', jpName: '成田国際空港', subtitle: 'Narita, Chiba, Japan', fullLabel: 'Narita International Airport (NRT), Chiba', lat: 35.772, lng: 140.3929, category: 'Airport', source: 'curated' },
  { id: 'loc-tokyo-stn', name: 'Tokyo Station', jpName: '東京駅', subtitle: 'Marunouchi, Chiyoda City, Tokyo', fullLabel: 'Tokyo Station, Chiyoda City, Tokyo', lat: 35.6812, lng: 139.7671, category: 'Station', source: 'curated' },
  { id: 'loc-shibuya', name: 'Shibuya Crossing', jpName: '渋谷スクランブル交差点', subtitle: 'Shibuya City, Tokyo, Japan', fullLabel: 'Shibuya Crossing, Shibuya, Tokyo', lat: 35.6595, lng: 139.7004, category: 'Landmark', source: 'curated' },
  { id: 'loc-shibuya-sky', name: 'Shibuya Sky', jpName: '渋谷スカイ', subtitle: 'Shibuya Scramble Square, Tokyo', fullLabel: 'Shibuya Sky, Shibuya, Tokyo', lat: 35.6585, lng: 139.7022, category: 'Viewpoint', source: 'curated' },
  { id: 'loc-sensoji', name: 'Senso-ji Temple', jpName: '浅草寺', subtitle: 'Asakusa, Taito City, Tokyo', fullLabel: 'Senso-ji Temple, Asakusa, Tokyo', lat: 35.7148, lng: 139.7967, category: 'Temple', source: 'curated' },
  { id: 'loc-shinjuku', name: 'Shinjuku Station', jpName: '新宿駅', subtitle: 'Shinjuku City, Tokyo, Japan', fullLabel: 'Shinjuku Station, Shinjuku, Tokyo', lat: 35.6896, lng: 139.7006, category: 'Station', source: 'curated' },
  { id: 'loc-ginza', name: 'Ginza', jpName: '銀座', subtitle: 'Chuo City, Tokyo, Japan', fullLabel: 'Ginza, Chuo City, Tokyo', lat: 35.6721, lng: 139.7654, category: 'District', source: 'curated' },
  { id: 'loc-tsukiji', name: 'Tsukiji Outer Market', jpName: '築地場外市場', subtitle: 'Chuo City, Tokyo, Japan', fullLabel: 'Tsukiji Outer Market, Chuo City, Tokyo', lat: 35.6655, lng: 139.7707, category: 'Market', source: 'curated' },
  { id: 'loc-skytree', name: 'Tokyo Skytree', jpName: '東京スカイツリー', subtitle: 'Sumida City, Tokyo, Japan', fullLabel: 'Tokyo Skytree, Sumida, Tokyo', lat: 35.7101, lng: 139.8107, category: 'Landmark', source: 'curated' },
  { id: 'loc-teamlab', name: 'teamLab Planets TOKYO', jpName: 'チームラボプラネッツ', subtitle: 'Toyosu, Koto City, Tokyo', fullLabel: 'teamLab Planets TOKYO, Toyosu, Tokyo', lat: 35.6491, lng: 139.7898, category: 'Museum', source: 'curated' },

  // Hokkaido — Sapporo, Otaru, Central
  { id: 'loc-cts', name: 'New Chitose Airport (CTS)', jpName: '新千歳空港', subtitle: 'Bibi, Chitose, Hokkaido', fullLabel: 'New Chitose Airport (CTS), Chitose, Hokkaido', lat: 42.7752, lng: 141.6923, category: 'Airport', source: 'curated' },
  { id: 'loc-sapporo-stn', name: 'Sapporo Station', jpName: '札幌駅', subtitle: 'Kita-ku, Sapporo, Hokkaido', fullLabel: 'Sapporo Station, Sapporo, Hokkaido', lat: 43.0687, lng: 141.3508, category: 'Station', source: 'curated' },
  { id: 'loc-odori', name: 'Odori Park', jpName: '大通公園', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Odori Park, Chuo-ku, Sapporo, Hokkaido', lat: 43.0598, lng: 141.3489, category: 'Park', source: 'curated' },
  { id: 'loc-susukino', name: 'Susukino', jpName: 'すすきの', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Susukino, Chuo-ku, Sapporo, Hokkaido', lat: 43.0554, lng: 141.3534, category: 'District', source: 'curated' },
  { id: 'loc-nijo', name: 'Nijo Market', jpName: '二条市場', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Nijo Market, Sapporo, Hokkaido', lat: 43.0587, lng: 141.3592, category: 'Market', source: 'curated' },
  { id: 'loc-shiroi', name: 'Shiroi Koibito Park', jpName: '白い恋人パーク', subtitle: 'Nishi-ku, Sapporo, Hokkaido', fullLabel: 'Shiroi Koibito Park, Sapporo, Hokkaido', lat: 43.0887, lng: 141.2708, category: 'Attraction', source: 'curated' },
  { id: 'loc-moiwa', name: 'Mt. Moiwa Ropeway', jpName: '藻岩山ロープウェイ', subtitle: 'Chuo-ku, Sapporo, Hokkaido', fullLabel: 'Mt. Moiwa Ropeway, Sapporo, Hokkaido', lat: 43.0355, lng: 141.3315, category: 'Viewpoint', source: 'curated' },
  { id: 'loc-otaru-canal', name: 'Otaru Canal', jpName: '小樽運河', subtitle: 'Minatomachi, Otaru, Hokkaido', fullLabel: 'Otaru Canal, Otaru, Hokkaido', lat: 43.1995, lng: 141.0017, category: 'Landmark', source: 'curated' },
  { id: 'loc-otaru-stn', name: 'Otaru Station', jpName: '小樽駅', subtitle: 'Inaho, Otaru, Hokkaido', fullLabel: 'Otaru Station, Otaru, Hokkaido', lat: 43.1977, lng: 140.9937, category: 'Station', source: 'curated' },
  { id: 'loc-asahiyama', name: 'Asahiyama Zoo', jpName: '旭山動物園', subtitle: 'Kuranuma, Asahikawa, Hokkaido', fullLabel: 'Asahiyama Zoo, Asahikawa, Hokkaido', lat: 43.7685, lng: 142.4796, category: 'Zoo', source: 'curated' },
  { id: 'loc-asahikawa-stn', name: 'Asahikawa Station', jpName: '旭川駅', subtitle: 'Miyashitadori, Asahikawa, Hokkaido', fullLabel: 'Asahikawa Station, Asahikawa, Hokkaido', lat: 43.7627, lng: 142.3587, category: 'Station', source: 'curated' },
  { id: 'loc-furano-stn', name: 'Furano Station', jpName: '富良野駅', subtitle: 'Hinodecho, Furano, Hokkaido', fullLabel: 'Furano Station, Furano, Hokkaido', lat: 43.3468, lng: 142.3917, category: 'Station', source: 'curated' },
  { id: 'loc-furano-farm', name: 'Farm Tomita', jpName: 'ファーム富田', subtitle: 'Nakafurano, Sorachi, Hokkaido', fullLabel: 'Farm Tomita, Nakafurano, Hokkaido', lat: 43.4188, lng: 142.4272, category: 'Farm', source: 'curated' },
  { id: 'loc-blue-pond', name: 'Shirogane Blue Pond', jpName: '白金青い池', subtitle: 'Shirogane, Biei, Hokkaido', fullLabel: 'Shirogane Blue Pond, Biei, Hokkaido', lat: 43.4934, lng: 142.614, category: 'Nature', source: 'curated' },
  { id: 'loc-jigokudani', name: 'Noboribetsu Jigokudani (Hell Valley)', jpName: '登別地獄谷', subtitle: 'Noboribetsu Onsen, Hokkaido', fullLabel: 'Noboribetsu Jigokudani, Noboribetsu, Hokkaido', lat: 42.4979, lng: 141.1481, category: 'Nature', source: 'curated' },
  { id: 'loc-noboribetsu-stn', name: 'Noboribetsu Station', jpName: '登別駅', subtitle: 'Noboribetsuminatocho, Noboribetsu, Hokkaido', fullLabel: 'Noboribetsu Station, Noboribetsu, Hokkaido', lat: 42.4526, lng: 141.1679, category: 'Station', source: 'curated' },
  { id: 'loc-toya-stn', name: 'Toya Station', jpName: '洞爺駅', subtitle: 'Asahimachi, Toyako, Hokkaido', fullLabel: 'Toya Station, Toyako, Hokkaido', lat: 42.5488, lng: 140.7644, category: 'Station', source: 'curated' },

  // Southern Hokkaido / Hakodate / Nanae / Shinkansen
  { id: 'loc-shin-hakodate', name: 'Shin-Hakodate-Hokuto Station', jpName: '新函館北斗駅', subtitle: 'Ichinowatari, Hokuto, Hokkaido', fullLabel: 'Shin-Hakodate-Hokuto Station, Hokuto, Hokkaido', lat: 41.9046, lng: 140.6484, category: 'Station', source: 'curated' },
  { id: 'loc-nanairo-nanae', name: 'Road Station Nanairo-Nanae', jpName: '道の駅 なないろ・ななえ', subtitle: 'Togeshita, Nanae, Hokkaido, Japan', fullLabel: 'Road Station Nanairo-Nanae, Togeshita, Nanae, Hokkaido', lat: 41.9258, lng: 140.6572, category: 'Road Station', source: 'curated' },
  { id: 'loc-onuma-park', name: 'Onuma Quasi-National Park', jpName: '大沼国定公園', subtitle: 'Onumacho, Nanae, Hokkaido, Japan', fullLabel: 'Onuma Quasi-National Park, Nanae, Hokkaido', lat: 41.9853, lng: 140.6705, category: 'Park', source: 'curated' },
  { id: 'loc-shikabe-geyser', name: 'Michi-no-Eki Shikabe Geyser Park', jpName: '道の駅 しかべ間歇泉公園', subtitle: 'Shikabe, Kayabe, Hokkaido, Japan', fullLabel: 'Shikabe Geyser Park, Shikabe, Hokkaido', lat: 42.0284, lng: 140.8307, category: 'Road Station', source: 'curated' },
  { id: 'loc-hakodate-stn', name: 'Hakodate Station', jpName: '函館駅', subtitle: 'Wakamatsucho, Hakodate, Hokkaido', fullLabel: 'Hakodate Station, Hakodate, Hokkaido', lat: 41.7737, lng: 140.7264, category: 'Station', source: 'curated' },
  { id: 'loc-hakodate-mt', name: 'Mt. Hakodate Ropeway', jpName: '函館山ロープウェイ', subtitle: 'Motomachi, Hakodate, Hokkaido', fullLabel: 'Mt. Hakodate Ropeway, Hakodate, Hokkaido', lat: 41.7606, lng: 140.7132, category: 'Viewpoint', source: 'curated' },
  { id: 'loc-goryokaku', name: 'Goryokaku Tower & Fort', jpName: '五稜郭タワー', subtitle: 'Goryokakucho, Hakodate, Hokkaido', fullLabel: 'Goryokaku Tower, Hakodate, Hokkaido', lat: 41.7946, lng: 140.7539, category: 'Landmark', source: 'curated' },
  { id: 'loc-hakodate-mkt', name: 'Hakodate Morning Market', jpName: '函館朝市', subtitle: 'Wakamatsucho, Hakodate, Hokkaido', fullLabel: 'Hakodate Morning Market, Hakodate, Hokkaido', lat: 41.7717, lng: 140.7254, category: 'Market', source: 'curated' },
  { id: 'loc-kanemori', name: 'Kanemori Red Brick Warehouse', jpName: '金森赤レンガ倉庫', subtitle: 'Suehirocho, Hakodate, Hokkaido', fullLabel: 'Kanemori Red Brick Warehouse, Hakodate, Hokkaido', lat: 41.7662, lng: 140.7171, category: 'Landmark', source: 'curated' },
  { id: 'loc-lavista-hkd', name: 'La Vista Hakodate Bay', jpName: 'ラビスタ函館ベイ', subtitle: 'Toyokawacho, Hakodate, Hokkaido', fullLabel: 'La Vista Hakodate Bay, Hakodate, Hokkaido', lat: 41.7676, lng: 140.7198, category: 'Hotel', source: 'curated' },
  { id: 'loc-lucky-pierrot-nanae', name: 'Lucky Pierrot Nanae Tōgeshita General Head Shop', jpName: 'ラッキーピエロ 峠下総本店', subtitle: 'Togeshita, Nanae, Hokkaido, Japan', fullLabel: 'Lucky Pierrot Nanae Tōgeshita General Head Shop, Nanae, Hokkaido', lat: 41.9244, lng: 140.6621, category: 'Dining', source: 'curated' },
  { id: 'loc-lucky-pierrot', name: 'Lucky Pierrot Marina Suehiro', jpName: 'ラッキーピエロ マリーナ末広店', subtitle: 'Suehirocho, Hakodate, Hokkaido', fullLabel: 'Lucky Pierrot Marina Suehiro, Hakodate, Hokkaido', lat: 41.7668, lng: 140.7159, category: 'Dining', source: 'curated' },
  { id: 'loc-hasegawa', name: 'Hasegawa Store Bay Area', jpName: 'ハセガワストア ベイエリア店', subtitle: 'Suehirocho, Hakodate, Hokkaido', fullLabel: 'Hasegawa Store Bay Area, Hakodate, Hokkaido', lat: 41.7656, lng: 140.7149, category: 'Dining', source: 'curated' },
  { id: 'loc-shin-aomori', name: 'Shin-Aomori Station', jpName: '新青森駅', subtitle: 'Ishie, Aomori, Japan', fullLabel: 'Shin-Aomori Station, Aomori', lat: 40.8275, lng: 140.6934, category: 'Station', source: 'curated' },
  { id: 'loc-sendai-stn', name: 'Sendai Station', jpName: '仙台駅', subtitle: 'Aoba-ku, Sendai, Miyagi', fullLabel: 'Sendai Station, Sendai, Miyagi', lat: 38.2601, lng: 140.8824, category: 'Station', source: 'curated' },
  { id: 'loc-morioka-stn', name: 'Morioka Station', jpName: '盛岡駅', subtitle: 'Morioka, Iwate, Japan', fullLabel: 'Morioka Station, Morioka, Iwate', lat: 39.7016, lng: 141.1362, category: 'Station', source: 'curated' },

  // Curated cities as selectable locations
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
    source: 'curated' as const,
  })),
]

const searchCache = new Map<string, LocationSuggestion[]>()
const magicKeyCache = new Map<string, LocationSuggestion>()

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
  if (k === 'shop' || v.includes('market') || v.includes('shopping')) return 'Shop'
  if (v === 'suburb' || v === 'neighbourhood' || v === 'quarter') return 'Area'
  return 'Place'
}

function parseArcGisSuggestion(item: ArcGisSuggestItem, idx: number): LocationSuggestion | null {
  const text = item.text?.trim()
  if (!text || !item.magicKey) return null

  const parts = text.split(',').map((s) => s.trim()).filter(Boolean)
  const name = parts[0] || text
  const subtitle = parts
    .slice(1)
    .map((p) => (p === 'JPN' ? 'Japan' : p))
    .join(', ')

  return {
    id: `ags-${idx}-${text}-${item.magicKey.slice(-24)}`,
    name,
    subtitle,
    fullLabel: subtitle ? `${name}, ${subtitle}` : name,
    lat: 0,
    lng: 0,
    category: 'Place',
    magicKey: item.magicKey,
    rawArcGisText: text,
    source: 'arcgis',
  }
}

async function fetchArcGisSuggest(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  countryCode: string | null,
  signal: AbortSignal,
): Promise<LocationSuggestion[]> {
  try {
    const params = new URLSearchParams({
      f: 'json',
      maxSuggestions: '6',
      text: query,
    })
    if (countryCode) {
      params.set('countryCode', countryCode)
    }
    if (biasCoords) {
      params.set('location', `${biasCoords.lng},${biasCoords.lat}`)
    }

    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?${params.toString()}`,
      { signal },
    )
    if (!res.ok) return []
    const data = (await res.json()) as { suggestions?: ArcGisSuggestItem[] }
    return (data.suggestions ?? [])
      .filter((s) => !s.isCollection)
      .map((s, idx) => parseArcGisSuggestion(s, idx))
      .filter((x): x is LocationSuggestion => x !== null)
  } catch {
    return []
  }
}

async function resolveArcGisMagicKey(
  place: LocationSuggestion,
): Promise<LocationSuggestion> {
  if (!place.magicKey) return place
  const cached = magicKeyCache.get(place.magicKey)
  if (cached) return cached

  try {
    const params = new URLSearchParams({
      f: 'json',
      maxLocations: '1',
      outFields: 'PlaceName,Place_addr,City,Region,Country,Type',
      SingleLine: place.rawArcGisText || place.fullLabel,
      magicKey: place.magicKey,
    })
    const res = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
    )
    if (!res.ok) return place
    const data = (await res.json()) as { candidates?: ArcGisCandidate[] }
    const c = data.candidates?.[0]
    if (!c?.location) return place

    const attr = c.attributes
    const resolvedName = (attr?.PlaceName || place.name).trim()
    const resolvedSubtitle =
      attr?.Place_addr && attr.Place_addr.toLowerCase() !== resolvedName.toLowerCase()
        ? attr.Place_addr
        : place.subtitle

    const resolved: LocationSuggestion = {
      ...place,
      name: resolvedName,
      subtitle: resolvedSubtitle,
      fullLabel: resolvedSubtitle
        ? `${resolvedName}, ${resolvedSubtitle}`
        : resolvedName,
      lat: Math.round(c.location.y * 10000) / 10000,
      lng: Math.round(c.location.x * 10000) / 10000,
      category: formatCategory(undefined, attr?.Type),
      magicKey: undefined,
    }
    magicKeyCache.set(place.magicKey, resolved)
    return resolved
  } catch {
    return place
  }
}

async function fetchPhotonPlaces(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  countryCode: string | null,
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
    // Scope Photon to Japan bounding box when editing a Japan day to avoid global noise
    if (countryCode === 'JPN') {
      params.set('bbox', '122.9,24.0,153.9,45.6')
    }

    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
    })
    if (!res.ok) return []

    const data = (await res.json()) as { features?: PhotonFeature[] }
    const distinctiveTokens = extractDistinctiveTokens(query)
    const results: LocationSuggestion[] = []

    for (const f of data.features ?? []) {
      const p = f.properties
      const coords = f.geometry?.coordinates
      const name = p?.name?.trim()
      if (!name || !coords || coords.length < 2) continue
      if (
        p?.osm_value === 'bus_stop' ||
        p?.osm_value === 'stop' ||
        p?.osm_value === 'platform'
      ) {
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

      // Reject Photon noise that only matches generic words ("Road", "Station") and misses distinctive tokens
      if (!HAS_CJK_RE.test(query) && distinctiveTokens.length > 0) {
        const hay = normalizeText(`${name} ${uniqueSub}`)
        const matchesDistinctive = distinctiveTokens.some((tok) =>
          hay.includes(tok),
        )
        if (!matchesDistinctive) continue
      }

      results.push({
        id: `photon-${p?.osm_id ?? results.length}-${lat.toFixed(3)}`,
        name,
        subtitle: uniqueSub,
        fullLabel: uniqueSub ? `${name}, ${uniqueSub}` : name,
        lat: Math.round(lat * 10000) / 10000,
        lng: Math.round(lng * 10000) / 10000,
        category: formatCategory(p?.osm_key, p?.osm_value),
        source: 'photon',
      })
    }
    return results
  } catch {
    return []
  }
}

async function searchPlacesLive(
  query: string,
  biasCoords: { lat: number; lng: number } | null,
  countryCode: string | null,
  useGoogle: boolean,
  signal: AbortSignal,
): Promise<LocationSuggestion[]> {
  const cacheKey = `${useGoogle ? 'g|' : ''}${query.toLowerCase()}|${countryCode ?? 'any'}|${biasCoords ? `${biasCoords.lat.toFixed(1)},${biasCoords.lng.toFixed(1)}` : 'global'}`
  const cached = searchCache.get(cacheKey)
  if (cached) return cached

  if (useGoogle) {
    const preds = await googlePlacesAutocomplete(query, {
      biasCoords,
      signal,
    })
    if (preds && preds.length > 0) {
      const mapped: LocationSuggestion[] = preds.map((p) => ({
        id: `gplace-${p.placeId}`,
        name: p.mainText,
        subtitle: p.secondaryText,
        fullLabel: p.fullText,
        lat: 0,
        lng: 0,
        category: 'Google Maps',
        googlePlaceId: p.placeId,
        source: 'google',
      }))
      searchCache.set(cacheKey, mapped)
      return mapped
    }
    if (signal.aborted) return []
  }

  const stripped = stripPlacePrefix(query)

  const tasks: Promise<LocationSuggestion[]>[] = [
    fetchArcGisSuggest(query, biasCoords, countryCode, signal),
    fetchPhotonPlaces(query, biasCoords, countryCode, signal),
  ]

  // Always run global ArcGIS suggest in parallel when country-scoped so overseas places (e.g. Changi Airport) work seamlessly
  if (countryCode) {
    tasks.push(fetchArcGisSuggest(query, biasCoords, null, signal))
  }

  // If user typed a place-type prefix ("Road Station ...", "Michi-no-Eki ...", "道の駅 ..."),
  // also query the core place name in parallel so roadside stations & POIs always match!
  if (stripped) {
    tasks.push(fetchArcGisSuggest(stripped, biasCoords, countryCode, signal))
    tasks.push(fetchPhotonPlaces(stripped, biasCoords, countryCode, signal))
  }

  const batches = await Promise.all(tasks)
  const combined = batches.flat()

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
  const stripped = stripPlacePrefix(query)
  const coreNorm = stripped ? normalizeText(stripped) : qNorm
  const distinctive = extractDistinctiveTokens(query)
  const nameNorm = normalizeText(place.name)
  const subNorm = normalizeText(place.subtitle)
  let score = 0

  if (place.source === 'curated') score += 35
  if (place.source === 'arcgis') score += 18

  if (HAS_CJK_RE.test(query)) {
    const cleanQ = query.trim().replace(/[市区町村都府県]$/u, '')
    const coreJp = stripped ?? cleanQ
    if (
      place.jpName &&
      (place.jpName.includes(query.trim()) ||
        place.jpName.includes(cleanQ) ||
        place.jpName.includes(coreJp))
    ) {
      score += 115
    }
    if (place.name.includes(query.trim()) || place.name.includes(coreJp)) {
      score += 95
    }
  } else if (qNorm) {
    if (nameNorm === qNorm || nameNorm === coreNorm) score += 115
    else if (nameNorm.startsWith(qNorm) || nameNorm.startsWith(coreNorm)) {
      score += 100
    } else if (nameNorm.includes(qNorm) || nameNorm.includes(coreNorm)) {
      score += 75
    } else if (distinctive.length > 0) {
      const hitCount = distinctive.filter((t) =>
        `${nameNorm} ${subNorm}`.includes(t),
      ).length
      score += hitCount > 0 ? hitCount * 42 : -40
    }
  }

  if (biasLower && subNorm.includes(biasLower)) {
    score += 36
  } else if (biasLower && nameNorm.includes(biasLower)) {
    score += 18
  }
  if (
    subNorm.includes('japan') ||
    subNorm.includes('jpn') ||
    subNorm.includes('hokkaido')
  ) {
    score += 16
  }
  if (place.category === 'City') score += 16
  if (
    place.category === 'Road Station' ||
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
  placeholder = 'Search place, paste Google Maps link, or lat, lng...',
}: LocationAutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const [googleActive, setGoogleActive] = useState(() => hasGoogleMapsApiKey())
  const [remoteState, setRemoteState] = useState<{
    query: string
    items: LocationSuggestion[]
    loading: boolean
  }>({ query: '', items: [], loading: false })
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return subscribeGoogleMapsKeyChange(() => {
      setGoogleActive(hasGoogleMapsApiKey())
    })
  }, [])

  const trimmed = value.trim()
  const parsedPaste = useMemo(
    () => parseGoogleMapsUrlOrCoords(trimmed),
    [trimmed],
  )
  const isPastedInput = parsedPaste !== null
  const shouldFetchRemote =
    !isPastedInput &&
    (trimmed.length >= 2 || (trimmed.length >= 1 && HAS_CJK_RE.test(trimmed)))

  const biasCityObj = useMemo(
    () => (biasCity ? findCuratedCityByName(biasCity) : null),
    [biasCity],
  )
  const biasCoords = useMemo(
    () => (biasCityObj ? { lat: biasCityObj.lat, lng: biasCityObj.lng } : null),
    [biasCityObj],
  )
  const countryCode = useMemo(() => {
    if (biasCityObj?.country) {
      return COUNTRY_TO_ISO3[biasCityObj.country.toLowerCase()] ?? null
    }
    return 'JPN'
  }, [biasCityObj])

  const biasLower = (biasCity ?? '').trim().toLowerCase()

  const localMatches = useMemo(() => {
    if (isPastedInput) return []
    const qNorm = normalizeText(trimmed)
    const stripped = stripPlacePrefix(trimmed)
    const coreNorm = stripped ? normalizeText(stripped) : qNorm
    const distinctive = extractDistinctiveTokens(trimmed)
    const isCjk = HAS_CJK_RE.test(trimmed)
    const strippedJp = (stripped ?? trimmed).replace(/[市区町村都府県]$/u, '')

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
          const hay = normalizeText(
            `${loc.name} ${loc.subtitle} ${loc.category}`,
          )
          if (hay.includes(qNorm) || (coreNorm && hay.includes(coreNorm))) {
            return true
          }
          if (distinctive.length > 0) {
            return distinctive.every((tok) => hay.includes(tok))
          }
          return false
        })
      : CURATED_LOCATIONS

    return filtered
      .sort(
        (a, b) =>
          scorePlace(b, trimmed, biasLower) - scorePlace(a, trimmed, biasLower),
      )
      .slice(0, 6)
  }, [trimmed, biasLower, isPastedInput])

  const suggestions = useMemo(() => {
    if (
      parsedPaste?.kind === 'resolved' &&
      parsedPaste.lat !== undefined &&
      parsedPaste.lng !== undefined
    ) {
      const label =
        parsedPaste.name ||
        `${parsedPaste.lat.toFixed(4)}, ${parsedPaste.lng.toFixed(4)}`
      return [
        {
          id: `pasted-${parsedPaste.lat}-${parsedPaste.lng}`,
          name: label,
          subtitle: `Pinned from Google Maps (${parsedPaste.lat.toFixed(4)}, ${parsedPaste.lng.toFixed(4)})`,
          fullLabel: label,
          lat: parsedPaste.lat,
          lng: parsedPaste.lng,
          category: 'Map Pin',
          source: 'pasted' as const,
        },
      ]
    }
    if (parsedPaste?.kind === 'short-link') return []

    const remoteItems = remoteState.query === trimmed ? remoteState.items : []

    // When Google Maps API returned live suggestions, preserve Google's native relevance order directly!
    if (
      googleActive &&
      remoteItems.length > 0 &&
      remoteItems[0]?.source === 'google'
    ) {
      return remoteItems.slice(0, 8)
    }

    const distinctive = extractDistinctiveTokens(trimmed)
    const isCjk = HAS_CJK_RE.test(trimmed)
    const seen = new Set<string>()
    const merged: LocationSuggestion[] = []
    for (const item of [...localMatches, ...remoteItems]) {
      if (!isCjk && distinctive.length > 0 && item.source !== 'curated') {
        const hay = normalizeText(`${item.name} ${item.subtitle}`)
        if (!distinctive.some((tok) => hay.includes(tok))) continue
      }
      const cleanName = normalizeText(item.name)
        .replace(/^(?:roadside|road)\s+station\s+/i, '')
        .replace(/[-・_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const k = `${cleanName}|${normalizeText(item.subtitle).slice(0, 10)}`
      if (seen.has(k)) continue
      seen.add(k)
      merged.push(item)
    }

    return merged
      .sort(
        (a, b) =>
          scorePlace(b, trimmed, biasLower) - scorePlace(a, trimmed, biasLower),
      )
      .slice(0, 8)
  }, [localMatches, remoteState, trimmed, biasLower, googleActive, parsedPaste])

  const loading =
    resolving ||
    (open &&
      shouldFetchRemote &&
      (remoteState.loading || remoteState.query !== trimmed))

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
      setRemoteState((prev) => ({
        query: trimmed,
        items: prev.query === trimmed ? prev.items : [],
        loading: true,
      }))
      void searchPlacesLive(
        trimmed,
        biasCoords,
        countryCode,
        googleActive,
        controller.signal,
      )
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
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, trimmed, biasCoords, countryCode, googleActive, shouldFetchRemote])

  const commitPlace = (place: LocationSuggestion) => {
    setOpen(false)
    if (place.googlePlaceId) {
      onChangeText(place.fullLabel)
      setResolving(true)
      void googlePlaceDetails(place.googlePlaceId)
        .then((details) => {
          if (details) {
            onSelectLocation({
              ...place,
              name: details.name,
              subtitle: details.formattedAddress || place.subtitle,
              fullLabel: details.formattedAddress
                ? `${details.name}, ${details.formattedAddress}`
                : place.fullLabel,
              lat: details.lat,
              lng: details.lng,
              category: details.category,
              googlePlaceId: details.placeId,
            })
          }
        })
        .finally(() => {
          setResolving(false)
        })
      return
    }
    if (place.magicKey) {
      onChangeText(place.fullLabel)
      setResolving(true)
      void resolveArcGisMagicKey(place)
        .then((resolved) => {
          onSelectLocation(resolved)
        })
        .finally(() => {
          setResolving(false)
        })
      return
    }
    onSelectLocation(place)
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
        <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1 shadow-2xl">
          {parsedPaste?.kind === 'short-link' ? (
            <div className="space-y-1 px-3 py-2.5 text-xs text-[#475569]">
              <div className="font-semibold text-[#111827]">
                Google Maps short link detected
              </div>
              <p className="leading-relaxed text-[#64748B]">
                Open the link in Chrome and copy the full{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px]">
                  google.com/maps/...
                </code>{' '}
                URL, or paste coordinates like{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono-code text-[10px]">
                  41.9195, 140.6632
                </code>
                .
              </p>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#64748B]">
              {loading
                ? googleActive
                  ? 'Searching Google Maps...'
                  : 'Searching locations...'
                : 'Type any place name, or paste a Google Maps URL / coordinates.'}
            </div>
          ) : (
            <>
              {googleActive && suggestions[0]?.source === 'google' && (
                <div className="flex items-center justify-between px-2.5 pt-1 pb-1.5 text-[10px] font-semibold text-[#64748B]">
                  <span>Powered by Google Maps</span>
                </div>
              )}
              <ul role="listbox" className="space-y-0.5">
                {suggestions.map((place, idx) => {
                  const isActive = idx === highlightedIdx
                  const isPasted = place.source === 'pasted'
                  return (
                    <li key={place.id} role="option" aria-selected={isActive}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => commitPlace(place)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          isActive
                            ? 'bg-[#1B365D]/8 text-[#1B365D]'
                            : 'text-[#111827] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isPasted
                                ? 'bg-[#1E7A6E]/12 text-[#1E7A6E]'
                                : 'bg-[#1B365D]/8 text-[#1B365D]'
                            }`}
                          >
                            {isPasted ? (
                              <Link2 className="h-3.5 w-3.5" />
                            ) : (
                              <MapPin className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-[#111827]">
                              {place.name}
                            </div>
                            {(place.subtitle || place.jpName) && (
                              <div className="truncate text-[11px] text-[#64748B]">
                                {place.subtitle}
                                {place.jpName && (
                                  <span className="font-jp ml-1 text-[10.5px] text-[#94A3B8]">
                                    {place.subtitle ? '· ' : ''}
                                    {place.jpName}
                                  </span>
                                )}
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
            </>
          )}
        </div>
      )}
    </div>
  )
}
