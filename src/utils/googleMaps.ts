export const GOOGLE_MAPS_KEY_STORAGE = 'hokkaido2027_google_maps_api_key_v1'
const GOOGLE_MAPS_KEY_EVENT = 'hokkaido2027:gmaps-key-changed'

export function loadGoogleMapsApiKey(): string {
  try {
    return window.localStorage.getItem(GOOGLE_MAPS_KEY_STORAGE)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function saveGoogleMapsApiKey(key: string): void {
  try {
    const clean = key.trim()
    if (clean) {
      window.localStorage.setItem(GOOGLE_MAPS_KEY_STORAGE, clean)
    } else {
      window.localStorage.removeItem(GOOGLE_MAPS_KEY_STORAGE)
    }
    window.dispatchEvent(new CustomEvent(GOOGLE_MAPS_KEY_EVENT))
  } catch {
    // ignore storage errors
  }
}

export function clearGoogleMapsApiKey(): void {
  saveGoogleMapsApiKey('')
}

export function hasGoogleMapsApiKey(): boolean {
  return loadGoogleMapsApiKey().length > 10
}

export function subscribeGoogleMapsKeyChange(cb: () => void): () => void {
  window.addEventListener(GOOGLE_MAPS_KEY_EVENT, cb)
  return () => window.removeEventListener(GOOGLE_MAPS_KEY_EVENT, cb)
}

export interface GoogleAutocompletePrediction {
  placeId: string
  mainText: string
  secondaryText: string
  fullText: string
  types: string[]
}

export interface GoogleTextSearchPlace {
  placeId: string
  name: string
  formattedAddress: string
  lat: number
  lng: number
  category: string
  types: string[]
}

export interface GoogleLocationMatch {
  placeId: string
  name: string
  subtitle: string
  fullLabel: string
  lat: number
  lng: number
  category: string
  /** True when coordinates are already resolved (from Text Search), avoiding an extra Place Details round-trip */
  hasCoordinates: boolean
}

export interface GooglePlaceDetails {
  placeId: string
  name: string
  formattedAddress: string
  lat: number
  lng: number
  category: string
  city: string
  admin: string
  country: string
}

export interface ParsedGoogleMapsInput {
  kind: 'resolved' | 'short-link' | 'search-query'
  name?: string
  lat?: number
  lng?: number
  shortUrl?: string
  /** True when a full Google Maps URL had no inline coordinates and fell back to name search */
  missingCoordsUrl?: boolean
}

const HAS_CJK_RE = /[\u3040-\u30ff\u3400-\u9fff]/
const SHORT_GMAPS_URL_RE =
  /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|share\.google)\/\S+/i
const FULL_GMAPS_URL_START_RE =
  /(?:https?:\/\/)?(?:www\.|m\.)?(?:google\.[^/\s]+\/maps|maps\.google\.[^/\s]+)/i

const HOKKAIDO_VIEWPORT = {
  low: { latitude: 41.3, longitude: 139.3 },
  high: { latitude: 45.6, longitude: 145.9 },
}

function decodeUrlPlacePart(raw: string): string {
  const spaced = raw.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(spaced).trim()
  } catch {
    return spaced.trim()
  }
}

/**
 * Extracts place name & exact coordinates from a pasted Google Maps URL,
 * mobile Share snippet, or "lat, lng" string with zero API key needed.
 */
export function parseGoogleMapsUrlOrCoords(
  raw: string,
): ParsedGoogleMapsInput | null {
  const text = raw.trim()
  if (!text) return null

  // Direct "lat, lng" coordinates (e.g. "41.9195, 140.6632" or "(42.78086, 140.73113)")
  const coordOnly = text.match(
    /^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/,
  )
  if (coordOnly) {
    const lat = Number.parseFloat(coordOnly[1])
    const lng = Number.parseFloat(coordOnly[2])
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        kind: 'resolved',
        lat: Math.round(lat * 100000) / 100000,
        lng: Math.round(lng * 100000) / 100000,
      }
    }
  }

  // Short share link (maps.app.goo.gl, goo.gl/maps, share.google) — standalone or inside a mobile Share snippet
  const shortMatch = text.match(SHORT_GMAPS_URL_RE)
  if (shortMatch) {
    const shortUrl = shortMatch[0]
    const remainingText = text
      .replace(SHORT_GMAPS_URL_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    // Mobile Google Maps Share copies "<English Name> <Local Name> https://maps.app.goo.gl/..."
    if (remainingText.length >= 2) {
      return {
        kind: 'search-query',
        name: remainingText,
        shortUrl,
      }
    }
    return { kind: 'short-link', shortUrl }
  }

  // Locate full Google Maps URL without truncating at spaces inside decoded place names
  // (e.g. Chrome address bar copies ".../maps/place/ニセコ 第二有島だちょう牧場/@42.7808564,140.7311267,...")
  const urlStartMatch = FULL_GMAPS_URL_START_RE.exec(text)
  if (!urlStartMatch) {
    return null
  }
  const urlStartIdx = urlStartMatch.index
  const prefixText = text
    .slice(0, urlStartIdx)
    .replace(/[\s,，:：-]+$/g, '')
    .trim()
  const afterStart = text.slice(urlStartIdx)
  const lineEndIdx = afterStart.search(/[\r\n]/)
  const urlText = (
    lineEndIdx >= 0 ? afterStart.slice(0, lineEndIdx) : afterStart
  ).trim()

  // Extract place name from /maps/place/<Place+Name>/ or ?q=<Place+Name>
  let name: string | undefined
  const placeMatch = urlText.match(/\/maps\/place\/([^/@?]+)/i)
  if (placeMatch?.[1]) {
    const decoded = decodeUrlPlacePart(placeMatch[1])
    if (
      decoded &&
      !/^-?\d{1,2}\.\d+\s*,\s*\+?-?\d{1,3}\.\d+$/.test(decoded)
    ) {
      name = decoded
    }
  } else {
    const queryParamMatch = urlText.match(/[?&](?:q|query)=([^&]+)/i)
    if (queryParamMatch?.[1]) {
      const decoded = decodeUrlPlacePart(queryParamMatch[1])
      if (
        decoded &&
        !/^-?\d{1,2}\.\d+\s*,\s*\+?-?\d{1,3}\.\d+$/.test(decoded)
      ) {
        name = decoded
      }
    }
  }
  if (!name && prefixText.length >= 2) {
    name = prefixText
  }

  // Normalize percent-encoded coordinate delimiters (%21 -> !, %2C -> ,) before matching
  const coordScanText = urlText
    .replace(/%21/gi, '!')
    .replace(/%2c/gi, ',')
    .replace(/%20/gi, ' ')

  // Prefer exact pin coordinates (!3d<lat>!4d<lng>) over viewport center (@<lat>,<lng>)
  let lat: number | undefined
  let lng: number | undefined

  const pinMatches = Array.from(
    coordScanText.matchAll(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/g),
  )
  const lastPin = pinMatches[pinMatches.length - 1]
  if (lastPin) {
    lat = Number.parseFloat(lastPin[1])
    lng = Number.parseFloat(lastPin[2])
  }

  if (lat === undefined || lng === undefined) {
    const atMatch = coordScanText.match(
      /@(-?\d{1,2}\.\d+)\s*,\s*\+?(-?\d{1,3}\.\d+)/,
    )
    if (atMatch) {
      lat = Number.parseFloat(atMatch[1])
      lng = Number.parseFloat(atMatch[2])
    }
  }

  if (lat === undefined || lng === undefined) {
    const pathCoordMatch = coordScanText.match(
      /\/maps\/(?:place|search)\/(-?\d{1,2}\.\d+)\s*,\s*\+?(-?\d{1,3}\.\d+)/i,
    )
    if (pathCoordMatch) {
      lat = Number.parseFloat(pathCoordMatch[1])
      lng = Number.parseFloat(pathCoordMatch[2])
    }
  }

  if (lat === undefined || lng === undefined) {
    const qMatch = coordScanText.match(
      /[?&](?:q|query|ll|sll|center|destination|daddr)=(-?\d{1,2}\.\d+)\s*,\s*\+?(-?\d{1,3}\.\d+)/i,
    )
    if (qMatch) {
      lat = Number.parseFloat(qMatch[1])
      lng = Number.parseFloat(qMatch[2])
    }
  }

  if (
    lat !== undefined &&
    lng !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return {
      kind: 'resolved',
      name,
      lat: Math.round(lat * 100000) / 100000,
      lng: Math.round(lng * 100000) / 100000,
    }
  }

  // Redirected Google Maps /maps/place/<Name+Address>/data=... URL without inline coords
  if (name && name.length >= 2) {
    return {
      kind: 'search-query',
      name,
      missingCoordsUrl: true,
    }
  }

  return null
}

const placesDetailsCache = new Map<string, GooglePlaceDetails>()

function mapGooglePrimaryType(types: string[]): string {
  const set = new Set(types.map((t) => t.toLowerCase()))
  if (set.has('airport')) return 'Airport'
  if (
    set.has('train_station') ||
    set.has('transit_station') ||
    set.has('subway_station')
  ) {
    return 'Station'
  }
  if (set.has('rest_stop') || set.has('truck_stop')) {
    return 'Road Station'
  }
  if (set.has('lodging') || set.has('hotel') || set.has('resort_hotel')) {
    return 'Hotel'
  }
  if (
    set.has('restaurant') ||
    set.has('cafe') ||
    set.has('bakery') ||
    set.has('food')
  ) {
    return 'Dining'
  }
  if (set.has('park') || set.has('national_park')) return 'Park'
  if (set.has('tourist_attraction') || set.has('museum')) return 'Attraction'
  if (set.has('locality') || set.has('administrative_area_level_1')) {
    return 'City'
  }
  if (set.has('shopping_mall') || set.has('store') || set.has('market')) {
    return 'Shop'
  }
  return 'Place'
}

function buildGoogleLocationBias(
  biasCoords?: { lat: number; lng: number } | null,
  regionCode?: string | null,
): Record<string, unknown> | undefined {
  if (biasCoords) {
    return {
      circle: {
        center: {
          latitude: biasCoords.lat,
          longitude: biasCoords.lng,
        },
        radius: 50000,
      },
    }
  }
  // Avoid falling back to the user's home IP country when editing a Japan/Hokkaido day
  if (regionCode?.toLowerCase() === 'jp') {
    return {
      rectangle: HOKKAIDO_VIEWPORT,
    }
  }
  return undefined
}

/**
 * Official Google Maps Places API (New) Autocomplete.
 * Requires Places API (New) enabled on the user's Google Cloud API key.
 */
export async function googlePlacesAutocomplete(
  input: string,
  options: {
    apiKey?: string
    biasCoords?: { lat: number; lng: number } | null
    regionCode?: string | null
    citiesOnly?: boolean
    signal?: AbortSignal
  } = {},
): Promise<GoogleAutocompletePrediction[] | null> {
  const apiKey = options.apiKey ?? loadGoogleMapsApiKey()
  if (!apiKey || !input.trim()) return null

  const body: Record<string, unknown> = {
    input: input.trim(),
  }

  if (options.citiesOnly) {
    body.includedPrimaryTypes = ['(cities)']
  }

  if (options.regionCode) {
    body.regionCode = options.regionCode.toLowerCase()
  }

  const locationBias = buildGoogleLocationBias(
    options.biasCoords,
    options.citiesOnly ? null : options.regionCode,
  )
  if (locationBias) {
    body.locationBias = locationBias
  }

  try {
    const res = await fetch(
      'https://places.googleapis.com/v1/places:autocomplete',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify(body),
        signal: options.signal,
      },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      suggestions?: {
        placePrediction?: {
          placeId?: string
          text?: { text?: string }
          structuredFormat?: {
            mainText?: { text?: string }
            secondaryText?: { text?: string }
          }
          types?: string[]
        }
      }[]
    }

    const predictions: GoogleAutocompletePrediction[] = []
    for (const s of data.suggestions ?? []) {
      const p = s.placePrediction
      if (!p?.placeId) continue
      const fullText = p.text?.text?.trim() ?? ''
      const mainText =
        p.structuredFormat?.mainText?.text?.trim() ||
        fullText.split(',')[0]?.trim() ||
        fullText
      const secondaryText =
        p.structuredFormat?.secondaryText?.text?.trim() ||
        fullText.split(',').slice(1).join(',').trim()

      predictions.push({
        placeId: p.placeId,
        mainText,
        secondaryText,
        fullText: fullText || [mainText, secondaryText].filter(Boolean).join(', '),
        types: p.types ?? [],
      })
    }
    return predictions
  } catch {
    return null
  }
}

/**
 * Official Google Maps Places API (New) Text Search.
 * Uses the exact same full place search engine as Google Maps (finds translated POIs,
 * roadside stations, quoted names, rural shops, and Japanese/English names that
 * places:autocomplete can miss or drop from its 5-result prefix cap).
 */
export async function googlePlacesTextSearch(
  input: string,
  options: {
    apiKey?: string
    biasCoords?: { lat: number; lng: number } | null
    regionCode?: string | null
    pageSize?: number
    signal?: AbortSignal
  } = {},
): Promise<GoogleTextSearchPlace[] | null> {
  const apiKey = options.apiKey ?? loadGoogleMapsApiKey()
  const query = input.trim()
  if (!apiKey || !query) return null

  const body: Record<string, unknown> = {
    textQuery: query,
    pageSize: options.pageSize ?? 8,
  }

  if (options.regionCode) {
    body.regionCode = options.regionCode.toLowerCase()
  }

  const locationBias = buildGoogleLocationBias(
    options.biasCoords,
    options.regionCode,
  )
  if (locationBias) {
    body.locationBias = locationBias
  }

  try {
    const res = await fetch(
      'https://places.googleapis.com/v1/places:searchText',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName,places.types',
        },
        body: JSON.stringify(body),
        signal: options.signal,
      },
    )
    if (!res.ok) return null

    const data = (await res.json()) as {
      places?: {
        id?: string
        displayName?: { text?: string }
        formattedAddress?: string
        location?: { latitude?: number; longitude?: number }
        primaryTypeDisplayName?: { text?: string }
        types?: string[]
      }[]
    }

    const places: GoogleTextSearchPlace[] = []
    for (const p of data.places ?? []) {
      const placeId = p.id?.trim()
      const name = p.displayName?.text?.trim()
      const lat = p.location?.latitude
      const lng = p.location?.longitude
      if (!placeId || !name || typeof lat !== 'number' || typeof lng !== 'number') {
        continue
      }
      places.push({
        placeId,
        name,
        formattedAddress: p.formattedAddress?.trim() || '',
        lat: Math.round(lat * 100000) / 100000,
        lng: Math.round(lng * 100000) / 100000,
        category:
          p.primaryTypeDisplayName?.text?.trim() ||
          mapGooglePrimaryType(p.types ?? []),
        types: p.types ?? [],
      })
    }
    return places
  } catch {
    return null
  }
}

/**
 * Combined Google Maps location search running Places Autocomplete (prefix matching)
 * and Places Text Search (full Google Maps database) in parallel, deduplicated by placeId.
 */
export async function googleSearchPlaces(
  input: string,
  options: {
    apiKey?: string
    biasCoords?: { lat: number; lng: number } | null
    regionCode?: string | null
    signal?: AbortSignal
  } = {},
): Promise<GoogleLocationMatch[] | null> {
  const apiKey = options.apiKey ?? loadGoogleMapsApiKey()
  const trimmed = input.trim()
  if (!apiKey || !trimmed) return null

  const isCjk = HAS_CJK_RE.test(trimmed)
  const shouldRunTextSearch = trimmed.length >= 3 || (isCjk && trimmed.length >= 2)

  const [autoRes, textRes] = await Promise.all([
    googlePlacesAutocomplete(trimmed, options),
    shouldRunTextSearch
      ? googlePlacesTextSearch(trimmed, options)
      : Promise.resolve<GoogleTextSearchPlace[] | null>([]),
  ])

  if (autoRes === null && textRes === null) {
    return null
  }

  const autoPreds = autoRes ?? []
  const textPlaces = textRes ?? []

  if (autoPreds.length === 0 && textPlaces.length === 0) {
    return []
  }

  const textById = new Map<string, GoogleTextSearchPlace>()
  for (const p of textPlaces) {
    textById.set(p.placeId, p)
  }
  const autoIds = new Set(autoPreds.map((p) => p.placeId))

  const fromText = (p: GoogleTextSearchPlace): GoogleLocationMatch => {
    const subtitle = p.formattedAddress
    const fullLabel =
      subtitle && !subtitle.toLowerCase().startsWith(p.name.toLowerCase())
        ? `${p.name}, ${subtitle}`
        : subtitle || p.name
    return {
      placeId: p.placeId,
      name: p.name,
      subtitle,
      fullLabel,
      lat: p.lat,
      lng: p.lng,
      category: p.category,
      hasCoordinates: true,
    }
  }

  const fromAuto = (p: GoogleAutocompletePrediction): GoogleLocationMatch => {
    const upgraded = textById.get(p.placeId)
    if (upgraded) return fromText(upgraded)
    return {
      placeId: p.placeId,
      name: p.mainText,
      subtitle: p.secondaryText,
      fullLabel: p.fullText,
      lat: 0,
      lng: 0,
      category: mapGooglePrimaryType(p.types),
      hasCoordinates: false,
    }
  }

  const seen = new Set<string>()
  const merged: GoogleLocationMatch[] = []
  const pushUnique = (item: GoogleLocationMatch) => {
    if (seen.has(item.placeId)) return
    seen.add(item.placeId)
    merged.push(item)
  }

  // 1. Consensus matches (found by both Text Search & Autocomplete) first
  for (const p of textPlaces) {
    if (autoIds.has(p.placeId)) {
      pushUnique(fromText(p))
    }
  }

  const remainingText = textPlaces
    .filter((p) => !seen.has(p.placeId))
    .map(fromText)
  const remainingAuto = autoPreds
    .filter((p) => !seen.has(p.placeId))
    .map(fromAuto)

  // Multi-word, CJK, or quoted queries favor full Google Maps Text Search relevance;
  // short single-word Latin prefixes interleave Autocomplete & Text Search.
  const isDetailedQuery =
    isCjk ||
    /\s/.test(trimmed) ||
    /["'「」『』“”‘’]/.test(trimmed) ||
    autoPreds.length === 0

  if (isDetailedQuery) {
    for (const item of remainingText) pushUnique(item)
    for (const item of remainingAuto) pushUnique(item)
  } else {
    const maxLen = Math.max(remainingAuto.length, remainingText.length)
    for (let i = 0; i < maxLen; i += 1) {
      if (remainingAuto[i]) pushUnique(remainingAuto[i])
      if (remainingText[i]) pushUnique(remainingText[i])
    }
  }

  return merged.slice(0, 8)
}

/**
 * Official Google Maps Places API (New) Place Details — resolves coordinates & address for a placeId.
 */
export async function googlePlaceDetails(
  placeId: string,
  apiKeyOverride?: string,
): Promise<GooglePlaceDetails | null> {
  const apiKey = apiKeyOverride ?? loadGoogleMapsApiKey()
  if (!apiKey || !placeId) return null

  const cached = placesDetailsCache.get(placeId)
  if (cached) return cached

  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'id,displayName,formattedAddress,location,primaryTypeDisplayName,types,addressComponents',
        },
      },
    )
    if (!res.ok) return null

    const data = (await res.json()) as {
      id?: string
      displayName?: { text?: string }
      formattedAddress?: string
      location?: { latitude?: number; longitude?: number }
      primaryTypeDisplayName?: { text?: string }
      types?: string[]
      addressComponents?: {
        longText?: string
        types?: string[]
      }[]
    }

    const lat = data.location?.latitude
    const lng = data.location?.longitude
    if (typeof lat !== 'number' || typeof lng !== 'number') return null

    const comps = data.addressComponents ?? []
    const findComp = (type: string) =>
      comps.find((c) => c.types?.includes(type))?.longText ?? ''

    const city =
      findComp('locality') ||
      findComp('administrative_area_level_2') ||
      data.displayName?.text ||
      ''
    const admin = findComp('administrative_area_level_1').replace(
      /\s+Prefecture$/i,
      '',
    )
    const country = findComp('country')

    const details: GooglePlaceDetails = {
      placeId,
      name: data.displayName?.text?.trim() || city,
      formattedAddress: data.formattedAddress?.trim() || '',
      lat: Math.round(lat * 10000) / 10000,
      lng: Math.round(lng * 10000) / 10000,
      category:
        data.primaryTypeDisplayName?.text?.trim() ||
        mapGooglePrimaryType(data.types ?? []),
      city,
      admin,
      country,
    }
    placesDetailsCache.set(placeId, details)
    return details
  } catch {
    return null
  }
}

export interface GoogleRouteResult {
  durationSec: number
  distanceKm: number
  transitService?: string
  coordinates?: [number, number][]
}

/**
 * Decodes a Google Encoded Polyline string into [lat, lng] coordinate tuples.
 */
export function decodeGooglePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = []
  let index = 0
  let lat = 0
  let lng = 0

  while (index < encoded.length) {
    let shift = 0
    let result = 0
    let byte: number
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20 && index < encoded.length)
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1
    lat += dLat

    if (index >= encoded.length) break

    shift = 0
    result = 0
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20 && index < encoded.length)
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1
    lng += dLng

    points.push([lat / 1e5, lng / 1e5])
  }

  return points
}

/**
 * Next daytime departure in JST (09:00 JST tomorrow) so Google Transit API always finds
 * daytime Shinkansen / JR trains even when planning late at night.
 */
function getNextDaytimeJstIso(): string {
  const now = new Date()
  const jstOffsetMs = 9 * 3600 * 1000
  const jstNow = new Date(now.getTime() + jstOffsetMs)
  const y = jstNow.getUTCFullYear()
  const m = jstNow.getUTCMonth()
  const d = jstNow.getUTCDate() + 1
  const targetUtcMs = Date.UTC(y, m, d, 9, 0, 0) - jstOffsetMs
  return new Date(targetUtcMs).toISOString()
}

function parseGoogleDurationSeconds(dur?: string): number | null {
  if (!dur) return null
  const match = dur.match(/^(\d+(?:\.\d+)?)s$/)
  return match ? Number.parseFloat(match[1]) : null
}

/**
 * Official Google Maps Routes API (computeRoutes) for Train (TRANSIT), Bus (TRANSIT), Car (DRIVE), or Walk (WALK).
 * Picks the fastest route when alternatives are returned, extracts train line names, and decodes the route polyline.
 */
export async function googleComputeRoute(
  from: { lat: number; lng: number; placeId?: string },
  to: { lat: number; lng: number; placeId?: string },
  mode: 'train' | 'drive' | 'walk' | 'bus',
  apiKeyOverride?: string,
): Promise<GoogleRouteResult | null> {
  const apiKey = apiKeyOverride ?? loadGoogleMapsApiKey()
  if (!apiKey) return null

  const buildWaypoint = (
    pt: { lat: number; lng: number; placeId?: string },
    usePlaceId: boolean,
  ) =>
    usePlaceId && pt.placeId?.trim()
      ? { placeId: pt.placeId.trim() }
      : { location: { latLng: { latitude: pt.lat, longitude: pt.lng } } }

  const callRoutes = async (
    restrictRailOnly: boolean,
    usePlaceIds: boolean,
  ): Promise<GoogleRouteResult | null> => {
    const travelMode =
      mode === 'train' || mode === 'bus'
        ? 'TRANSIT'
        : mode === 'drive'
          ? 'DRIVE'
          : 'WALK'

    const body: Record<string, unknown> = {
      origin: buildWaypoint(from, usePlaceIds),
      destination: buildWaypoint(to, usePlaceIds),
      travelMode,
      computeAlternativeRoutes: mode === 'train',
      languageCode: 'en',
    }

    if (mode === 'train' || mode === 'bus') {
      body.departureTime = getNextDaytimeJstIso()
      body.transitPreferences = restrictRailOnly
        ? {
            allowedTravelModes: ['TRAIN', 'SUBWAY', 'RAIL'],
            routingPreference: 'FEWER_TRANSFERS',
          }
        : {
            routingPreference: 'FEWER_TRANSFERS',
          }
    }

    const res = await fetch(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.transitDetails,routes.legs.steps.polyline.encodedPolyline',
        },
        body: JSON.stringify(body),
      },
    )

    if (!res.ok) return null
    const data = (await res.json()) as {
      routes?: {
        duration?: string
        distanceMeters?: number
        polyline?: {
          encodedPolyline?: string
        }
        legs?: {
          steps?: {
            polyline?: {
              encodedPolyline?: string
            }
            transitDetails?: {
              transitLine?: {
                name?: string
                nameShort?: string
              }
            }
          }[]
        }[]
      }[]
    }

    const routes = data.routes ?? []
    if (routes.length === 0) return null

    // Pick the fastest available route
    let bestRoute = routes[0]
    let bestSec = parseGoogleDurationSeconds(bestRoute.duration) ?? Infinity
    for (const r of routes.slice(1)) {
      const sec = parseGoogleDurationSeconds(r.duration)
      if (sec !== null && sec < bestSec) {
        bestSec = sec
        bestRoute = r
      }
    }
    if (!Number.isFinite(bestSec)) return null

    const rawKm =
      typeof bestRoute.distanceMeters === 'number'
        ? bestRoute.distanceMeters / 1000
        : 0
    const distanceKm =
      rawKm < 1 ? Math.round(rawKm * 100) / 100 : Math.round(rawKm * 10) / 10

    let coordinates: [number, number][] | undefined
    if (bestRoute.polyline?.encodedPolyline) {
      const decoded = decodeGooglePolyline(bestRoute.polyline.encodedPolyline)
      if (decoded.length >= 2) {
        coordinates = decoded
      }
    } else if (bestRoute.legs?.length) {
      const stitched: [number, number][] = []
      for (const leg of bestRoute.legs) {
        for (const step of leg.steps ?? []) {
          const enc = step.polyline?.encodedPolyline
          if (!enc) continue
          const pts = decodeGooglePolyline(enc)
          for (const pt of pts) {
            const last = stitched[stitched.length - 1]
            if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
              stitched.push(pt)
            }
          }
        }
      }
      if (stitched.length >= 2) {
        coordinates = stitched
      }
    }

    let transitService: string | undefined
    if (mode === 'train' || mode === 'bus') {
      const lines: string[] = []
      for (const leg of bestRoute.legs ?? []) {
        for (const step of leg.steps ?? []) {
          const tl = step.transitDetails?.transitLine
          const label = tl?.name || tl?.nameShort
          if (label && !lines.includes(label)) {
            lines.push(label)
          }
        }
      }
      if (lines.length > 0) {
        transitService = lines.slice(0, 2).join(' + ')
      }
    }

    return {
      durationSec: bestSec,
      distanceKm,
      transitService,
      coordinates,
    }
  }

  try {
    const hasPlaceIds = Boolean(from.placeId?.trim() || to.placeId?.trim())
    const primary = await callRoutes(mode === 'train', hasPlaceIds)
    if (primary) return primary
    if (hasPlaceIds) {
      const coordRetry = await callRoutes(mode === 'train', false)
      if (coordRetry) return coordRetry
    }
    if (mode === 'train') {
      // Retry without rail-only filter if rural route requires bus + train
      return await callRoutes(false, false)
    }
    return null
  } catch {
    return null
  }
}

export interface GoogleMapsKeyTestResult {
  placesOk: boolean
  routesOk: boolean
  message: string
}

interface GoogleErrorBody {
  error?: {
    code?: number
    status?: string
    message?: string
    details?: {
      reason?: string
      metadata?: Record<string, string>
    }[]
  }
}

async function parseGoogleErrorSummary(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as GoogleErrorBody
    const err = data.error
    const rawMsg = err?.message?.trim() || ''
    const reason =
      err?.details?.find((d) => typeof d.reason === 'string')?.reason ?? ''
    const lower = `${reason} ${rawMsg}`.toLowerCase()

    if (lower.includes('billing_disabled') || lower.includes('billing')) {
      return 'Billing is not enabled on this Google Cloud project — link a billing account in Google Cloud Console → Billing (personal usage still stays within the free monthly tier).'
    }
    if (
      lower.includes('http_referrer_blocked') ||
      lower.includes('referer') ||
      lower.includes('referrer')
    ) {
      const origin =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : 'your domain'
      return `HTTP referrer blocked (${origin}) — add both ${origin} and ${origin}/* under Website restrictions in Google Cloud Console and click Save.`
    }
    if (
      lower.includes('api_key_invalid') ||
      lower.includes('api key not valid')
    ) {
      return 'Invalid API key — make sure you copied the full 39-character key with no missing characters or spaces.'
    }
    if (rawMsg) {
      return `${err?.status ? `${err.status}: ` : ''}${rawMsg}`
    }
    return `HTTP ${res.status}`
  } catch {
    return `HTTP ${res.status}`
  }
}

async function probePlacesApi(
  apiKey: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(
      'https://places.googleapis.com/v1/places:autocomplete',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify({ input: 'Hakodate' }),
      },
    )
    if (!res.ok) {
      return { ok: false, error: await parseGoogleErrorSummary(res) }
    }
    const data = (await res.json()) as { suggestions?: unknown[] }
    if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
      return { ok: true }
    }
    return { ok: false, error: 'Places API returned no results.' }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    }
  }
}

async function probeRoutesApi(
  apiKey: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: 35.6812, longitude: 139.7671 } } },
          destination: { location: { latLng: { latitude: 35.6595, longitude: 139.7004 } } },
          travelMode: 'DRIVE',
          languageCode: 'en',
        }),
      },
    )
    if (!res.ok) {
      return { ok: false, error: await parseGoogleErrorSummary(res) }
    }
    const data = (await res.json()) as { routes?: unknown[] }
    if (Array.isArray(data.routes) && data.routes.length > 0) {
      return { ok: true }
    }
    return { ok: false, error: 'Routes API returned no routes.' }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    }
  }
}

export async function testGoogleMapsApiKey(
  apiKey: string,
): Promise<GoogleMapsKeyTestResult> {
  const clean = apiKey.trim()
  if (!clean) {
    return {
      placesOk: false,
      routesOk: false,
      message: 'Please paste a Google Maps API key first.',
    }
  }

  const [placesProbe, routesProbe] = await Promise.all([
    probePlacesApi(clean),
    probeRoutesApi(clean),
  ])

  const placesOk = placesProbe.ok
  const routesOk = routesProbe.ok

  if (placesOk && routesOk) {
    return {
      placesOk: true,
      routesOk: true,
      message:
        'Connected! Both Places API (New) and Routes API are active for location search and transit timing.',
    }
  }
  if (placesOk && !routesOk) {
    return {
      placesOk: true,
      routesOk: false,
      message: `Places API (New) works, but Routes API failed: ${routesProbe.error ?? 'Enable "Routes API" in Google Cloud Console.'}`,
    }
  }
  if (!placesOk && routesOk) {
    return {
      placesOk: false,
      routesOk: true,
      message: `Routes API works, but Places API (New) failed: ${placesProbe.error ?? 'Enable "Places API (New)" in Google Cloud Console.'}`,
    }
  }

  const sharedReason =
    placesProbe.error && placesProbe.error === routesProbe.error
      ? placesProbe.error
      : [
          placesProbe.error ? `Places API: ${placesProbe.error}` : null,
          routesProbe.error ? `Routes API: ${routesProbe.error}` : null,
        ]
          .filter(Boolean)
          .join(' · ')

  return {
    placesOk: false,
    routesOk: false,
    message: sharedReason
      ? `Key rejected — ${sharedReason}`
      : 'Key rejected. Make sure billing is enabled, both "Places API (New)" and "Routes API" are enabled, and your domain is allowed under HTTP referrers.',
  }
}

export interface GooglePlacePhoto {
  name: string
  widthPx: number
  heightPx: number
  photoUri: string
  authorName?: string
  authorUri?: string
  sourcePlaceName?: string
  isLandscape: boolean
}

export interface GooglePlacePhotosResult {
  placeId: string
  placeName?: string
  photos: GooglePlacePhoto[]
  hasMore?: boolean
  error?: string
}

const placePhotosCache = new Map<string, GooglePlacePhotosResult>()

function scorePlacePhotoForBanner(widthPx: number, heightPx: number): number {
  if (!widthPx || !heightPx) return 0
  const ratio = widthPx / heightPx
  let score = 0
  // Strongly prefer landscape photos suited for 16:9 header banners
  if (ratio >= 1.25 && ratio <= 2.2) {
    score += 100 - Math.abs(ratio - 1.6) * 20
  } else if (ratio > 1.0) {
    score += 55
  } else {
    score += 15
  }
  // Prefer crisp high-resolution originals
  if (widthPx >= 1200) score += 25
  else if (widthPx >= 800) score += 15
  else if (widthPx >= 500) score += 5
  return score
}

async function resolveGooglePhotoMediaUri(
  photoName: string,
  apiKey: string,
  maxWidthPx: number,
  signal?: AbortSignal,
): Promise<string | null> {
  try {
    const url = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
      },
      signal,
    })
    if (!res.ok) return null
    const data = (await res.json()) as { photoUri?: string }
    return data.photoUri?.trim() || null
  } catch {
    return null
  }
}

/**
 * Crawls official Google Maps photos for a stop using Places API (New).
 * Automatically resolves missing placeIds using Text Search biased to the stop's coordinates,
 * ranks landscape photos first for header banners, and resolves each photo's media URI.
 */
export async function googleFetchPlacePhotos(
  target: {
    placeId?: string
    title: string
    japaneseName?: string
    location?: string
    lat?: number
    lng?: number
  },
  options: {
    apiKey?: string
    maxPhotos?: number
    maxWidthPx?: number
    forceRefresh?: boolean
    signal?: AbortSignal
  } = {},
): Promise<GooglePlacePhotosResult> {
  const apiKey = (options.apiKey ?? loadGoogleMapsApiKey()).trim()
  if (!apiKey) {
    return {
      placeId: target.placeId ?? '',
      photos: [],
      error:
        'Add your Google Maps API key in Publish & Sync first to crawl Google Maps photos.',
    }
  }

  let resolvedPlaceId = target.placeId?.trim() || ''
  let resolvedPlaceName = target.title.trim()

  // Resolve placeId via Text Search if the stop doesn't have one yet
  if (!resolvedPlaceId) {
    const biasCoords =
      typeof target.lat === 'number' &&
      typeof target.lng === 'number' &&
      Number.isFinite(target.lat) &&
      Number.isFinite(target.lng) &&
      (target.lat !== 0 || target.lng !== 0)
        ? { lat: target.lat, lng: target.lng }
        : null

    const candidateQueries = [
      target.japaneseName?.trim(),
      target.title.replace(/\([^)]*\)/g, '').trim(),
      target.location?.trim(),
    ].filter((q): q is string => Boolean(q && q.length >= 2))

    for (const q of candidateQueries) {
      const results = await googlePlacesTextSearch(q, {
        apiKey,
        biasCoords,
        regionCode: 'jp',
        pageSize: 3,
        signal: options.signal,
      })
      if (results && results.length > 0) {
        resolvedPlaceId = results[0].placeId
        resolvedPlaceName = results[0].name || resolvedPlaceName
        break
      }
    }
  }

  if (!resolvedPlaceId) {
    return {
      placeId: '',
      photos: [],
      error: `Could not find a Google Maps Place ID for "${target.title}". Try selecting the location from the autocomplete dropdown first.`,
    }
  }

  if (!options.forceRefresh) {
    const cached = placePhotosCache.get(resolvedPlaceId)
    if (cached) return cached
  }

  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(resolvedPlaceId)}`,
      {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'id,displayName,photos',
        },
        signal: options.signal,
      },
    )

    if (!res.ok) {
      const errMsg = await parseGoogleErrorSummary(res)
      return {
        placeId: resolvedPlaceId,
        placeName: resolvedPlaceName,
        photos: [],
        error: `Google Places Photos error: ${errMsg}`,
      }
    }

    const data = (await res.json()) as {
      displayName?: { text?: string }
      photos?: {
        name?: string
        widthPx?: number
        heightPx?: number
        authorAttributions?: {
          displayName?: string
          uri?: string
        }[]
      }[]
    }

    const placeName = data.displayName?.text?.trim() || resolvedPlaceName
    const rawPhotos = (data.photos ?? []).filter(
      (p): p is NonNullable<typeof p> & { name: string } =>
        Boolean(p?.name && p.name.trim()),
    )

    if (rawPhotos.length === 0) {
      return {
        placeId: resolvedPlaceId,
        placeName,
        photos: [],
        error: `Google Maps has no public photos listed for "${placeName}".`,
      }
    }

    const maxPhotos = options.maxPhotos ?? 10
    const maxWidthPx = options.maxWidthPx ?? 1200

    const ranked = [...rawPhotos]
      .sort(
        (a, b) =>
          scorePlacePhotoForBanner(b.widthPx ?? 0, b.heightPx ?? 0) -
          scorePlacePhotoForBanner(a.widthPx ?? 0, a.heightPx ?? 0),
      )
      .slice(0, maxPhotos)

    const resolvedUris = await Promise.all(
      ranked.map((p) =>
        resolveGooglePhotoMediaUri(p.name, apiKey, maxWidthPx, options.signal),
      ),
    )

    const photos: GooglePlacePhoto[] = []
    ranked.forEach((p, idx) => {
      const photoUri = resolvedUris[idx]
      if (!photoUri) return
      const widthPx = p.widthPx ?? 0
      const heightPx = p.heightPx ?? 0
      const attr = p.authorAttributions?.[0]
      photos.push({
        name: p.name,
        widthPx,
        heightPx,
        photoUri,
        authorName: attr?.displayName?.trim() || undefined,
        authorUri: attr?.uri?.trim() || undefined,
        isLandscape: widthPx >= heightPx,
      })
    })

    const result: GooglePlacePhotosResult = {
      placeId: resolvedPlaceId,
      placeName,
      photos,
      ...(photos.length === 0
        ? { error: 'Could not load photo URLs from Google Places.' }
        : {}),
    }

    if (photos.length > 0) {
      placePhotosCache.set(resolvedPlaceId, result)
    }
    return result
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        placeId: resolvedPlaceId,
        placeName: resolvedPlaceName,
        photos: [],
      }
    }
    return {
      placeId: resolvedPlaceId,
      placeName: resolvedPlaceName,
      photos: [],
      error:
        err instanceof Error
          ? err.message
          : 'Failed to load photos from Google Maps.',
    }
  }
}

interface RawPlacePhotoCandidate {
  name: string
  widthPx: number
  heightPx: number
  authorName?: string
  authorUri?: string
  sourcePlaceName?: string
}

interface ExtraPhotoPoolState {
  candidates: RawPlacePhotoCandidate[]
  fetchedTextSearch: boolean
  fetchedNearby: boolean
}

const extraPhotoPoolCache = new Map<string, ExtraPhotoPoolState>()

interface PlacesSearchWithPhotosResponse {
  places?: {
    id?: string
    displayName?: { text?: string }
    photos?: {
      name?: string
      widthPx?: number
      heightPx?: number
      authorAttributions?: {
        displayName?: string
        uri?: string
      }[]
    }[]
  }[]
}

function appendCandidatesFromPlaces(
  pool: ExtraPhotoPoolState,
  places: PlacesSearchWithPhotosResponse['places'],
): void {
  const existingNames = new Set(pool.candidates.map((c) => c.name))
  // Interleave photos round-robin across sub-places so each batch shows variety
  const perPlaceQueues: RawPlacePhotoCandidate[][] = []

  for (const place of places ?? []) {
    const placeName = place.displayName?.text?.trim() || undefined
    const sorted = [...(place.photos ?? [])]
      .filter(
        (p): p is NonNullable<typeof p> & { name: string } =>
          Boolean(p?.name && p.name.trim() && !existingNames.has(p.name)),
      )
      .sort(
        (a, b) =>
          scorePlacePhotoForBanner(b.widthPx ?? 0, b.heightPx ?? 0) -
          scorePlacePhotoForBanner(a.widthPx ?? 0, a.heightPx ?? 0),
      )

    if (sorted.length > 0) {
      perPlaceQueues.push(
        sorted.map((p) => {
          const attr = p.authorAttributions?.[0]
          return {
            name: p.name,
            widthPx: p.widthPx ?? 0,
            heightPx: p.heightPx ?? 0,
            authorName: attr?.displayName?.trim() || undefined,
            authorUri: attr?.uri?.trim() || undefined,
            sourcePlaceName: placeName,
          }
        }),
      )
    }
  }

  let addedAny = true
  let round = 0
  while (addedAny) {
    addedAny = false
    for (const q of perPlaceQueues) {
      const item = q[round]
      if (item && !existingNames.has(item.name)) {
        existingNames.add(item.name)
        pool.candidates.push(item)
        addedAny = true
      }
    }
    round += 1
  }
}

/**
 * Loads a brand-new set of unseen Google Maps photos for a stop by expanding to
 * related Google Maps places (Text Search) and immediate nearby POIs (Nearby Search),
 * excluding every photo name already shown so each tap yields fresh choices.
 */
export async function googleFetchMorePlacePhotos(
  target: {
    placeId?: string
    title: string
    japaneseName?: string
    location?: string
    lat?: number
    lng?: number
  },
  options: {
    apiKey?: string
    excludePhotoNames?: string[]
    maxPhotos?: number
    maxWidthPx?: number
    signal?: AbortSignal
  } = {},
): Promise<GooglePlacePhotosResult> {
  const apiKey = (options.apiKey ?? loadGoogleMapsApiKey()).trim()
  if (!apiKey) {
    return {
      placeId: target.placeId ?? '',
      photos: [],
      hasMore: false,
      error:
        'Add your Google Maps API key in Publish & Sync first to crawl Google Maps photos.',
    }
  }

  const maxPhotos = options.maxPhotos ?? 10
  const maxWidthPx = options.maxWidthPx ?? 1200
  const excluded = new Set(options.excludePhotoNames ?? [])
  const poolKey = (
    target.placeId?.trim() ||
    target.japaneseName?.trim() ||
    target.title.trim() ||
    target.location?.trim() ||
    'unknown'
  ).toLowerCase()

  let pool = extraPhotoPoolCache.get(poolKey)
  if (!pool) {
    pool = {
      candidates: [],
      fetchedTextSearch: false,
      fetchedNearby: false,
    }
    extraPhotoPoolCache.set(poolKey, pool)
  }

  const countUnseen = () =>
    pool.candidates.filter((c) => !excluded.has(c.name)).length

  const hasCoords =
    typeof target.lat === 'number' &&
    typeof target.lng === 'number' &&
    Number.isFinite(target.lat) &&
    Number.isFinite(target.lng) &&
    (target.lat !== 0 || target.lng !== 0)

  try {
    // Stage 1: Expand via Text Search (related shops, sub-venues, viewpoints for this location)
    if (countUnseen() < maxPhotos && !pool.fetchedTextSearch) {
      pool.fetchedTextSearch = true
      const query =
        target.japaneseName?.trim() ||
        target.title.replace(/\([^)]*\)/g, '').trim() ||
        target.location?.trim() ||
        ''

      if (query.length >= 2) {
        const body: Record<string, unknown> = {
          textQuery: query,
          pageSize: 10,
          regionCode: 'jp',
        }
        const locationBias = buildGoogleLocationBias(
          hasCoords ? { lat: target.lat!, lng: target.lng! } : null,
          'jp',
        )
        if (locationBias) {
          body.locationBias = locationBias
        }

        const res = await fetch(
          'https://places.googleapis.com/v1/places:searchText',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': 'places.id,places.displayName,places.photos',
            },
            body: JSON.stringify(body),
            signal: options.signal,
          },
        )
        if (res.ok) {
          const data = (await res.json()) as PlacesSearchWithPhotosResponse
          appendCandidatesFromPlaces(pool, data.places)
        }
      }
    }

    // Stage 2: Expand via Nearby Search around the stop coordinates if we still need fresh photos
    if (countUnseen() < maxPhotos && !pool.fetchedNearby && hasCoords) {
      pool.fetchedNearby = true
      const res = await fetch(
        'https://places.googleapis.com/v1/places:searchNearby',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.photos',
          },
          body: JSON.stringify({
            maxResultCount: 12,
            locationRestriction: {
              circle: {
                center: {
                  latitude: target.lat!,
                  longitude: target.lng!,
                },
                radius: 450,
              },
            },
          }),
          signal: options.signal,
        },
      )
      if (res.ok) {
        const data = (await res.json()) as PlacesSearchWithPhotosResponse
        appendCandidatesFromPlaces(pool, data.places)
      }
    }

    const unseen = pool.candidates.filter((c) => !excluded.has(c.name))
    if (unseen.length === 0) {
      return {
        placeId: target.placeId ?? '',
        placeName: target.title.trim(),
        photos: [],
        hasMore: false,
        error: 'No more unseen Google Maps photos are available for this location.',
      }
    }

    const batch = unseen.slice(0, maxPhotos)
    const resolvedUris = await Promise.all(
      batch.map((p) =>
        resolveGooglePhotoMediaUri(p.name, apiKey, maxWidthPx, options.signal),
      ),
    )

    const photos: GooglePlacePhoto[] = []
    batch.forEach((p, idx) => {
      const photoUri = resolvedUris[idx]
      if (!photoUri) return
      photos.push({
        name: p.name,
        widthPx: p.widthPx,
        heightPx: p.heightPx,
        photoUri,
        authorName: p.authorName,
        authorUri: p.authorUri,
        sourcePlaceName: p.sourcePlaceName,
        isLandscape: p.widthPx >= p.heightPx,
      })
    })

    const remainingAfterBatch = unseen.length - batch.length
    const hasMore =
      remainingAfterBatch > 0 ||
      !pool.fetchedTextSearch ||
      (!pool.fetchedNearby && hasCoords)

    return {
      placeId: target.placeId ?? '',
      placeName: target.title.trim(),
      photos,
      hasMore,
      ...(photos.length === 0
        ? { error: 'Could not load additional photo URLs from Google Places.' }
        : {}),
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        placeId: target.placeId ?? '',
        placeName: target.title.trim(),
        photos: [],
        hasMore: true,
      }
    }
    return {
      placeId: target.placeId ?? '',
      placeName: target.title.trim(),
      photos: [],
      hasMore: true,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to load more photos from Google Maps.',
    }
  }
}
