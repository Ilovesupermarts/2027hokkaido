import { parseIsoParts } from './dates'

export interface CitySuggestion {
  id: string
  name: string
  jpName?: string
  admin: string
  country: string
  lat: number
  lng: number
  population?: number
  source: 'curated' | 'geocoding'
}

export interface HistoricalWeatherSuggestion {
  hint: string
  minC: number
  maxC: number
  condition: string
  sourceLabel: string
  cityName: string
}

/**
 * Curated directory of Hokkaido, Japan & major international cities with English + Japanese names
 * for instant, accurate city autocomplete.
 */
export const CURATED_CITIES: CitySuggestion[] = [
  // Hokkaido
  { id: 'c-sapporo', name: 'Sapporo', jpName: '札幌市', admin: 'Hokkaido', country: 'Japan', lat: 43.0618, lng: 141.3545, population: 1970000, source: 'curated' },
  { id: 'c-hakodate', name: 'Hakodate', jpName: '函館市', admin: 'Hokkaido', country: 'Japan', lat: 41.7687, lng: 140.7288, population: 251000, source: 'curated' },
  { id: 'c-otaru', name: 'Otaru', jpName: '小樽市', admin: 'Hokkaido', country: 'Japan', lat: 43.1907, lng: 140.9947, population: 111000, source: 'curated' },
  { id: 'c-asahikawa', name: 'Asahikawa', jpName: '旭川市', admin: 'Hokkaido', country: 'Japan', lat: 43.7706, lng: 142.365, population: 329000, source: 'curated' },
  { id: 'c-furano', name: 'Furano', jpName: '富良野市', admin: 'Hokkaido', country: 'Japan', lat: 43.3421, lng: 142.3832, population: 21000, source: 'curated' },
  { id: 'c-biei', name: 'Biei', jpName: '美瑛町', admin: 'Hokkaido', country: 'Japan', lat: 43.5889, lng: 142.4675, population: 9700, source: 'curated' },
  { id: 'c-noboribetsu', name: 'Noboribetsu', jpName: '登別市', admin: 'Hokkaido', country: 'Japan', lat: 42.4128, lng: 141.1066, population: 46000, source: 'curated' },
  { id: 'c-laketoya', name: 'Lake Toya', jpName: '洞爺湖町', admin: 'Hokkaido', country: 'Japan', lat: 42.5642, lng: 140.8226, population: 8500, source: 'curated' },
  { id: 'c-niseko', name: 'Niseko', jpName: 'ニセコ町', admin: 'Hokkaido', country: 'Japan', lat: 42.8048, lng: 140.6874, population: 5000, source: 'curated' },
  { id: 'c-chitose', name: 'Chitose', jpName: '千歳市', admin: 'Hokkaido', country: 'Japan', lat: 42.8209, lng: 141.6509, population: 98000, source: 'curated' },
  { id: 'c-kushiro', name: 'Kushiro', jpName: '釧路市', admin: 'Hokkaido', country: 'Japan', lat: 42.9849, lng: 144.3814, population: 165000, source: 'curated' },
  { id: 'c-obihiro', name: 'Obihiro', jpName: '帯広市', admin: 'Hokkaido', country: 'Japan', lat: 42.9239, lng: 143.1961, population: 166000, source: 'curated' },
  { id: 'c-abashiri', name: 'Abashiri', jpName: '網走市', admin: 'Hokkaido', country: 'Japan', lat: 44.0206, lng: 144.2734, population: 34000, source: 'curated' },
  { id: 'c-wakkanai', name: 'Wakkanai', jpName: '稚内市', admin: 'Hokkaido', country: 'Japan', lat: 45.4157, lng: 141.6731, population: 33000, source: 'curated' },
  { id: 'c-tomamu', name: 'Tomamu', jpName: 'トマム', admin: 'Hokkaido', country: 'Japan', lat: 43.0631, lng: 142.6311, population: 2000, source: 'curated' },
  { id: 'c-rusutsu', name: 'Rusutsu', jpName: '留寿都村', admin: 'Hokkaido', country: 'Japan', lat: 42.7429, lng: 140.8926, population: 2000, source: 'curated' },
  { id: 'c-jozankei', name: 'Jozankei', jpName: '定山渓', admin: 'Hokkaido', country: 'Japan', lat: 42.9672, lng: 141.1647, population: 5000, source: 'curated' },
  { id: 'c-shiretoko', name: 'Shiretoko', jpName: '知床', admin: 'Hokkaido', country: 'Japan', lat: 44.0728, lng: 144.9964, population: 5000, source: 'curated' },
  { id: 'c-onuma', name: 'Onuma', jpName: '大沼', admin: 'Hokkaido', country: 'Japan', lat: 41.9825, lng: 140.6694, population: 3000, source: 'curated' },
  { id: 'c-nanae', name: 'Nanae', jpName: '七飯町', admin: 'Hokkaido', country: 'Japan', lat: 41.8944, lng: 140.6929, population: 27000, source: 'curated' },
  { id: 'c-hokuto', name: 'Hokuto', jpName: '北斗市', admin: 'Hokkaido', country: 'Japan', lat: 41.8244, lng: 140.6528, population: 44000, source: 'curated' },
  { id: 'c-shikabe', name: 'Shikabe', jpName: '鹿部町', admin: 'Hokkaido', country: 'Japan', lat: 42.0319, lng: 140.8242, population: 3600, source: 'curated' },
  { id: 'c-mori', name: 'Mori', jpName: '森町', admin: 'Hokkaido', country: 'Japan', lat: 42.1047, lng: 140.5736, population: 14000, source: 'curated' },
  { id: 'c-yoichi', name: 'Yoichi', jpName: '余市町', admin: 'Hokkaido', country: 'Japan', lat: 43.1966, lng: 140.7798, population: 18000, source: 'curated' },
  { id: 'c-shakotan', name: 'Shakotan', jpName: '積丹町', admin: 'Hokkaido', country: 'Japan', lat: 43.2974, lng: 140.6012, population: 2000, source: 'curated' },
  { id: 'c-shiraoi', name: 'Shiraoi', jpName: '白老町', admin: 'Hokkaido', country: 'Japan', lat: 42.5503, lng: 141.3547, population: 16000, source: 'curated' },
  { id: 'c-akan', name: 'Lake Akan', jpName: '阿寒湖', admin: 'Hokkaido', country: 'Japan', lat: 43.4337, lng: 144.0955, population: 2000, source: 'curated' },
  { id: 'c-sounkyo', name: 'Sounkyo', jpName: '層雲峡', admin: 'Hokkaido', country: 'Japan', lat: 43.7254, lng: 142.948, population: 2000, source: 'curated' },
  { id: 'c-kitami', name: 'Kitami', jpName: '北見市', admin: 'Hokkaido', country: 'Japan', lat: 43.8079, lng: 143.8942, population: 115000, source: 'curated' },
  { id: 'c-tomakomai', name: 'Tomakomai', jpName: '苫小牧市', admin: 'Hokkaido', country: 'Japan', lat: 42.6343, lng: 141.6054, population: 170000, source: 'curated' },
  { id: 'c-muroran', name: 'Muroran', jpName: '室蘭市', admin: 'Hokkaido', country: 'Japan', lat: 42.3152, lng: 140.9738, population: 82000, source: 'curated' },
  { id: 'c-date', name: 'Date', jpName: '伊達市', admin: 'Hokkaido', country: 'Japan', lat: 42.4733, lng: 140.8644, population: 32000, source: 'curated' },
  { id: 'c-toyoura', name: 'Toyoura', jpName: '豊浦町', admin: 'Hokkaido', country: 'Japan', lat: 42.5835, lng: 140.7119, population: 3800, source: 'curated' },
  { id: 'c-oshamambe', name: 'Oshamambe', jpName: '長万部町', admin: 'Hokkaido', country: 'Japan', lat: 42.5127, lng: 140.3742, population: 5000, source: 'curated' },
  { id: 'c-yakumo', name: 'Yakumo', jpName: '八雲町', admin: 'Hokkaido', country: 'Japan', lat: 42.2535, lng: 140.2704, population: 15000, source: 'curated' },

  // Major Japan Cities
  { id: 'c-tokyo', name: 'Tokyo', jpName: '東京都', admin: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503, population: 13960000, source: 'curated' },
  { id: 'c-osaka', name: 'Osaka', jpName: '大阪市', admin: 'Osaka', country: 'Japan', lat: 34.6937, lng: 135.5023, population: 2750000, source: 'curated' },
  { id: 'c-kyoto', name: 'Kyoto', jpName: '京都市', admin: 'Kyoto', country: 'Japan', lat: 35.0116, lng: 135.7681, population: 1460000, source: 'curated' },
  { id: 'c-yokohama', name: 'Yokohama', jpName: '横浜市', admin: 'Kanagawa', country: 'Japan', lat: 35.4437, lng: 139.638, population: 3770000, source: 'curated' },
  { id: 'c-nagoya', name: 'Nagoya', jpName: '名古屋市', admin: 'Aichi', country: 'Japan', lat: 35.1815, lng: 136.9066, population: 2330000, source: 'curated' },
  { id: 'c-fukuoka', name: 'Fukuoka', jpName: '福岡市', admin: 'Fukuoka', country: 'Japan', lat: 33.5904, lng: 130.4017, population: 1610000, source: 'curated' },
  { id: 'c-sendai', name: 'Sendai', jpName: '仙台市', admin: 'Miyagi', country: 'Japan', lat: 38.2682, lng: 140.8694, population: 1090000, source: 'curated' },
  { id: 'c-aomori', name: 'Aomori', jpName: '青森市', admin: 'Aomori', country: 'Japan', lat: 40.8222, lng: 140.7474, population: 275000, source: 'curated' },
  { id: 'c-naha', name: 'Naha', jpName: '那覇市', admin: 'Okinawa', country: 'Japan', lat: 26.2124, lng: 127.6809, population: 317000, source: 'curated' },
  { id: 'c-hiroshima', name: 'Hiroshima', jpName: '広島市', admin: 'Hiroshima', country: 'Japan', lat: 34.3853, lng: 132.4553, population: 1200000, source: 'curated' },
  { id: 'c-kanazawa', name: 'Kanazawa', jpName: '金沢市', admin: 'Ishikawa', country: 'Japan', lat: 36.5613, lng: 136.6562, population: 463000, source: 'curated' },
  { id: 'c-kobe', name: 'Kobe', jpName: '神戸市', admin: 'Hyogo', country: 'Japan', lat: 34.6901, lng: 135.1956, population: 1520000, source: 'curated' },
  { id: 'c-hakone', name: 'Hakone', jpName: '箱根町', admin: 'Kanagawa', country: 'Japan', lat: 35.2324, lng: 139.1069, population: 11000, source: 'curated' },
  { id: 'c-karuizawa', name: 'Karuizawa', jpName: '軽井沢町', admin: 'Nagano', country: 'Japan', lat: 36.3489, lng: 138.597, population: 19000, source: 'curated' },
  { id: 'c-nara', name: 'Nara', jpName: '奈良市', admin: 'Nara', country: 'Japan', lat: 34.6851, lng: 135.8048, population: 354000, source: 'curated' },
  { id: 'c-nikko', name: 'Nikko', jpName: '日光市', admin: 'Tochigi', country: 'Japan', lat: 36.7199, lng: 139.6982, population: 77000, source: 'curated' },
  { id: 'c-kamakura', name: 'Kamakura', jpName: '鎌倉市', admin: 'Kanagawa', country: 'Japan', lat: 35.3192, lng: 139.5467, population: 172000, source: 'curated' },
  { id: 'c-takayama', name: 'Takayama', jpName: '高山市', admin: 'Gifu', country: 'Japan', lat: 36.1461, lng: 137.2522, population: 84000, source: 'curated' },

  // Major Asia-Pacific & Global Cities
  { id: 'c-singapore', name: 'Singapore', jpName: 'シンガポール', admin: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198, population: 5680000, source: 'curated' },
  { id: 'c-hongkong', name: 'Hong Kong', jpName: '香港', admin: 'Hong Kong', country: 'China', lat: 22.3193, lng: 114.1694, population: 7400000, source: 'curated' },
  { id: 'c-taipei', name: 'Taipei', jpName: '台北', admin: 'Taipei', country: 'Taiwan', lat: 25.033, lng: 121.5654, population: 2600000, source: 'curated' },
  { id: 'c-seoul', name: 'Seoul', jpName: 'ソウル', admin: 'Seoul', country: 'South Korea', lat: 37.5665, lng: 126.978, population: 9700000, source: 'curated' },
  { id: 'c-bangkok', name: 'Bangkok', jpName: 'バンコク', admin: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018, population: 10500000, source: 'curated' },
  { id: 'c-kl', name: 'Kuala Lumpur', jpName: 'クアラルンプール', admin: 'Kuala Lumpur', country: 'Malaysia', lat: 3.139, lng: 101.6869, population: 1800000, source: 'curated' },
  { id: 'c-shanghai', name: 'Shanghai', jpName: '上海', admin: 'Shanghai', country: 'China', lat: 31.2304, lng: 121.4737, population: 24800000, source: 'curated' },
  { id: 'c-beijing', name: 'Beijing', jpName: '北京', admin: 'Beijing', country: 'China', lat: 39.9042, lng: 116.4074, population: 21500000, source: 'curated' },
  { id: 'c-sydney', name: 'Sydney', admin: 'New South Wales', country: 'Australia', lat: -33.8688, lng: 151.2093, population: 5300000, source: 'curated' },
  { id: 'c-melbourne', name: 'Melbourne', admin: 'Victoria', country: 'Australia', lat: -37.8136, lng: 144.9631, population: 5000000, source: 'curated' },
  { id: 'c-london', name: 'London', admin: 'England', country: 'United Kingdom', lat: 51.5072, lng: -0.1276, population: 8980000, source: 'curated' },
  { id: 'c-sanfrancisco', name: 'San Francisco', admin: 'California', country: 'United States', lat: 37.7749, lng: -122.4194, population: 874000, source: 'curated' },
  { id: 'c-losangeles', name: 'Los Angeles', admin: 'California', country: 'United States', lat: 34.0522, lng: -118.2437, population: 3900000, source: 'curated' },
  { id: 'c-newyork', name: 'New York', admin: 'New York', country: 'United States', lat: 40.7128, lng: -74.006, population: 8400000, source: 'curated' },
  { id: 'c-vancouver', name: 'Vancouver', admin: 'British Columbia', country: 'Canada', lat: 49.2827, lng: -123.1207, population: 675000, source: 'curated' },
]

const geocodingCache = new Map<string, CitySuggestion[]>()
const weatherCache = new Map<string, HistoricalWeatherSuggestion>()

const HAS_CJK_RE = /[\u3040-\u30ff\u3400-\u9fff]/

function normalizeLatin(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function stripJpAdminSuffix(str: string): string {
  return str.trim().replace(/[市区町村都府県]$/u, '')
}

function cityMatchesQuery(city: CitySuggestion, rawQuery: string): boolean {
  const q = normalizeLatin(rawQuery)
  const qJp = stripJpAdminSuffix(rawQuery)
  if (!q) return true

  const nameNorm = normalizeLatin(city.name)
  const adminNorm = normalizeLatin(city.admin)
  const countryNorm = normalizeLatin(city.country)
  const jpNorm = city.jpName ? stripJpAdminSuffix(city.jpName) : ''

  if (HAS_CJK_RE.test(rawQuery)) {
    return (
      (city.jpName ? city.jpName.includes(rawQuery.trim()) : false) ||
      (jpNorm && qJp ? jpNorm.includes(qJp) || qJp.includes(jpNorm) : false)
    )
  }

  return (
    nameNorm.includes(q) ||
    `${nameNorm} ${adminNorm} ${countryNorm}`.includes(q)
  )
}

function scoreCityMatch(city: CitySuggestion, rawQuery: string): number {
  const q = normalizeLatin(rawQuery)
  const qJp = stripJpAdminSuffix(rawQuery)
  const nameNorm = normalizeLatin(city.name)
  const jpNorm = city.jpName ? stripJpAdminSuffix(city.jpName) : ''

  let score = 0
  if (city.source === 'curated') score += 30

  if (HAS_CJK_RE.test(rawQuery)) {
    if (city.jpName === rawQuery.trim() || (jpNorm && jpNorm === qJp)) {
      score += 120
    } else if (jpNorm && qJp && jpNorm.startsWith(qJp)) {
      score += 90
    } else if (city.jpName?.includes(rawQuery.trim())) {
      score += 60
    }
  } else if (q) {
    if (nameNorm === q) {
      score += 120
    } else if (nameNorm.startsWith(q)) {
      score += 95
    } else if (nameNorm.includes(q)) {
      score += 50
    } else if (normalizeLatin(city.admin).startsWith(q)) {
      score += 25
    } else {
      // Fuzzy non-substring match from remote geocoder
      score -= 40
    }
  }

  if (city.country.toLowerCase() === 'japan') score += 18
  if (city.admin.toLowerCase().includes('hokkaido')) score += 10
  if (city.population) {
    score += Math.min(25, Math.log10(Math.max(10, city.population)) * 3.5)
  }
  return score
}

export function filterCuratedCities(query: string): CitySuggestion[] {
  const trimmed = query.trim()
  if (!trimmed) {
    return CURATED_CITIES.slice(0, 10)
  }
  return CURATED_CITIES.filter((c) => cityMatchesQuery(c, trimmed)).sort(
    (a, b) => scoreCityMatch(b, trimmed) - scoreCityMatch(a, trimmed),
  )
}

export function findCuratedCityByName(name: string): CitySuggestion | null {
  const clean = normalizeLatin(name)
  if (!clean) return null
  const firstSegment = clean.split(/[→,/–-]/)[0]?.trim() || clean
  const strippedJp = stripJpAdminSuffix(name)

  return (
    CURATED_CITIES.find(
      (c) =>
        normalizeLatin(c.name) === clean ||
        (c.jpName &&
          (c.jpName === name.trim() ||
            stripJpAdminSuffix(c.jpName) === strippedJp)),
    ) ??
    CURATED_CITIES.find((c) => normalizeLatin(c.name) === firstSegment) ??
    CURATED_CITIES.find((c) => clean.includes(normalizeLatin(c.name))) ??
    null
  )
}

async function fetchPhotonCities(
  query: string,
  signal?: AbortSignal,
): Promise<CitySuggestion[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      limit: '8',
      lang: 'en',
    })
    for (const tag of [
      'place:city',
      'place:town',
      'place:village',
      'place:suburb',
      'place:county',
      'place:state',
    ]) {
      params.append('osm_tag', tag)
    }
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
    })
    if (!res.ok) return []
    const data = (await res.json()) as {
      features?: {
        geometry?: { coordinates?: [number, number] }
        properties?: {
          osm_id?: number
          name?: string
          state?: string
          county?: string
          country?: string
          osm_value?: string
        }
      }[]
    }

    const out: CitySuggestion[] = []
    for (const f of data.features ?? []) {
      const p = f.properties
      const coords = f.geometry?.coordinates
      const name = p?.name?.trim()
      if (!name || !coords || coords.length < 2) continue
      const [lng, lat] = coords
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

      const admin = (p?.state || p?.county || '').replace(/\s+Prefecture$/i, '')
      const country = p?.country ?? ''
      const estPop =
        p?.osm_value === 'city'
          ? 250000
          : p?.osm_value === 'town'
            ? 30000
            : p?.osm_value === 'suburb'
              ? 20000
              : 2000

      out.push({
        id: `ph-${p?.osm_id ?? out.length}-${lat.toFixed(2)}`,
        name,
        admin,
        country,
        lat: Math.round(lat * 10000) / 10000,
        lng: Math.round(lng * 10000) / 10000,
        population: estPop,
        source: 'geocoding',
      })
    }
    return out
  } catch {
    return []
  }
}

async function fetchOpenMeteoCities(
  query: string,
  signal?: AbortSignal,
): Promise<CitySuggestion[]> {
  // Open-Meteo doesn't index CJK city names well
  if (HAS_CJK_RE.test(query)) return []
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      query,
    )}&count=8&language=en&format=json`
    const res = await fetch(url, { signal })
    if (!res.ok) return []
    const data = (await res.json()) as {
      results?: {
        id: number
        name: string
        admin1?: string
        country?: string
        latitude: number
        longitude: number
        population?: number
        feature_code?: string
      }[]
    }

    return (data.results ?? [])
      .filter((r) => {
        const fc = r.feature_code ?? ''
        // Keep only populated places and administrative regions (exclude mountains, lakes, etc.)
        return !fc || fc.startsWith('PPL') || fc.startsWith('ADM')
      })
      .map((r) => ({
        id: `om-${r.id}`,
        name: r.name,
        admin: (r.admin1 ?? '').replace(/\s+Prefecture$/i, ''),
        country: r.country ?? '',
        lat: Math.round(r.latitude * 10000) / 10000,
        lng: Math.round(r.longitude * 10000) / 10000,
        population: r.population,
        source: 'geocoding' as const,
      }))
  } catch {
    return []
  }
}

/**
 * Live city lookup combining curated English/Japanese cities, Photon (OSM places),
 * and Open-Meteo Geocoding (population-ranked populated places).
 */
export async function searchRealCities(
  query: string,
  signal?: AbortSignal,
): Promise<CitySuggestion[]> {
  const trimmed = query.trim()
  const curated = filterCuratedCities(trimmed)
  if (!trimmed) return curated
  if (!HAS_CJK_RE.test(trimmed) && trimmed.length < 2) return curated

  const cacheKey = trimmed.toLowerCase()
  const cachedRemote = geocodingCache.get(cacheKey)
  if (cachedRemote) {
    return mergeAndRankCities(curated, cachedRemote, trimmed)
  }

  const [photonRes, openMeteoRes] = await Promise.all([
    fetchPhotonCities(trimmed, signal),
    fetchOpenMeteoCities(trimmed, signal),
  ])

  const remote = [...photonRes, ...openMeteoRes]
  if (remote.length > 0) {
    geocodingCache.set(cacheKey, remote)
  }
  return mergeAndRankCities(curated, remote, trimmed)
}

function mergeAndRankCities(
  curated: CitySuggestion[],
  remote: CitySuggestion[],
  query: string,
): CitySuggestion[] {
  const byKey = new Map<string, CitySuggestion>()

  for (const item of [...curated, ...remote]) {
    const key = `${normalizeLatin(item.name)}|${normalizeLatin(item.country)}`
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, item)
    } else if (existing.source !== 'curated' && item.source === 'curated') {
      byKey.set(key, item)
    } else if (
      (item.population ?? 0) > (existing.population ?? 0) &&
      existing.source !== 'curated'
    ) {
      byKey.set(key, item)
    }
  }

  const all = Array.from(byKey.values())
  const qNorm = normalizeLatin(query)
  const isCjk = HAS_CJK_RE.test(query)

  // If we have strong prefix/exact matches, drop unrelated fuzzy-only villages from faraway regions
  const hasDirectMatch = all.some(
    (c) =>
      c.source === 'curated' ||
      (!isCjk && normalizeLatin(c.name).startsWith(qNorm)) ||
      (isCjk && cityMatchesQuery(c, query)),
  )

  const filtered = hasDirectMatch
    ? all.filter((c) => {
        if (c.source === 'curated') return true
        if (isCjk) return true
        const n = normalizeLatin(c.name)
        if (n.startsWith(qNorm) || n.includes(qNorm)) return true
        return false
      })
    : all

  return filtered
    .sort((a, b) => scoreCityMatch(b, query) - scoreCityMatch(a, query))
    .slice(0, 7)
}

function describeWmoCode(code: number, avgMaxC: number): string {
  if (code === 0) return avgMaxC <= 2 ? 'Crisp & sunny' : 'Clear & sunny'
  if (code === 1 || code === 2) return 'Partly cloudy'
  if (code === 3) return 'Mostly cloudy'
  if (code === 45 || code === 48) return 'Misty / foggy'
  if (code >= 51 && code <= 57) return 'Light drizzle'
  if (code >= 61 && code <= 65) return 'Rain showers'
  if (code >= 66 && code <= 67) return 'Sleet / freezing rain'
  if (code >= 71 && code <= 77) return 'Light snow flurries'
  if (code >= 80 && code <= 82) return 'Passing showers'
  if (code >= 85 && code <= 86) return 'Snow showers'
  if (code >= 95) return 'Thunderstorms'
  return avgMaxC <= 1 ? 'Cold winter air' : 'Mild & breezy'
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Fetches real historical weather for a city around the chosen calendar date (5-day seasonal window
 * in the most recent completed historical year) via Open-Meteo ERA5 Archive API.
 */
export async function fetchHistoricalWeatherHint(
  cityName: string,
  isoDate: string,
  coords?: { lat: number; lng: number },
  signal?: AbortSignal,
): Promise<HistoricalWeatherSuggestion | null> {
  const cleanCity = cityName.trim()
  const parts = parseIsoParts(isoDate)
  if (!cleanCity || !parts) return null

  const cacheKey = `${cleanCity.toLowerCase()}|${pad2(parts.month)}-${pad2(parts.day)}`
  const cached = weatherCache.get(cacheKey)
  if (cached) return cached

  let lat = coords?.lat
  let lng = coords?.lng
  let resolvedName = cleanCity

  if (lat === undefined || lng === undefined) {
    const localCity = findCuratedCityByName(cleanCity)
    if (localCity) {
      lat = localCity.lat
      lng = localCity.lng
      resolvedName = localCity.name
    } else {
      const lookupName = cleanCity.split(/[→,/–-]/)[0]?.trim() || cleanCity
      const matches = await searchRealCities(lookupName, signal)
      if (matches[0]) {
        lat = matches[0].lat
        lng = matches[0].lng
        resolvedName = matches[0].name
      }
    }
  }

  if (lat === undefined || lng === undefined) return null

  const now = new Date()
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  )
  let histYear = now.getUTCFullYear()
  const candidateUtc = Date.UTC(histYear, parts.month - 1, parts.day + 5)
  if (candidateUtc > todayUtc - 10 * 86400_000) {
    histYear -= 1
  }

  const safeDay =
    parts.month === 2 && parts.day === 29 && histYear % 4 !== 0 ? 28 : parts.day

  const centerDate = new Date(Date.UTC(histYear, parts.month - 1, safeDay))
  const startDate = new Date(centerDate.getTime() - 2 * 86400_000)
  const endDate = new Date(centerDate.getTime() + 2 * 86400_000)

  const fmtIso = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`

  try {
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(
      4,
    )}&longitude=${lng.toFixed(4)}&start_date=${fmtIso(startDate)}&end_date=${fmtIso(
      endDate,
    )}&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto`

    const res = await fetch(url, { signal })
    if (!res.ok) return null

    const data = (await res.json()) as {
      daily?: {
        temperature_2m_max?: (number | null)[]
        temperature_2m_min?: (number | null)[]
        weather_code?: (number | null)[]
      }
    }

    const maxes = (data.daily?.temperature_2m_max ?? []).filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n),
    )
    const mins = (data.daily?.temperature_2m_min ?? []).filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n),
    )
    const codes = (data.daily?.weather_code ?? []).filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n),
    )

    if (maxes.length === 0 || mins.length === 0) return null

    const avgMax = Math.round(maxes.reduce((a, b) => a + b, 0) / maxes.length)
    const avgMin = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length)

    const sortedCodes = [...codes].sort((a, b) => a - b)
    const repCode = sortedCodes[Math.floor(sortedCodes.length / 2)] ?? 1
    const condition = describeWmoCode(repCode, avgMax)

    const hint = `${avgMin}°C–${avgMax}°C · ${condition}`
    const monthLabel = MONTH_ABBR[parts.month - 1]
    const result: HistoricalWeatherSuggestion = {
      hint,
      minC: avgMin,
      maxC: avgMax,
      condition,
      cityName: resolvedName,
      sourceLabel: `Historical avg (${resolvedName}, ${parts.day} ${monthLabel} · ${histYear})`,
    }

    weatherCache.set(cacheKey, result)
    return result
  } catch {
    return null
  }
}
