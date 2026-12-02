import { parseIsoParts } from './dates'

export interface CitySuggestion {
  id: string
  name: string
  admin: string
  country: string
  iata?: string
  lat: number
  lng: number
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
 * Curated directory of popular Hokkaido, Japan & international gateway cities
 * for instant airline-style autocomplete (even before network geocoding returns).
 */
export const CURATED_CITIES: CitySuggestion[] = [
  // Hokkaido
  { id: 'c-sapporo', name: 'Sapporo', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 43.0618, lng: 141.3545, source: 'curated' },
  { id: 'c-otaru', name: 'Otaru', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 43.1907, lng: 140.9947, source: 'curated' },
  { id: 'c-asahikawa', name: 'Asahikawa', admin: 'Hokkaido', country: 'Japan', iata: 'AKJ', lat: 43.7706, lng: 142.365, source: 'curated' },
  { id: 'c-furano', name: 'Furano', admin: 'Hokkaido', country: 'Japan', iata: 'AKJ', lat: 43.3421, lng: 142.3832, source: 'curated' },
  { id: 'c-biei', name: 'Biei', admin: 'Hokkaido', country: 'Japan', iata: 'AKJ', lat: 43.5889, lng: 142.4675, source: 'curated' },
  { id: 'c-noboribetsu', name: 'Noboribetsu', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 42.4128, lng: 141.1066, source: 'curated' },
  { id: 'c-laketoya', name: 'Lake Toya', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 42.5642, lng: 140.8226, source: 'curated' },
  { id: 'c-hakodate', name: 'Hakodate', admin: 'Hokkaido', country: 'Japan', iata: 'HKD', lat: 41.7687, lng: 140.7288, source: 'curated' },
  { id: 'c-niseko', name: 'Niseko', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 42.8048, lng: 140.6874, source: 'curated' },
  { id: 'c-chitose', name: 'Chitose', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 42.8209, lng: 141.6509, source: 'curated' },
  { id: 'c-kushiro', name: 'Kushiro', admin: 'Hokkaido', country: 'Japan', iata: 'KUH', lat: 42.9849, lng: 144.3814, source: 'curated' },
  { id: 'c-obihiro', name: 'Obihiro', admin: 'Hokkaido', country: 'Japan', iata: 'OBO', lat: 42.9239, lng: 143.1961, source: 'curated' },
  { id: 'c-abashiri', name: 'Abashiri', admin: 'Hokkaido', country: 'Japan', iata: 'MMB', lat: 44.0206, lng: 144.2734, source: 'curated' },
  { id: 'c-wakkanai', name: 'Wakkanai', admin: 'Hokkaido', country: 'Japan', iata: 'WKJ', lat: 45.4157, lng: 141.6731, source: 'curated' },
  { id: 'c-tomamu', name: 'Tomamu', admin: 'Hokkaido', country: 'Japan', iata: 'OBO', lat: 43.0631, lng: 142.6311, source: 'curated' },
  { id: 'c-rusutsu', name: 'Rusutsu', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 42.7429, lng: 140.8926, source: 'curated' },
  { id: 'c-jozankei', name: 'Jozankei', admin: 'Hokkaido', country: 'Japan', iata: 'CTS', lat: 42.9672, lng: 141.1647, source: 'curated' },
  { id: 'c-shiretoko', name: 'Shiretoko', admin: 'Hokkaido', country: 'Japan', iata: 'MMB', lat: 44.0728, lng: 144.9964, source: 'curated' },

  // Major Japan Cities
  { id: 'c-tokyo', name: 'Tokyo', admin: 'Tokyo', country: 'Japan', iata: 'HND · NRT', lat: 35.6762, lng: 139.6503, source: 'curated' },
  { id: 'c-osaka', name: 'Osaka', admin: 'Osaka', country: 'Japan', iata: 'KIX · ITM', lat: 34.6937, lng: 135.5023, source: 'curated' },
  { id: 'c-kyoto', name: 'Kyoto', admin: 'Kyoto', country: 'Japan', iata: 'KIX', lat: 35.0116, lng: 135.7681, source: 'curated' },
  { id: 'c-yokohama', name: 'Yokohama', admin: 'Kanagawa', country: 'Japan', iata: 'HND', lat: 35.4437, lng: 139.638, source: 'curated' },
  { id: 'c-nagoya', name: 'Nagoya', admin: 'Aichi', country: 'Japan', iata: 'NGO', lat: 35.1815, lng: 136.9066, source: 'curated' },
  { id: 'c-fukuoka', name: 'Fukuoka', admin: 'Fukuoka', country: 'Japan', iata: 'FUK', lat: 33.5904, lng: 130.4017, source: 'curated' },
  { id: 'c-sendai', name: 'Sendai', admin: 'Miyagi', country: 'Japan', iata: 'SDJ', lat: 38.2682, lng: 140.8694, source: 'curated' },
  { id: 'c-aomori', name: 'Aomori', admin: 'Aomori', country: 'Japan', iata: 'AOJ', lat: 40.8222, lng: 140.7474, source: 'curated' },
  { id: 'c-naha', name: 'Okinawa (Naha)', admin: 'Okinawa', country: 'Japan', iata: 'OKA', lat: 26.2124, lng: 127.6809, source: 'curated' },
  { id: 'c-hiroshima', name: 'Hiroshima', admin: 'Hiroshima', country: 'Japan', iata: 'HIJ', lat: 34.3853, lng: 132.4553, source: 'curated' },
  { id: 'c-kanazawa', name: 'Kanazawa', admin: 'Ishikawa', country: 'Japan', iata: 'KMQ', lat: 36.5613, lng: 136.6562, source: 'curated' },
  { id: 'c-kobe', name: 'Kobe', admin: 'Hyogo', country: 'Japan', iata: 'UKB', lat: 34.6901, lng: 135.1956, source: 'curated' },
  { id: 'c-hakone', name: 'Hakone', admin: 'Kanagawa', country: 'Japan', iata: 'HND', lat: 35.2324, lng: 139.1069, source: 'curated' },
  { id: 'c-karuizawa', name: 'Karuizawa', admin: 'Nagano', country: 'Japan', iata: 'HND', lat: 36.3489, lng: 138.597, source: 'curated' },

  // Major Asia-Pacific & Global Gateways
  { id: 'c-singapore', name: 'Singapore', admin: 'Singapore', country: 'Singapore', iata: 'SIN', lat: 1.3521, lng: 103.8198, source: 'curated' },
  { id: 'c-hongkong', name: 'Hong Kong', admin: 'Hong Kong SAR', country: 'China', iata: 'HKG', lat: 22.3193, lng: 114.1694, source: 'curated' },
  { id: 'c-taipei', name: 'Taipei', admin: 'Taipei', country: 'Taiwan', iata: 'TPE · TSA', lat: 25.033, lng: 121.5654, source: 'curated' },
  { id: 'c-seoul', name: 'Seoul', admin: 'Seoul', country: 'South Korea', iata: 'ICN · GMP', lat: 37.5665, lng: 126.978, source: 'curated' },
  { id: 'c-bangkok', name: 'Bangkok', admin: 'Bangkok', country: 'Thailand', iata: 'BKK · DMK', lat: 13.7563, lng: 100.5018, source: 'curated' },
  { id: 'c-kl', name: 'Kuala Lumpur', admin: 'Kuala Lumpur', country: 'Malaysia', iata: 'KUL', lat: 3.139, lng: 101.6869, source: 'curated' },
  { id: 'c-shanghai', name: 'Shanghai', admin: 'Shanghai', country: 'China', iata: 'PVG · SHA', lat: 31.2304, lng: 121.4737, source: 'curated' },
  { id: 'c-beijing', name: 'Beijing', admin: 'Beijing', country: 'China', iata: 'PEK · PKX', lat: 39.9042, lng: 116.4074, source: 'curated' },
  { id: 'c-sydney', name: 'Sydney', admin: 'New South Wales', country: 'Australia', iata: 'SYD', lat: -33.8688, lng: 151.2093, source: 'curated' },
  { id: 'c-melbourne', name: 'Melbourne', admin: 'Victoria', country: 'Australia', iata: 'MEL', lat: -37.8136, lng: 144.9631, source: 'curated' },
  { id: 'c-london', name: 'London', admin: 'England', country: 'United Kingdom', iata: 'LHR · LGW', lat: 51.5072, lng: -0.1276, source: 'curated' },
  { id: 'c-sanfrancisco', name: 'San Francisco', admin: 'California', country: 'United States', iata: 'SFO', lat: 37.7749, lng: -122.4194, source: 'curated' },
  { id: 'c-losangeles', name: 'Los Angeles', admin: 'California', country: 'United States', iata: 'LAX', lat: 34.0522, lng: -118.2437, source: 'curated' },
  { id: 'c-newyork', name: 'New York', admin: 'New York', country: 'United States', iata: 'JFK · EWR', lat: 40.7128, lng: -74.006, source: 'curated' },
  { id: 'c-vancouver', name: 'Vancouver', admin: 'British Columbia', country: 'Canada', iata: 'YVR', lat: 49.2827, lng: -123.1207, source: 'curated' },
]

const geocodingCache = new Map<string, CitySuggestion[]>()
const weatherCache = new Map<string, HistoricalWeatherSuggestion>()

export function filterCuratedCities(query: string): CitySuggestion[] {
  const q = query.trim().toLowerCase()
  if (!q) {
    return CURATED_CITIES.slice(0, 10)
  }
  return CURATED_CITIES.filter((c) => {
    const haystack = `${c.name} ${c.admin} ${c.country} ${c.iata ?? ''}`.toLowerCase()
    return haystack.includes(q)
  }).sort((a, b) => {
    const aStarts = a.name.toLowerCase().startsWith(q) || (a.iata?.toLowerCase().includes(q) ?? false)
    const bStarts = b.name.toLowerCase().startsWith(q) || (b.iata?.toLowerCase().includes(q) ?? false)
    if (aStarts && !bStarts) return -1
    if (!aStarts && bStarts) return 1
    return 0
  })
}

export function findCuratedCityByName(name: string): CitySuggestion | null {
  const clean = name.trim().toLowerCase()
  if (!clean) return null
  // Handle compound strings like "Asahikawa → Furano" by checking the first city token too
  const firstSegment = clean.split(/[→,/–-]/)[0]?.trim() || clean
  return (
    CURATED_CITIES.find((c) => c.name.toLowerCase() === clean) ??
    CURATED_CITIES.find((c) => c.name.toLowerCase() === firstSegment) ??
    CURATED_CITIES.find((c) => clean.includes(c.name.toLowerCase())) ??
    null
  )
}

/**
 * Live real-city lookup using Open-Meteo Geocoding API (free, HTTPS, no key).
 */
export async function searchRealCities(
  query: string,
  signal?: AbortSignal,
): Promise<CitySuggestion[]> {
  const trimmed = query.trim()
  const curated = filterCuratedCities(trimmed)
  if (trimmed.length < 2) return curated

  const cacheKey = trimmed.toLowerCase()
  const cachedRemote = geocodingCache.get(cacheKey)
  if (cachedRemote) {
    return mergeCityResults(curated, cachedRemote)
  }

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      trimmed,
    )}&count=6&language=en&format=json`
    const res = await fetch(url, { signal })
    if (!res.ok) return curated
    const data = (await res.json()) as {
      results?: {
        id: number
        name: string
        admin1?: string
        country?: string
        latitude: number
        longitude: number
      }[]
    }

    const remote: CitySuggestion[] = (data.results ?? []).map((r) => ({
      id: `geo-${r.id}`,
      name: r.name,
      admin: r.admin1 ?? '',
      country: r.country ?? '',
      lat: r.latitude,
      lng: r.longitude,
      source: 'geocoding',
    }))

    geocodingCache.set(cacheKey, remote)
    return mergeCityResults(curated, remote)
  } catch {
    return curated
  }
}

function mergeCityResults(
  curated: CitySuggestion[],
  remote: CitySuggestion[],
): CitySuggestion[] {
  const seen = new Set<string>()
  const merged: CitySuggestion[] = []

  for (const item of [...curated, ...remote]) {
    const key = `${item.name.toLowerCase()}|${item.country.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(item)
  }
  return merged.slice(0, 8)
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

  // Pick the most recent completed historical year for this month/day (safe margin behind today)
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

  // Clamp Feb 29 on non-leap historical years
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

    // Pick median/representative WMO weather code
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
