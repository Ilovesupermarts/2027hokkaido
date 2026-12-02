import type { DayFlight } from '../types/itinerary'

export interface AirportInfo {
  iata: string
  name: string
  city: string
  country: string
  lat: number
  lng: number
}

export const AIRPORTS: Record<string, AirportInfo> = {
  // Hokkaido
  CTS: { iata: 'CTS', name: 'New Chitose Airport', city: 'Sapporo', country: 'Japan', lat: 42.7752, lng: 141.6923 },
  OKD: { iata: 'OKD', name: 'Okadama Airport', city: 'Sapporo', country: 'Japan', lat: 43.1175, lng: 141.3814 },
  HKD: { iata: 'HKD', name: 'Hakodate Airport', city: 'Hakodate', country: 'Japan', lat: 41.77, lng: 140.8219 },
  AKJ: { iata: 'AKJ', name: 'Asahikawa Airport', city: 'Asahikawa', country: 'Japan', lat: 43.6708, lng: 142.4475 },
  OBO: { iata: 'OBO', name: 'Tokachi-Obihiro Airport', city: 'Obihiro', country: 'Japan', lat: 42.7333, lng: 143.2172 },
  KUH: { iata: 'KUH', name: 'Kushiro Airport', city: 'Kushiro', country: 'Japan', lat: 43.041, lng: 144.193 },
  MMB: { iata: 'MMB', name: 'Memanbetsu Airport', city: 'Abashiri', country: 'Japan', lat: 43.8806, lng: 144.1642 },
  WKJ: { iata: 'WKJ', name: 'Wakkanai Airport', city: 'Wakkanai', country: 'Japan', lat: 45.4042, lng: 141.8008 },

  // Major Japan
  HND: { iata: 'HND', name: 'Tokyo Haneda Airport', city: 'Tokyo', country: 'Japan', lat: 35.5494, lng: 139.7798 },
  NRT: { iata: 'NRT', name: 'Narita International Airport', city: 'Tokyo', country: 'Japan', lat: 35.772, lng: 140.3929 },
  KIX: { iata: 'KIX', name: 'Kansai International Airport', city: 'Osaka', country: 'Japan', lat: 34.4347, lng: 135.244 },
  ITM: { iata: 'ITM', name: 'Osaka Itami Airport', city: 'Osaka', country: 'Japan', lat: 34.7855, lng: 135.4382 },
  UKB: { iata: 'UKB', name: 'Kobe Airport', city: 'Kobe', country: 'Japan', lat: 34.6328, lng: 135.2239 },
  NGO: { iata: 'NGO', name: 'Chubu Centrair Airport', city: 'Nagoya', country: 'Japan', lat: 34.8584, lng: 136.8054 },
  FUK: { iata: 'FUK', name: 'Fukuoka Airport', city: 'Fukuoka', country: 'Japan', lat: 33.5859, lng: 130.4507 },
  SDJ: { iata: 'SDJ', name: 'Sendai Airport', city: 'Sendai', country: 'Japan', lat: 38.1397, lng: 140.9169 },
  AOJ: { iata: 'AOJ', name: 'Aomori Airport', city: 'Aomori', country: 'Japan', lat: 40.7347, lng: 140.6908 },
  OKA: { iata: 'OKA', name: 'Naha Airport', city: 'Okinawa', country: 'Japan', lat: 26.1958, lng: 127.6458 },
  HIJ: { iata: 'HIJ', name: 'Hiroshima Airport', city: 'Hiroshima', country: 'Japan', lat: 34.4361, lng: 132.9194 },
  KMQ: { iata: 'KMQ', name: 'Komatsu Airport', city: 'Kanazawa', country: 'Japan', lat: 36.3946, lng: 136.4065 },
  NGS: { iata: 'NGS', name: 'Nagasaki Airport', city: 'Nagasaki', country: 'Japan', lat: 32.9169, lng: 129.9136 },
  IBR: { iata: 'IBR', name: 'Ibaraki Airport', city: 'Ibaraki', country: 'Japan', lat: 36.1811, lng: 140.4153 },

  // East & Southeast Asia
  SIN: { iata: 'SIN', name: 'Singapore Changi Airport', city: 'Singapore', country: 'Singapore', lat: 1.3644, lng: 103.9915 },
  HKG: { iata: 'HKG', name: 'Hong Kong International Airport', city: 'Hong Kong', country: 'Hong Kong', lat: 22.308, lng: 113.9185 },
  TPE: { iata: 'TPE', name: 'Taiwan Taoyuan Airport', city: 'Taipei', country: 'Taiwan', lat: 25.0797, lng: 121.2342 },
  TSA: { iata: 'TSA', name: 'Taipei Songshan Airport', city: 'Taipei', country: 'Taiwan', lat: 25.0694, lng: 121.5525 },
  KHH: { iata: 'KHH', name: 'Kaohsiung International Airport', city: 'Kaohsiung', country: 'Taiwan', lat: 22.5771, lng: 120.35 },
  ICN: { iata: 'ICN', name: 'Incheon International Airport', city: 'Seoul', country: 'South Korea', lat: 37.4602, lng: 126.4407 },
  GMP: { iata: 'GMP', name: 'Gimpo International Airport', city: 'Seoul', country: 'South Korea', lat: 37.5583, lng: 126.7906 },
  PUS: { iata: 'PUS', name: 'Gimhae International Airport', city: 'Busan', country: 'South Korea', lat: 35.1795, lng: 128.9382 },
  BKK: { iata: 'BKK', name: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', lat: 13.69, lng: 100.7501 },
  DMK: { iata: 'DMK', name: 'Don Mueang Airport', city: 'Bangkok', country: 'Thailand', lat: 13.9126, lng: 100.6067 },
  KUL: { iata: 'KUL', name: 'Kuala Lumpur International Airport', city: 'Kuala Lumpur', country: 'Malaysia', lat: 2.7456, lng: 101.7072 },
  PEN: { iata: 'PEN', name: 'Penang International Airport', city: 'Penang', country: 'Malaysia', lat: 5.2971, lng: 100.2769 },
  CGK: { iata: 'CGK', name: 'Soekarno-Hatta Airport', city: 'Jakarta', country: 'Indonesia', lat: -6.1256, lng: 106.6559 },
  DPS: { iata: 'DPS', name: 'Ngurah Rai Airport', city: 'Bali', country: 'Indonesia', lat: -8.7482, lng: 115.1672 },
  MNL: { iata: 'MNL', name: 'Ninoy Aquino Airport', city: 'Manila', country: 'Philippines', lat: 14.5086, lng: 121.0194 },
  SGN: { iata: 'SGN', name: 'Tan Son Nhat Airport', city: 'Ho Chi Minh City', country: 'Vietnam', lat: 10.8188, lng: 106.6519 },
  HAN: { iata: 'HAN', name: 'Noi Bai Airport', city: 'Hanoi', country: 'Vietnam', lat: 21.2212, lng: 105.8072 },
  PVG: { iata: 'PVG', name: 'Shanghai Pudong Airport', city: 'Shanghai', country: 'China', lat: 31.1443, lng: 121.8083 },
  SHA: { iata: 'SHA', name: 'Shanghai Hongqiao Airport', city: 'Shanghai', country: 'China', lat: 31.1979, lng: 121.3363 },
  PEK: { iata: 'PEK', name: 'Beijing Capital Airport', city: 'Beijing', country: 'China', lat: 40.0799, lng: 116.6031 },
  PKX: { iata: 'PKX', name: 'Beijing Daxing Airport', city: 'Beijing', country: 'China', lat: 39.5098, lng: 116.4105 },
  CAN: { iata: 'CAN', name: 'Guangzhou Baiyun Airport', city: 'Guangzhou', country: 'China', lat: 23.3924, lng: 113.2988 },
  SZX: { iata: 'SZX', name: 'Shenzhen Bao’an Airport', city: 'Shenzhen', country: 'China', lat: 22.6393, lng: 113.8107 },

  // Oceania, Middle East, Europe & North America
  SYD: { iata: 'SYD', name: 'Sydney Airport', city: 'Sydney', country: 'Australia', lat: -33.9399, lng: 151.1753 },
  MEL: { iata: 'MEL', name: 'Melbourne Airport', city: 'Melbourne', country: 'Australia', lat: -37.669, lng: 144.841 },
  BNE: { iata: 'BNE', name: 'Brisbane Airport', city: 'Brisbane', country: 'Australia', lat: -27.3842, lng: 153.1175 },
  PER: { iata: 'PER', name: 'Perth Airport', city: 'Perth', country: 'Australia', lat: -31.9403, lng: 115.9672 },
  AKL: { iata: 'AKL', name: 'Auckland Airport', city: 'Auckland', country: 'New Zealand', lat: -37.0082, lng: 174.785 },
  DXB: { iata: 'DXB', name: 'Dubai International Airport', city: 'Dubai', country: 'UAE', lat: 25.2532, lng: 55.3657 },
  DOH: { iata: 'DOH', name: 'Hamad International Airport', city: 'Doha', country: 'Qatar', lat: 25.2731, lng: 51.6081 },
  LHR: { iata: 'LHR', name: 'London Heathrow Airport', city: 'London', country: 'UK', lat: 51.47, lng: -0.4543 },
  CDG: { iata: 'CDG', name: 'Paris Charles de Gaulle', city: 'Paris', country: 'France', lat: 49.0097, lng: 2.5479 },
  FRA: { iata: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', country: 'Germany', lat: 50.0379, lng: 8.5622 },
  AMS: { iata: 'AMS', name: 'Amsterdam Schiphol', city: 'Amsterdam', country: 'Netherlands', lat: 52.3105, lng: 4.7683 },
  SFO: { iata: 'SFO', name: 'San Francisco International', city: 'San Francisco', country: 'USA', lat: 37.6213, lng: -122.379 },
  LAX: { iata: 'LAX', name: 'Los Angeles International', city: 'Los Angeles', country: 'USA', lat: 33.9416, lng: -118.4085 },
  SEA: { iata: 'SEA', name: 'Seattle-Tacoma International', city: 'Seattle', country: 'USA', lat: 47.4502, lng: -122.3088 },
  JFK: { iata: 'JFK', name: 'John F. Kennedy International', city: 'New York', country: 'USA', lat: 40.6413, lng: -73.7781 },
  EWR: { iata: 'EWR', name: 'Newark Liberty International', city: 'Newark', country: 'USA', lat: 40.6895, lng: -74.1745 },
  ORD: { iata: 'ORD', name: 'Chicago O’Hare International', city: 'Chicago', country: 'USA', lat: 41.9742, lng: -87.9073 },
  YVR: { iata: 'YVR', name: 'Vancouver International', city: 'Vancouver', country: 'Canada', lat: 49.1967, lng: -123.1815 },
  HNL: { iata: 'HNL', name: 'Daniel K. Inouye International', city: 'Honolulu', country: 'USA', lat: 21.3187, lng: -157.9225 },
}

export function getAirport(code: string | undefined): AirportInfo | null {
  if (!code) return null
  const clean = code.trim().toUpperCase()
  return AIRPORTS[clean] ?? null
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function computeFlightDistanceKm(
  from: [number, number],
  to: [number, number],
): number {
  const R = 6371
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(to[0] - from[0])
  const dLng = toRad(to[1] - from[1])
  const lat1 = toRad(from[0])
  const lat2 = toRad(to[0])
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c)
}

/**
 * Computes a smooth arched flight trajectory between two airports for Leaflet display.
 * Uses quadratic Bezier curvature perpendicular to the vector so regional and long-haul
 * flight legs visually arc cleanly above road routes.
 */
export function computeFlightArc(
  from: [number, number],
  to: [number, number],
  steps = 48,
): [number, number][] {
  const [lat1, lng1] = from
  let [lat2, lng2] = to

  // Unwrap trans-Pacific longitudes so the arc takes the shorter side
  if (Math.abs(lng2 - lng1) > 180) {
    lng2 = lng2 < lng1 ? lng2 + 360 : lng2 - 360
  }

  const dLat = lat2 - lat1
  const dLng = lng2 - lng1
  const distDeg = Math.hypot(dLat, dLng)

  // Arch slightly northward / outward for a classic aviation map look
  const midLat = (lat1 + lat2) / 2
  const midLng = (lng1 + lng2) / 2
  const curvature = Math.min(0.22, Math.max(0.12, distDeg * 0.008))

  // Choose normal vector that arches toward higher latitude (north in Northern Hemisphere)
  let nLat = -dLng
  let nLng = dLat
  if (nLat < 0) {
    nLat = -nLat
    nLng = -nLng
  }
  const normLen = Math.hypot(nLat, nLng) || 1
  const ctrlLat = midLat + (nLat / normLen) * distDeg * curvature
  const ctrlLng = midLng + (nLng / normLen) * distDeg * curvature

  const points: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const inv = 1 - t
    const lat = inv * inv * lat1 + 2 * inv * t * ctrlLat + t * t * lat2
    const lng = inv * inv * lng1 + 2 * inv * t * ctrlLng + t * t * lng2
    points.push([lat, lng])
  }
  return points
}

/**
 * Formats sequential flight legs like [SIN->HKG, HKG->HND] into "SIN → HKG → HND".
 */
export function formatConnectedFlightRoute(flights: DayFlight[]): string {
  const valid = flights.filter((f) => f.origin.trim() && f.destination.trim())
  if (valid.length === 0) return ''

  const chains: string[] = []
  let currentChain: string[] = []

  for (const f of valid) {
    const orig = f.origin.trim().toUpperCase()
    const dest = f.destination.trim().toUpperCase()
    if (currentChain.length === 0) {
      currentChain = [orig, dest]
    } else if (currentChain[currentChain.length - 1] === orig) {
      currentChain.push(dest)
    } else {
      chains.push(currentChain.join(' → '))
      currentChain = [orig, dest]
    }
  }
  if (currentChain.length > 0) {
    chains.push(currentChain.join(' → '))
  }
  return chains.join(' · ')
}
