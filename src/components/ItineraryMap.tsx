import L from 'leaflet'
import {
  AlertCircle,
  BedDouble,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  Loader2,
  Locate,
  LocateFixed,
  MapPin,
  Maximize2,
  Route,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TRANSIT_MODE_LABEL } from '../data/categories'
import { getStopPurpose } from '../data/purposes'
import type { PrecomputedRoadLeg } from '../data/routes'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type {
  AccommodationInfo,
  ItineraryDay,
  ItineraryStop,
  OptionalVisit,
  TransitMode,
} from '../types/itinerary'
import {
  accommodationToVirtualStop,
  getAccommodationCoords,
  getAccommodationLocationLabel,
  normalizeSimpleTransitMode,
  resolveDayAccommodations,
} from '../utils/accommodations'
import { subscribeGoogleMapsKeyChange } from '../utils/googleMaps'
import {
  getOptionalVisitCityLabel,
  getOptionalVisitLocationLabel,
  hasOptionalVisitCoords,
  optionalVisitToVirtualStop,
} from '../utils/optionalVisits'
import {
  buildGoogleMapsPlaceUrl,
  clearDynamicRouteCache,
  fetchRoadRoute,
  formatDistanceKm,
  getCachedRoadRoute,
  getStopLocationLabel,
  haversineKm,
} from '../utils/routing'
import { isRichTextEmpty } from '../utils/sanitizeHtml'
import {
  getAccommodationPhotos,
  getOptionalVisitPhotos,
  getStopPhotos,
  resolveStopImageUrl,
} from '../utils/stopImages'
import { formatNoOrphans, formatRichTextForDisplay } from '../utils/typography'
import type { LightboxPhoto } from './PhotoLightbox'
import { StopPhotoImg } from './StopPhotoImg'

type TileStyleId = 'esri-street' | 'esri-topo' | 'esri-imagery'

const OPTIONAL_PIN_COLOR = '#6D28D9'
const OPTIONAL_PIN_SOFT = 'rgba(109, 40, 217, 0.12)'
const USER_LOC_COLOR = '#2563EB'
const USER_LOC_SOFT = 'rgba(37, 99, 235, 0.12)'

const BOOKMARK_PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>'

const TILE_STYLES: Record<
  TileStyleId,
  { label: string; url: string; attribution: string; maxNativeZoom: number }
> = {
  'esri-street': {
    label: 'Esri Street',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Esri, HERE, Garmin, OpenStreetMap contributors',
    maxNativeZoom: 18,
  },
  'esri-topo': {
    label: 'Esri Topo',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Esri, HERE, Garmin, OpenStreetMap contributors',
    maxNativeZoom: 18,
  },
  'esri-imagery': {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Esri, HERE, Garmin, OpenStreetMap contributors',
    maxNativeZoom: 18,
  },
}

interface ItineraryMapProps {
  visibleDays: { day: ItineraryDay; stops: ItineraryStop[] }[]
  allDays: ItineraryDay[]
  accommodations: AccommodationInfo[]
  optionalVisits?: OptionalVisit[]
  selectedDayId: string
  selectedStopId: string | null
  hoveredStopId: string | null
  pinNumberMap: Record<string, number>
  pinColorMap: Record<string, string>
  dayColorMap: Record<string, string>
  activePalette: SeasonalPalette
  fitTrigger: number
  locateTrigger?: number
  onSelectStopFromMap: (stop: ItineraryStop) => void
  onHoverStop: (stopId: string | null) => void
  onOpenPhotoLightbox?: (
    photos: LightboxPhoto[],
    index: number,
    title?: string,
  ) => void
  isVisible: boolean
  compactMobile?: boolean
}

interface SelectedAccommodationEntry {
  dayId: string
  forSelectionKey: string | null
  acc: AccommodationInfo
  accStop: ItineraryStop
  roleLabel: string
  color: string
}

interface SelectedOptionalEntry {
  dayId: string
  forSelectionKey: string | null
  visit: OptionalVisit
  virtualStop: ItineraryStop
}

interface UserLocationFix {
  lat: number
  lng: number
  accuracy: number
}

function formatShortDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return ''
  if (km < 1) {
    const meters = Math.max(10, Math.round((km * 1000) / 10) * 10)
    return `${meters} m`
  }
  return formatDistanceKm(km)
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function supportsFineHover(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

/**
 * Computes a map center shifted slightly south of `targetLatLng` so the selected
 * map pin sits cleanly centered in the unobstructed upper map area above the
 * floating bottom info card and below the top controls.
 */
function computeUnobstructedPinCenter(
  map: L.Map,
  targetLatLng: [number, number],
  zoom: number,
  viewportHeight: number,
  cardHeight: number,
  isCompact: boolean,
): [number, number] {
  const topReserved = isCompact ? 46 : 58
  const bottomReserved =
    cardHeight > 0
      ? cardHeight + (isCompact ? 16 : 20)
      : isCompact
        ? 56
        : Math.min(260, Math.round(viewportHeight * 0.48))

  // Keep room for the 38px pin above its anchor tip
  const availableTop = topReserved + 38
  const availableBottom = Math.max(
    availableTop + 16,
    viewportHeight - bottomReserved - 12,
  )
  const desiredPinTipY = Math.round((availableTop + availableBottom) / 2)
  const offsetY = Math.max(0, Math.round(viewportHeight / 2 - desiredPinTipY))

  const projected = map.project(targetLatLng, zoom)
  const shifted = map.unproject(L.point(projected.x, projected.y + offsetY), zoom)
  return [shifted.lat, shifted.lng]
}

export function ItineraryMap({
  visibleDays,
  allDays,
  accommodations,
  optionalVisits,
  selectedDayId,
  selectedStopId,
  hoveredStopId,
  pinNumberMap,
  pinColorMap,
  dayColorMap,
  activePalette,
  fitTrigger,
  locateTrigger = 0,
  onSelectStopFromMap,
  onHoverStop,
  onOpenPhotoLightbox,
  isVisible,
  compactMobile = false,
}: ItineraryMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const infoCardRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const routeLayerRef = useRef<L.LayerGroup | null>(null)
  const markerLayerRef = useRef<L.LayerGroup | null>(null)
  const optionalLayerRef = useRef<L.LayerGroup | null>(null)
  const userLocLayerRef = useRef<L.LayerGroup | null>(null)
  const markersByIdRef = useRef<Record<string, L.Marker>>({})
  const accMarkersByIdRef = useRef<Record<string, L.Marker>>({})
  const optionalMarkersByIdRef = useRef<Record<string, L.Marker>>({})
  const geoWatchIdRef = useRef<number | null>(null)
  const shouldPanToUserRef = useRef<boolean>(false)
  const wasVisibleRef = useRef<boolean>(isVisible)
  const prevCompactMobileRef = useRef<boolean>(compactMobile)
  const pendingFitRef = useRef<boolean>(false)
  const onMapBackgroundClickRef = useRef<() => void>(() => {})

  const [tileStyle, setTileStyle] = useState<TileStyleId>('esri-street')
  const [showRoutes, setShowRoutes] = useState(true)
  const [showOptionalPins, setShowOptionalPins] = useState(true)
  const [gmapsKeyRev, setGmapsKeyRev] = useState(0)
  const [dismissedSelectionKey, setDismissedSelectionKey] = useState<
    string | null
  >(null)
  const [selectedAccommodation, setSelectedAccommodation] =
    useState<SelectedAccommodationEntry | null>(null)
  const [selectedOptionalVisit, setSelectedOptionalVisit] =
    useState<SelectedOptionalEntry | null>(null)
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null)
  const [userLocation, setUserLocation] = useState<UserLocationFix | null>(null)
  const [geoStatus, setGeoStatus] = useState<
    'idle' | 'locating' | 'active' | 'error'
  >('idle')
  const [geoError, setGeoError] = useState<string | null>(null)

  useEffect(() => {
    return subscribeGoogleMapsKeyChange(() => {
      clearDynamicRouteCache()
      setGmapsKeyRev((r) => r + 1)
    })
  }, [])

  const isOptionalVisitsView =
    selectedDayId === 'optional-visits' &&
    visibleDays.length === 1 &&
    visibleDays[0].day.id === 'optional-visits'

  const optionalOverlayVisits = useMemo(() => {
    if (isOptionalVisitsView || !optionalVisits || optionalVisits.length === 0) {
      return []
    }
    return optionalVisits.filter(hasOptionalVisitCoords)
  }, [isOptionalVisitsView, optionalVisits])

  const flatVisibleStops = useMemo(
    () =>
      visibleDays.flatMap(({ day, stops }) =>
        stops.map((stop) => ({ day, stop })),
      ),
    [visibleDays],
  )

  const selectedIndex = useMemo(
    () => flatVisibleStops.findIndex((entry) => entry.stop.id === selectedStopId),
    [flatVisibleStops, selectedStopId],
  )

  const selectedEntry =
    selectedIndex >= 0 ? flatVisibleStops[selectedIndex] : null

  const selectionKey = selectedStopId
    ? `${selectedDayId}:${selectedStopId}:${locateTrigger}`
    : null
  const selectionKeyRef = useRef<string | null>(selectionKey)
  useEffect(() => {
    selectionKeyRef.current = selectionKey
  }, [selectionKey])

  const activeAccommodation =
    selectedAccommodation &&
    selectedAccommodation.dayId === selectedDayId &&
    selectedAccommodation.forSelectionKey === selectionKey
      ? selectedAccommodation
      : null

  const activeOptionalVisit =
    showOptionalPins &&
    selectedOptionalVisit &&
    selectedOptionalVisit.dayId === selectedDayId &&
    selectedOptionalVisit.forSelectionKey === selectionKey &&
    optionalOverlayVisits.some((v) => v.id === selectedOptionalVisit.visit.id)
      ? selectedOptionalVisit
      : null

  const isStopCardOpen =
    Boolean(selectedEntry) &&
    !activeAccommodation &&
    !activeOptionalVisit &&
    dismissedSelectionKey !== selectionKey

  const isAnyInfoCardOpen =
    isStopCardOpen ||
    Boolean(activeAccommodation) ||
    Boolean(activeOptionalVisit)

  const dismissInfoCard = useCallback(() => {
    setSelectedAccommodation(null)
    setSelectedOptionalVisit(null)
    if (selectionKeyRef.current) {
      setDismissedSelectionKey(selectionKeyRef.current)
    }
  }, [])

  useEffect(() => {
    onMapBackgroundClickRef.current = dismissInfoCard
  }, [dismissInfoCard])

  const panToUserLocation = useCallback((lat: number, lng: number) => {
    const map = mapRef.current
    const el = containerRef.current
    if (!map || !el || el.clientWidth <= 0 || el.clientHeight <= 0) return
    map.invalidateSize({ animate: false })
    const curZoom = Number.isFinite(map.getZoom()) ? map.getZoom() : 14
    const targetZoom = Math.min(18, Math.max(curZoom, 15))
    const size = map.getSize()
    const curCenter = map.getCenter()
    const hasValidView =
      size.x > 0 &&
      size.y > 0 &&
      Number.isFinite(curCenter.lat) &&
      Number.isFinite(curCenter.lng)
    if (hasValidView) {
      map.flyTo([lat, lng], targetZoom, {
        duration: 0.55,
        easeLinearity: 0.25,
      })
    } else {
      map.setView([lat, lng], targetZoom, { animate: false })
    }
  }, [])

  const handleStopLocation = useCallback(() => {
    if (
      geoWatchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current)
      geoWatchIdRef.current = null
    }
    shouldPanToUserRef.current = false
    setUserLocation(null)
    setGeoStatus('idle')
    setGeoError(null)
  }, [])

  const handleLocateMe = useCallback(() => {
    setGeoError(null)
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('error')
      setGeoError('Your browser does not support location sharing.')
      return
    }
    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setGeoStatus('error')
      setGeoError('Location sharing requires a secure (HTTPS) connection.')
      return
    }

    shouldPanToUserRef.current = true
    if (userLocation) {
      panToUserLocation(userLocation.lat, userLocation.lng)
    }

    if (geoWatchIdRef.current !== null) {
      setGeoStatus(userLocation ? 'active' : 'locating')
      return
    }

    setGeoStatus('locating')
    geoWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return
        const fix: UserLocationFix = {
          lat: latitude,
          lng: longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : 30,
        }
        setUserLocation(fix)
        setGeoStatus('active')
        setGeoError(null)
        if (shouldPanToUserRef.current) {
          shouldPanToUserRef.current = false
          panToUserLocation(fix.lat, fix.lng)
        }
      },
      (err) => {
        shouldPanToUserRef.current = false
        if (err.code === err.PERMISSION_DENIED) {
          if (geoWatchIdRef.current !== null && navigator.geolocation) {
            navigator.geolocation.clearWatch(geoWatchIdRef.current)
            geoWatchIdRef.current = null
          }
          setUserLocation(null)
          setGeoStatus('error')
          setGeoError(
            'Location access is off. Allow Location for this site in your browser settings.',
          )
        } else if (err.code === err.TIMEOUT) {
          setGeoStatus((prev) => (prev === 'active' ? 'active' : 'error'))
          setGeoError(
            'Finding your location took too long. Tap My Location to try again.',
          )
        } else {
          setGeoStatus((prev) => (prev === 'active' ? 'active' : 'error'))
          setGeoError(
            'Could not find your location right now. Try moving near a window or outdoors.',
          )
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      },
    )
  }, [panToUserLocation, userLocation])

  // Clear geolocation watch on unmount
  useEffect(() => {
    return () => {
      if (
        geoWatchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current)
        geoWatchIdRef.current = null
      }
    }
  }, [])

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [43.06, 141.35],
      zoom: 7,
      zoomControl: false,
      preferCanvas: false,
    })

    map.attributionControl.setPrefix(
      '<a href="https://leafletjs.com" title="A JavaScript library for interactive maps">Leaflet</a>',
    )

    const defaultCfg = TILE_STYLES['esri-street']
    const initialTile = L.tileLayer(defaultCfg.url, {
      attribution: defaultCfg.attribution,
      maxZoom: 19,
      maxNativeZoom: defaultCfg.maxNativeZoom,
    }).addTo(map)

    tileLayerRef.current = initialTile
    routeLayerRef.current = L.layerGroup().addTo(map)
    optionalLayerRef.current = L.layerGroup().addTo(map)
    markerLayerRef.current = L.layerGroup().addTo(map)
    userLocLayerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    const handleMapClick = () => {
      onMapBackgroundClickRef.current()
    }
    map.on('click', handleMapClick)

    const resizeObserver = new ResizeObserver(() => {
      const el = containerRef.current
      if (!el || el.clientWidth <= 0 || el.clientHeight <= 0) return
      map.invalidateSize({ animate: false })
    })
    resizeObserver.observe(containerRef.current)

    return () => {
      map.off('click', handleMapClick)
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      routeLayerRef.current = null
      optionalLayerRef.current = null
      markerLayerRef.current = null
      userLocLayerRef.current = null
      markersByIdRef.current = {}
      accMarkersByIdRef.current = {}
      optionalMarkersByIdRef.current = {}
    }
  }, [])

  // Invalidate size whenever mobile tab toggles map into view or changes split height
  useEffect(() => {
    const map = mapRef.current
    const el = containerRef.current
    if (!isVisible || !map || !el) return
    if (el.clientWidth > 0 && el.clientHeight > 0) {
      map.invalidateSize({ animate: false })
    }
    const rafId = window.requestAnimationFrame(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        map.invalidateSize({ animate: false })
      }
    })
    const timer = window.setTimeout(() => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        map.invalidateSize({ animate: false })
      }
    }, 80)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timer)
    }
  }, [isVisible, compactMobile])

  // Switch tile style
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
    }
    const cfg = TILE_STYLES[tileStyle]
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
      maxNativeZoom: cfg.maxNativeZoom,
    }).addTo(map)
    tileLayerRef.current.bringToBack()
  }, [tileStyle])

  // Fit bounds helper
  const fitToVisibleStops = useCallback(
    (animate = true) => {
      const map = mapRef.current
      const el = containerRef.current
      if (!map || !el) return

      const pts: [number, number][] = flatVisibleStops
        .filter(
          ({ stop }) =>
            Number.isFinite(stop.lat) && Number.isFinite(stop.lng),
        )
        .map(({ stop }) => [stop.lat, stop.lng] as [number, number])

      const isOptionalVisitsView =
        selectedDayId === 'optional-visits' &&
        visibleDays.length === 1 &&
        visibleDays[0].day.id === 'optional-visits'
      const isOverview =
        selectedDayId === 'all' ||
        selectedDayId === 'overview' ||
        selectedDayId === 'bookings' ||
        selectedDayId === 'quick-info' ||
        selectedDayId === 'optional-visits'
      if (!isOverview && !isOptionalVisitsView) {
        for (const { day } of visibleDays) {
          const dayAcc = resolveDayAccommodations(day, accommodations, allDays)
          for (const acc of [
            dayAcc.startAccommodation,
            dayAcc.endAccommodation,
          ]) {
            if (!acc) continue
            const coords = getAccommodationCoords(acc, allDays)
            if (coords) {
              pts.push([coords.lat, coords.lng])
            }
          }
        }
      }

      if (pts.length === 0) return

      if (el.clientWidth <= 0 || el.clientHeight <= 0) {
        pendingFitRef.current = true
        return
      }

      pendingFitRef.current = false
      map.invalidateSize({ animate: false })

      const center = map.getCenter()
      const canAnimate =
        animate &&
        Number.isFinite(map.getZoom()) &&
        Number.isFinite(center.lat) &&
        Number.isFinite(center.lng)

      const cardHeight = infoCardRef.current?.offsetHeight ?? 0
      const bottomPad =
        cardHeight > 0
          ? Math.min(Math.round(el.clientHeight * 0.56), cardHeight + 28)
          : 76

      if (pts.length === 1) {
        const focus = computeUnobstructedPinCenter(
          map,
          pts[0],
          14,
          el.clientHeight,
          cardHeight,
          compactMobile,
        )
        map.setView(focus, 14, { animate: canAnimate })
        return
      }

      const bounds = L.latLngBounds(pts)
      map.fitBounds(bounds, {
        paddingTopLeft: [36, 62],
        paddingBottomRight: [36, bottomPad],
        maxZoom: 14,
        animate: canAnimate,
      })
    },
    [
      flatVisibleStops,
      visibleDays,
      accommodations,
      allDays,
      selectedDayId,
      compactMobile,
    ],
  )

  // Draw transit-mode route polylines between consecutive stops
  useEffect(() => {
    const map = mapRef.current
    const routeLayer = routeLayerRef.current
    if (!map || !routeLayer) return

    routeLayer.clearLayers()
    const isOptionalVisitsView =
      selectedDayId === 'optional-visits' &&
      visibleDays.length === 1 &&
      visibleDays[0].day.id === 'optional-visits'
    if (!showRoutes || isOptionalVisitsView) return

    let cancelled = false

    interface LegSpec {
      from: ItineraryStop
      to: ItineraryStop
      mode: TransitMode
      color: string
      dayLabel: string
    }

    const legs: LegSpec[] = []
    const isOverview =
      selectedDayId === 'all' ||
      selectedDayId === 'overview' ||
      selectedDayId === 'bookings' ||
      selectedDayId === 'quick-info' ||
      selectedDayId === 'optional-visits'
    const nonEmptyDays = visibleDays.filter((entry) => entry.stops.length > 0)

    nonEmptyDays.forEach(({ day, stops }, dayIdx) => {
      const dayColor = dayColorMap[day.id] ?? day.accentColor

      // In single-day view, connect start accommodation -> first stop and last stop -> end accommodation
      if (!isOverview && stops.length > 0) {
        const dayAcc = resolveDayAccommodations(day, accommodations, allDays)
        if (
          dayAcc.startAccommodation &&
          getAccommodationCoords(dayAcc.startAccommodation, allDays)
        ) {
          const startAccStop = accommodationToVirtualStop(
            dayAcc.startAccommodation,
            day.id,
            allDays,
          )
          if (
            haversineKm(
              startAccStop.lat,
              startAccStop.lng,
              stops[0].lat,
              stops[0].lng,
            ) >= 0.05
          ) {
            legs.push({
              from: startAccStop,
              to: stops[0],
              mode:
                day.startAccommodationTransit?.mode ??
                normalizeSimpleTransitMode(
                  dayAcc.startAccommodation.defaultTransitMode,
                ),
              color: dayColor,
              dayLabel: `Day ${day.dayNumber} · Start`,
            })
          }
        }
      }

      for (let i = 0; i < stops.length - 1; i++) {
        legs.push({
          from: stops[i],
          to: stops[i + 1],
          mode: stops[i].transitToNext?.mode ?? 'drive',
          color: dayColor,
          dayLabel: `Day ${day.dayNumber}`,
        })
      }

      if (!isOverview && stops.length > 0) {
        const dayAcc = resolveDayAccommodations(day, accommodations, allDays)
        const lastStop = stops[stops.length - 1]
        if (
          dayAcc.endAccommodation &&
          getAccommodationCoords(dayAcc.endAccommodation, allDays)
        ) {
          const endAccStop = accommodationToVirtualStop(
            dayAcc.endAccommodation,
            day.id,
            allDays,
          )
          if (
            haversineKm(
              lastStop.lat,
              lastStop.lng,
              endAccStop.lat,
              endAccStop.lng,
            ) >= 0.05
          ) {
            legs.push({
              from: lastStop,
              to: endAccStop,
              mode:
                day.endAccommodationTransit?.mode ??
                normalizeSimpleTransitMode(
                  dayAcc.endAccommodation.defaultTransitMode,
                ),
              color: dayColor,
              dayLabel: `Day ${day.dayNumber} · End`,
            })
          }
        }
      }

      if (isOverview && dayIdx < nonEmptyDays.length - 1) {
        const nextEntry = nonEmptyDays[dayIdx + 1]
        const lastStop = stops[stops.length - 1]
        legs.push({
          from: lastStop,
          to: nextEntry.stops[0],
          mode: lastStop.transitToNext?.mode ?? 'drive',
          color: dayColorMap[nextEntry.day.id] ?? nextEntry.day.accentColor,
          dayLabel: `Day ${day.dayNumber} → Day ${nextEntry.day.dayNumber}`,
        })
      }
    })

    const buildTooltipHtml = (
      leg: LegSpec,
      distanceKm?: number,
      segmentLabel?: string,
    ) => {
      const modeLabel = TRANSIT_MODE_LABEL[leg.mode]
      const distSuffix =
        typeof distanceKm === 'number' && distanceKm > 0
          ? ` · ${formatDistanceKm(distanceKm)}`
          : ''
      const segSuffix = segmentLabel
        ? `<div style="font-size:10.5px; opacity:0.85; margin-top:2px;">${escapeHtml(segmentLabel)}</div>`
        : ''
      return `<strong>${escapeHtml(leg.dayLabel)} · ${escapeHtml(modeLabel)}</strong>: ${escapeHtml(leg.from.title)} → ${escapeHtml(leg.to.title)}${distSuffix}${segSuffix}`
    }

    const addStyledPolyline = (
      coords: [number, number][],
      leg: LegSpec,
      distanceKm?: number,
      options: { loading?: boolean; segmentLabel?: string } = {},
    ): L.Layer[] => {
      const isWalk = leg.mode === 'walk'
      const isTrain = leg.mode === 'train'
      const isRopeway = leg.mode === 'ropeway'
      const isFlight = leg.mode === 'flight'
      const layers: L.Layer[] = []

      const baseWeight = isWalk ? 3.2 : isTrain ? 4.2 : isFlight ? 3.2 : 3.6
      const haloWeight = isWalk ? 5.6 : isTrain ? 7.2 : isFlight ? 5.6 : 6.5

      const halo = L.polyline(coords, {
        color: '#FFFFFF',
        weight: haloWeight,
        opacity: options.loading ? 0.55 : 0.92,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(routeLayer)
      layers.push(halo)

      const line = L.polyline(coords, {
        color: leg.color,
        weight: baseWeight,
        opacity: options.loading ? 0.45 : 0.94,
        dashArray: options.loading
          ? '6 8'
          : isWalk
            ? '2 7'
            : isRopeway || isFlight
              ? '8 6'
              : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeLayer)
      layers.push(line)

      let railTies: L.Polyline | null = null
      if (isTrain && !options.loading) {
        railTies = L.polyline(coords, {
          color: '#FFFFFF',
          weight: 1.6,
          opacity: 0.78,
          dashArray: '3 9',
          lineCap: 'butt',
          interactive: false,
        }).addTo(routeLayer)
        layers.push(railTies)
      }

      if (supportsFineHover()) {
        line.bindTooltip(buildTooltipHtml(leg, distanceKm, options.segmentLabel), {
          sticky: true,
          opacity: 0.96,
        })

        line.on('mouseover', () => {
          line.setStyle({ weight: baseWeight + 1.4, opacity: 1 })
          halo.setStyle({ weight: haloWeight + 1.5 })
          railTies?.setStyle({ weight: 2.1, opacity: 0.92 })
        })
        line.on('mouseout', () => {
          line.setStyle({
            weight: baseWeight,
            opacity: options.loading ? 0.45 : 0.94,
          })
          halo.setStyle({ weight: haloWeight })
          railTies?.setStyle({ weight: 1.6, opacity: 0.78 })
        })
      }

      return layers
    }

    const addResolvedLeg = (resolved: PrecomputedRoadLeg, leg: LegSpec) => {
      if (resolved.segments && resolved.segments.length > 0) {
        resolved.segments.forEach((seg) => {
          if (seg.coordinates.length < 2) return
          if (seg.kind === 'undersea-tunnel') {
            const glow = L.polyline(seg.coordinates, {
              color: '#0EA5E9',
              weight: 9,
              opacity: 0.28,
              lineCap: 'round',
              lineJoin: 'round',
              interactive: false,
            }).addTo(routeLayer)

            const tunnelLine = L.polyline(seg.coordinates, {
              color: '#0369A1',
              weight: 3.8,
              opacity: 0.95,
              dashArray: '7 6',
              lineCap: 'round',
              lineJoin: 'round',
            }).addTo(routeLayer)

            if (supportsFineHover()) {
              tunnelLine.bindTooltip(
                buildTooltipHtml(leg, resolved.distanceKm, seg.label),
                { sticky: true, opacity: 0.96 },
              )
              tunnelLine.on('mouseover', () => {
                tunnelLine.setStyle({ weight: 5, opacity: 1 })
                glow.setStyle({ weight: 11, opacity: 0.4 })
              })
              tunnelLine.on('mouseout', () => {
                tunnelLine.setStyle({ weight: 3.8, opacity: 0.95 })
                glow.setStyle({ weight: 9, opacity: 0.28 })
              })
            }
            return
          }

          addStyledPolyline(seg.coordinates, leg, resolved.distanceKm, {
            segmentLabel: seg.label,
          })
        })
        return
      }

      if (resolved.coordinates.length >= 2) {
        addStyledPolyline(resolved.coordinates, leg, resolved.distanceKm)
      }
    }

    legs.forEach((leg) => {
      const cached = getCachedRoadRoute(leg.from, leg.to, leg.mode)
      if (cached && cached.coordinates.length >= 2) {
        addResolvedLeg(cached, leg)
        return
      }

      const fallbackCoords: [number, number][] = [
        [leg.from.lat, leg.from.lng],
        [leg.to.lat, leg.to.lng],
      ]
      const tempLayers = addStyledPolyline(fallbackCoords, leg, undefined, {
        loading: true,
      })

      void fetchRoadRoute(leg.from, leg.to, leg.mode).then((resolved) => {
        if (cancelled || !resolved || resolved.coordinates.length < 2) return
        tempLayers.forEach((layer) => routeLayer.removeLayer(layer))
        addResolvedLeg(resolved, leg)
      })
    })

    return () => {
      cancelled = true
    }
  }, [
    visibleDays,
    allDays,
    accommodations,
    selectedDayId,
    showRoutes,
    dayColorMap,
    gmapsKeyRev,
  ])

  // Draw numbered markers & day accommodation markers
  useEffect(() => {
    const map = mapRef.current
    const markerLayer = markerLayerRef.current
    if (!map || !markerLayer) return

    markerLayer.clearLayers()
    markersByIdRef.current = {}
    accMarkersByIdRef.current = {}

    const canHover = supportsFineHover()
    const isOverview =
      selectedDayId === 'all' ||
      selectedDayId === 'overview' ||
      selectedDayId === 'bookings' ||
      selectedDayId === 'quick-info' ||
      selectedDayId === 'optional-visits'
    visibleDays.forEach(({ day, stops }) => {
      const dayColor = dayColorMap[day.id] ?? day.accentColor
      stops.forEach((stop, idx) => {
        const pinNum = pinNumberMap[stop.id] ?? idx + 1
        const pinColor = pinColorMap[stop.id] ?? dayColor

        const iconSize: [number, number] = isOverview ? [28, 34] : [32, 38]
        const iconAnchor: [number, number] = isOverview ? [14, 34] : [16, 38]

        const classes = [
          'hokkaido-pin',
          isOverview ? 'hokkaido-pin--overview' : '',
        ]
          .filter(Boolean)
          .join(' ')

        const icon = L.divIcon({
          className: 'hokkaido-pin-wrapper',
          html: `<div class="${classes}" style="background:${pinColor}; --pin-color:${pinColor};">${pinNum}</div>`,
          iconSize,
          iconAnchor,
        })

        const marker = L.marker([stop.lat, stop.lng], {
          icon,
          zIndexOffset: pinNum,
        })

        if (canHover) {
          marker.bindTooltip(
            `<strong>#${pinNum} ${escapeHtml(stop.title)}</strong>`,
            {
              direction: 'top',
              offset: [0, isOverview ? -30 : -34],
              opacity: 0.96,
            },
          )
        }

        marker.on('click', () => {
          marker.closeTooltip()
          setSelectedAccommodation(null)
          setSelectedOptionalVisit(null)
          setDismissedSelectionKey(null)
          onSelectStopFromMap(stop)
        })
        if (canHover) {
          marker.on('mouseover', () => {
            onHoverStop(stop.id)
          })
          marker.on('mouseout', () => {
            onHoverStop(null)
          })
        }

        marker.addTo(markerLayer)
        markersByIdRef.current[stop.id] = marker
      })

      // Render distinct accommodation pins in single-day view
      if (!isOverview) {
        const dayAcc = resolveDayAccommodations(day, accommodations, allDays)
        const accEntries: {
          acc: AccommodationInfo
          roleLabel: string
          color: string
        }[] = []
        if (dayAcc.startAccommodation) {
          const sameAsEnd =
            dayAcc.endAccommodation?.id === dayAcc.startAccommodation.id
          accEntries.push({
            acc: dayAcc.startAccommodation,
            roleLabel: sameAsEnd
              ? `Day ${day.dayNumber} Accommodation`
              : dayAcc.isStartCheckout
                ? `Day ${day.dayNumber} · Check-out Stay`
                : `Day ${day.dayNumber} · Start Stay`,
            color: dayColor,
          })
        }
        if (
          dayAcc.endAccommodation &&
          dayAcc.endAccommodation.id !== dayAcc.startAccommodation?.id
        ) {
          accEntries.push({
            acc: dayAcc.endAccommodation,
            roleLabel: dayAcc.isEndCheckin
              ? `Day ${day.dayNumber} · Check-in Stay`
              : `Day ${day.dayNumber} · End Stay`,
            color: activePalette.tokens.botanical,
          })
        }

        for (const entry of accEntries) {
          const coords = getAccommodationCoords(entry.acc, allDays)
          if (!coords) continue
          const overlapsStop = stops.some(
            (s) => haversineKm(s.lat, s.lng, coords.lat, coords.lng) < 0.04,
          )
          if (overlapsStop) continue

          const accStop = accommodationToVirtualStop(
            entry.acc,
            day.id,
            allDays,
          )
          const bedSvg =
            '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></svg>'
          const icon = L.divIcon({
            className: 'hokkaido-pin-wrapper',
            html: `<div class="hokkaido-hotel-pin" style="background:${entry.color}; --pin-color:${entry.color};">${bedSvg}</div>`,
            iconSize: [32, 38],
            iconAnchor: [16, 38],
          })

          const marker = L.marker([coords.lat, coords.lng], {
            icon,
            zIndexOffset: 50,
          })
          if (canHover) {
            marker.bindTooltip(
              `<strong>Stay: ${escapeHtml(entry.acc.name)}</strong>`,
              {
                direction: 'top',
                offset: [0, -34],
                opacity: 0.96,
              },
            )
          }
          marker.on('click', () => {
            marker.closeTooltip()
            setSelectedOptionalVisit(null)
            setSelectedAccommodation({
              dayId: selectedDayId,
              forSelectionKey: selectionKeyRef.current,
              acc: entry.acc,
              accStop,
              roleLabel: entry.roleLabel,
              color: entry.color,
            })
          })
          marker.addTo(markerLayer)
          accMarkersByIdRef.current[entry.acc.id] = marker
        }
      }
    })
  }, [
    visibleDays,
    allDays,
    accommodations,
    selectedDayId,
    pinNumberMap,
    pinColorMap,
    dayColorMap,
    activePalette,
    onSelectStopFromMap,
    onHoverStop,
  ])

  // Draw Optional Visit overlay pins (distinct violet diamond + Bookmark icon) on day & overview maps
  useEffect(() => {
    const map = mapRef.current
    const optionalLayer = optionalLayerRef.current
    if (!map || !optionalLayer) return

    optionalLayer.clearLayers()
    optionalMarkersByIdRef.current = {}

    if (!showOptionalPins || optionalOverlayVisits.length === 0) return

    const canHover = supportsFineHover()
    const isOverview =
      selectedDayId === 'all' ||
      selectedDayId === 'overview' ||
      selectedDayId === 'bookings' ||
      selectedDayId === 'quick-info'

    for (const visit of optionalOverlayVisits) {
      const virtualStop = optionalVisitToVirtualStop(visit)
      const iconSize: [number, number] = isOverview ? [32, 34] : [38, 40]
      const iconAnchor: [number, number] = isOverview ? [16, 32] : [19, 38]
      const classes = [
        'hokkaido-optional-pin',
        isOverview ? 'hokkaido-optional-pin--overview' : '',
      ]
        .filter(Boolean)
        .join(' ')

      const icon = L.divIcon({
        className: 'hokkaido-pin-wrapper',
        html: `<div class="${classes}" style="--pin-color:${OPTIONAL_PIN_COLOR};"><span class="hokkaido-optional-pin-shape"><span class="hokkaido-optional-pin-icon">${BOOKMARK_PIN_SVG}</span></span></div>`,
        iconSize,
        iconAnchor,
      })

      const marker = L.marker([visit.lat, visit.lng], {
        icon,
        zIndexOffset: 40,
      })

      if (canHover) {
        const purposeLabel = getStopPurpose(visit.purpose)?.label
        const suffix = purposeLabel ? ` · ${escapeHtml(purposeLabel)}` : ''
        marker.bindTooltip(
          `<strong>Optional: ${escapeHtml(visit.title)}</strong>${suffix}`,
          {
            direction: 'top',
            offset: [0, isOverview ? -28 : -34],
            opacity: 0.96,
          },
        )
      }

      marker.on('click', () => {
        marker.closeTooltip()
        setSelectedAccommodation(null)
        setSelectedOptionalVisit({
          dayId: selectedDayId,
          forSelectionKey: selectionKeyRef.current,
          visit,
          virtualStop,
        })
      })

      marker.addTo(optionalLayer)
      optionalMarkersByIdRef.current[visit.id] = marker
    }
  }, [optionalOverlayVisits, showOptionalPins, selectedDayId])

  // Draw live user location pulsing GPS blue dot & accuracy ring
  useEffect(() => {
    const map = mapRef.current
    const locLayer = userLocLayerRef.current
    if (!map || !locLayer) return

    locLayer.clearLayers()
    if (!userLocation) return

    const clampedRadius = Math.min(Math.max(userLocation.accuracy, 15), 2500)
    L.circle([userLocation.lat, userLocation.lng], {
      radius: clampedRadius,
      color: USER_LOC_COLOR,
      weight: 1.5,
      opacity: 0.35,
      fillColor: '#3B82F6',
      fillOpacity: 0.12,
      interactive: false,
    }).addTo(locLayer)

    const dotIcon = L.divIcon({
      className: 'hokkaido-pin-wrapper',
      html: '<div class="hokkaido-user-loc"><span class="hokkaido-user-loc-pulse"></span><span class="hokkaido-user-loc-dot"></span></div>',
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    })

    const dotMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: dotIcon,
      zIndexOffset: 900,
    })

    if (supportsFineHover()) {
      dotMarker.bindTooltip(
        `<strong>You are here</strong> (±${Math.round(userLocation.accuracy)} m)`,
        {
          direction: 'top',
          offset: [0, -14],
          opacity: 0.96,
        },
      )
    }

    dotMarker.addTo(locLayer)
  }, [userLocation])

  // Sync active/hovered pin visual elevation in-place
  useEffect(() => {
    const activeAccId = activeAccommodation?.acc.id ?? null
    const activeOptId = activeOptionalVisit?.visit.id ?? null

    for (const [stopId, marker] of Object.entries(markersByIdRef.current)) {
      const pinEl = marker.getElement()?.querySelector('.hokkaido-pin')
      const isSelected = !activeAccId && !activeOptId && stopId === selectedStopId
      const isHovered = stopId === hoveredStopId
      const baseZ = pinNumberMap[stopId] ?? 1

      if (pinEl) {
        pinEl.classList.toggle('hokkaido-pin--active', isSelected)
        pinEl.classList.toggle('hokkaido-pin--hovered', isHovered && !isSelected)
      }
      marker.setZIndexOffset(isSelected ? 1000 : isHovered ? 500 : baseZ)
    }

    for (const [accId, marker] of Object.entries(accMarkersByIdRef.current)) {
      const pinEl = marker.getElement()?.querySelector('.hokkaido-hotel-pin')
      const isSelected = accId === activeAccId
      if (pinEl) {
        pinEl.classList.toggle('hokkaido-hotel-pin--active', isSelected)
      }
      marker.setZIndexOffset(isSelected ? 1000 : 50)
    }

    for (const [optId, marker] of Object.entries(
      optionalMarkersByIdRef.current,
    )) {
      const pinEl = marker.getElement()?.querySelector('.hokkaido-optional-pin')
      const isSelected = optId === activeOptId
      if (pinEl) {
        pinEl.classList.toggle('hokkaido-optional-pin--active', isSelected)
      }
      marker.setZIndexOffset(isSelected ? 1000 : 40)
    }
  }, [
    selectedStopId,
    hoveredStopId,
    activeAccommodation,
    activeOptionalVisit,
    visibleDays,
    optionalOverlayVisits,
    showOptionalPins,
    pinNumberMap,
  ])

  // Fit bounds when day changes or user clicks Fit Route
  useEffect(() => {
    fitToVisibleStops(true)
  }, [selectedDayId, fitTrigger, fitToVisibleStops])

  // Focus selected stop, accommodation, or optional visit pin cleanly in the unobstructed upper map area
  useEffect(() => {
    const map = mapRef.current
    const el = containerRef.current
    const wasVisible = wasVisibleRef.current
    const compactChanged = prevCompactMobileRef.current !== compactMobile
    wasVisibleRef.current = isVisible
    prevCompactMobileRef.current = compactMobile

    if (!map || !el || !isVisible) return

    const focusCoords: [number, number] | null = activeAccommodation
      ? Number.isFinite(activeAccommodation.accStop.lat) &&
        Number.isFinite(activeAccommodation.accStop.lng)
        ? [activeAccommodation.accStop.lat, activeAccommodation.accStop.lng]
        : null
      : activeOptionalVisit &&
          hasOptionalVisitCoords(activeOptionalVisit.visit)
        ? [activeOptionalVisit.visit.lat, activeOptionalVisit.visit.lng]
        : isStopCardOpen &&
            selectedEntry &&
            Number.isFinite(selectedEntry.stop.lat) &&
            Number.isFinite(selectedEntry.stop.lng)
          ? [selectedEntry.stop.lat, selectedEntry.stop.lng]
          : null

    if (!focusCoords) {
      if (!selectedStopId && !wasVisible && pendingFitRef.current) {
        const rafId = window.requestAnimationFrame(() => {
          fitToVisibleStops(false)
        })
        return () => window.cancelAnimationFrame(rafId)
      }
      return
    }

    pendingFitRef.current = false
    const minZoom =
      selectedDayId === 'all' ||
      selectedDayId === 'overview' ||
      selectedDayId === 'bookings' ||
      selectedDayId === 'quick-info' ||
      selectedDayId === 'optional-visits'
        ? 12
        : 14

    const applyInstantFocus = () => {
      if (el.clientWidth <= 0 || el.clientHeight <= 0) return
      map.invalidateSize({ animate: false })
      const curZoom = Number.isFinite(map.getZoom()) ? map.getZoom() : minZoom
      const targetZoom = Math.min(18, Math.max(curZoom, minZoom))
      const cardHeight = infoCardRef.current?.offsetHeight ?? 0
      const focusLatLng = computeUnobstructedPinCenter(
        map,
        focusCoords,
        targetZoom,
        el.clientHeight,
        cardHeight,
        compactMobile,
      )
      map.setView(focusLatLng, targetZoom, { animate: false })
    }

    if (el.clientWidth > 0 && el.clientHeight > 0) {
      map.invalidateSize({ animate: false })
    }

    const size = map.getSize()
    const curCenter = map.getCenter()
    const curZoom = map.getZoom()
    const hasValidView =
      size.x > 0 &&
      size.y > 0 &&
      Number.isFinite(curZoom) &&
      Number.isFinite(curCenter.lat) &&
      Number.isFinite(curCenter.lng)

    if (wasVisible && !compactChanged && hasValidView) {
      const targetZoom = Math.min(18, Math.max(curZoom, minZoom))
      const cardHeight = infoCardRef.current?.offsetHeight ?? 0
      const focusLatLng = computeUnobstructedPinCenter(
        map,
        focusCoords,
        targetZoom,
        size.y,
        cardHeight,
        compactMobile,
      )
      map.flyTo(focusLatLng, targetZoom, {
        duration: 0.55,
        easeLinearity: 0.25,
      })
      return
    }

    // Coming from hidden Timeline view or Split -> Map height resize:
    // use instant setView (never flyTo on a 0x0 or resizing container) and re-sync after layout settles
    applyInstantFocus()
    const rafId = window.requestAnimationFrame(applyInstantFocus)
    const timer = window.setTimeout(applyInstantFocus, 90)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timer)
    }
  }, [
    selectedStopId,
    selectedEntry,
    activeAccommodation,
    activeOptionalVisit,
    isStopCardOpen,
    locateTrigger,
    selectedDayId,
    isVisible,
    compactMobile,
    fitToVisibleStops,
  ])

  const handleStep = (delta: number) => {
    if (flatVisibleStops.length === 0) return
    const nextIdx =
      selectedIndex < 0
        ? delta > 0
          ? 0
          : flatVisibleStops.length - 1
        : (selectedIndex + delta + flatVisibleStops.length) %
          flatVisibleStops.length
    setSelectedAccommodation(null)
    setSelectedOptionalVisit(null)
    setDismissedSelectionKey(null)
    onSelectStopFromMap(flatVisibleStops[nextIdx].stop)
  }

  const cycleTileStyle = () => {
    const order: TileStyleId[] = ['esri-street', 'esri-topo', 'esri-imagery']
    const next = order[(order.indexOf(tileStyle) + 1) % order.length]
    setTileStyle(next)
  }

  const openStopPhotosLightbox = useCallback(
    (stop: ItineraryStop) => {
      const photos: LightboxPhoto[] = getStopPhotos(stop)
        .map((photo): LightboxPhoto | null => {
          if (!resolveStopImageUrl(photo.url)) return null
          return {
            rawUrl: photo.url,
            alt: photo.alt?.trim() || stop.title,
            attribution: photo.attribution?.trim() || undefined,
          }
        })
        .filter((item): item is LightboxPhoto => item !== null)
      if (photos.length > 0) {
        onOpenPhotoLightbox?.(photos, 0, stop.title)
      }
    },
    [onOpenPhotoLightbox],
  )

  const openAccommodationPhotosLightbox = useCallback(
    (acc: AccommodationInfo) => {
      const photos: LightboxPhoto[] = getAccommodationPhotos(acc)
        .map((photo): LightboxPhoto | null => {
          if (!resolveStopImageUrl(photo.url)) return null
          return {
            rawUrl: photo.url,
            alt: photo.alt?.trim() || acc.name,
            attribution: photo.attribution?.trim() || undefined,
          }
        })
        .filter((item): item is LightboxPhoto => item !== null)
      if (photos.length > 0) {
        onOpenPhotoLightbox?.(photos, 0, acc.name)
      }
    },
    [onOpenPhotoLightbox],
  )

  const openOptionalVisitPhotosLightbox = useCallback(
    (visit: OptionalVisit) => {
      const photos: LightboxPhoto[] = getOptionalVisitPhotos(visit)
        .map((photo): LightboxPhoto | null => {
          if (!resolveStopImageUrl(photo.url)) return null
          return {
            rawUrl: photo.url,
            alt: photo.alt?.trim() || visit.title,
            attribution: photo.attribution?.trim() || undefined,
          }
        })
        .filter((item): item is LightboxPhoto => item !== null)
      if (photos.length > 0) {
        onOpenPhotoLightbox?.(photos, 0, visit.title)
      }
    },
    [onOpenPhotoLightbox],
  )

  const selectedStopSummaryHtml = useMemo(() => {
    if (!selectedEntry || isRichTextEmpty(selectedEntry.stop.summary)) return ''
    return formatRichTextForDisplay(selectedEntry.stop.summary)
  }, [selectedEntry])

  const selectedOptionalSummaryHtml = useMemo(() => {
    if (!activeOptionalVisit || isRichTextEmpty(activeOptionalVisit.visit.summary)) {
      return ''
    }
    return formatRichTextForDisplay(activeOptionalVisit.visit.summary)
  }, [activeOptionalVisit])

  const hasStops = flatVisibleStops.length > 0
  const { tokens } = activePalette
  const isFullTripMapView =
    selectedDayId === 'all' ||
    selectedDayId === 'overview' ||
    selectedDayId === 'bookings' ||
    selectedDayId === 'quick-info' ||
    (selectedDayId === 'optional-visits' && !isOptionalVisitsView)
  const activeDayColor = isOptionalVisitsView
    ? tokens.tertiaryDeep
    : isFullTripMapView
      ? tokens.ink
      : (dayColorMap[selectedDayId] ?? tokens.ink)

  // Prepare data for the active floating info card (Stop, Accommodation, or Optional Visit)
  const stopCardMeta = useMemo(() => {
    if (!isStopCardOpen || !selectedEntry) return null
    const { day, stop } = selectedEntry
    const pinNum = pinNumberMap[stop.id] ?? selectedIndex + 1
    const pinColor =
      pinColorMap[stop.id] ?? dayColorMap[day.id] ?? day.accentColor
    const photos = getStopPhotos(stop)
    const coverPhoto = photos[0]
    const hasCoverPhoto = Boolean(
      coverPhoto?.url &&
        resolveStopImageUrl(coverPhoto.url) &&
        failedPhotoUrl !== coverPhoto.url,
    )
    const badgeLabel =
      day.dayNumber > 0
        ? `Day ${day.dayNumber}`
        : stop.neighborhood?.trim()
          ? `Optional Visit · ${stop.neighborhood.trim()}`
          : 'Optional Visit'
    return {
      stop,
      pinNum,
      pinColor,
      badgeLabel,
      locationLabel: getStopLocationLabel(stop),
      mapsUrl: buildGoogleMapsPlaceUrl(stop),
      coverPhoto,
      photoCount: photos.length,
      hasCoverPhoto,
    }
  }, [
    isStopCardOpen,
    selectedEntry,
    pinNumberMap,
    selectedIndex,
    pinColorMap,
    dayColorMap,
    failedPhotoUrl,
  ])

  const accCardMeta = useMemo(() => {
    if (!activeAccommodation) return null
    const { acc, accStop, roleLabel, color } = activeAccommodation
    const photos = getAccommodationPhotos(acc)
    const coverPhoto = photos[0]
    const hasCoverPhoto = Boolean(
      coverPhoto?.url &&
        resolveStopImageUrl(coverPhoto.url) &&
        failedPhotoUrl !== coverPhoto.url,
    )
    return {
      acc,
      roleLabel,
      color,
      locationLabel: getAccommodationLocationLabel(acc),
      mapsUrl: buildGoogleMapsPlaceUrl(accStop),
      coverPhoto,
      photoCount: photos.length,
      hasCoverPhoto,
    }
  }, [activeAccommodation, failedPhotoUrl])

  const optCardMeta = useMemo(() => {
    if (!activeOptionalVisit) return null
    const { visit, virtualStop } = activeOptionalVisit
    const photos = getOptionalVisitPhotos(visit)
    const coverPhoto = photos[0]
    const hasCoverPhoto = Boolean(
      coverPhoto?.url &&
        resolveStopImageUrl(coverPhoto.url) &&
        failedPhotoUrl !== coverPhoto.url,
    )
    const purposeMeta = getStopPurpose(visit.purpose)
    const cityLabel = getOptionalVisitCityLabel(visit)

    // Find closest planned stop on the currently visible day(s)
    let nearestStop: {
      stopNumber: number
      title: string
      distanceKm: number
    } | null = null
    if (hasOptionalVisitCoords(visit)) {
      for (let i = 0; i < flatVisibleStops.length; i += 1) {
        const entry = flatVisibleStops[i]
        if (
          !Number.isFinite(entry.stop.lat) ||
          !Number.isFinite(entry.stop.lng)
        ) {
          continue
        }
        const dist = haversineKm(
          visit.lat,
          visit.lng,
          entry.stop.lat,
          entry.stop.lng,
        )
        if (!nearestStop || dist < nearestStop.distanceKm) {
          nearestStop = {
            stopNumber: pinNumberMap[entry.stop.id] ?? i + 1,
            title: entry.stop.title,
            distanceKm: dist,
          }
        }
      }
    }

    const distanceFromUser =
      userLocation && hasOptionalVisitCoords(visit)
        ? haversineKm(userLocation.lat, userLocation.lng, visit.lat, visit.lng)
        : null

    return {
      visit,
      purposeMeta,
      cityLabel,
      nearestStop,
      distanceFromUser,
      locationLabel: getOptionalVisitLocationLabel(visit),
      mapsUrl: buildGoogleMapsPlaceUrl(virtualStop),
      coverPhoto,
      photoCount: photos.length,
      hasCoverPhoto,
    }
  }, [
    activeOptionalVisit,
    failedPhotoUrl,
    flatVisibleStops,
    pinNumberMap,
    userLocation,
  ])

  const hasOptionalOverlay = optionalOverlayVisits.length > 0

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#EAE5DC]">
      {/* Leaflet Container */}
      <div
        ref={containerRef}
        id="hokkaido-leaflet-map"
        className="h-full w-full"
        aria-label="Interactive itinerary map"
      />

      {/* Top-Left Compact Map Status — desktop/tablet-landscape only (mobile DaySelectorBar already shows active day) */}
      <div className="pointer-events-none absolute top-3 left-3 z-[420] hidden lg:flex">
        <div className="washi-bar pointer-events-auto inline-flex items-center gap-2 rounded-2xl border px-3 py-2 shadow-sm">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: activeDayColor }}
            aria-hidden="true"
          />
          <span
            className="max-w-[200px] truncate font-display text-xs font-bold"
            style={{ color: tokens.ink }}
          >
            {isOptionalVisitsView
              ? 'Optional Visits'
              : isFullTripMapView
                ? 'Full Trip'
                : visibleDays[0]?.day
                  ? `Day ${visibleDays[0].day.dayNumber} · ${visibleDays[0].day.region}`
                  : 'Map'}
          </span>
          <span className="text-[var(--wada-border-strong)]" aria-hidden="true">
            ·
          </span>
          <span className="shrink-0 font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
            {flatVisibleStops.length}{' '}
            {flatVisibleStops.length === 1 ? 'pin' : 'pins'}
          </span>
        </div>
      </div>

      {/* Top-Right Floating Map Controls: Unified Toolbar + Dedicated My Location Button */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 z-[420] flex flex-col items-end gap-2 sm:top-3 sm:right-3">
        <div className="washi-bar pointer-events-auto inline-flex items-center divide-x divide-[var(--wada-border)] overflow-hidden rounded-2xl border shadow-sm">
          <button
            id="map-fit-route-btn"
            type="button"
            onClick={() => fitToVisibleStops(true)}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold text-[var(--wada-ink)] transition-colors hover:bg-white/80 active:bg-black/5 ${
              compactMobile
                ? 'h-9 min-w-[38px] px-2.5'
                : 'h-11 min-w-[44px] px-3 xl:px-3.5'
            }`}
            title="Fit map to visible pins"
            aria-label={isOptionalVisitsView ? 'Fit pins' : 'Fit route'}
          >
            <Maximize2 className="h-4 w-4 shrink-0" />
            <span
              className={
                compactMobile ? 'hidden' : 'hidden sm:inline lg:hidden xl:inline'
              }
            >
              {isOptionalVisitsView ? 'Fit Pins' : 'Fit Route'}
            </span>
          </button>

          {!isOptionalVisitsView && (
            <button
              id="map-toggle-routes-btn"
              type="button"
              aria-pressed={showRoutes}
              onClick={() => setShowRoutes((v) => !v)}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold transition-colors hover:bg-white/80 active:bg-black/5 ${
                compactMobile
                  ? 'h-9 min-w-[38px] px-2.5'
                  : 'h-11 min-w-[44px] px-3 xl:px-3.5'
              } ${showRoutes ? 'font-bold' : 'text-[var(--wada-ink-muted)]'}`}
              style={
                showRoutes
                  ? {
                      color: activeDayColor,
                      backgroundColor: `color-mix(in srgb, ${activeDayColor} 12%, transparent)`,
                    }
                  : undefined
              }
              title={showRoutes ? 'Hide route lines' : 'Show route lines'}
              aria-label="Toggle route lines"
            >
              <Route className="h-4 w-4 shrink-0" />
              <span
                className={
                  compactMobile
                    ? 'hidden'
                    : 'hidden sm:inline lg:hidden xl:inline'
                }
              >
                Routes
              </span>
            </button>
          )}

          {hasOptionalOverlay && (
            <button
              id="map-toggle-optional-btn"
              type="button"
              aria-pressed={showOptionalPins}
              onClick={() => setShowOptionalPins((v) => !v)}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold transition-colors hover:bg-white/80 active:bg-black/5 ${
                compactMobile
                  ? 'h-9 min-w-[38px] px-2.5'
                  : 'h-11 min-w-[44px] px-3 xl:px-3.5'
              } ${showOptionalPins ? 'font-bold' : 'text-[var(--wada-ink-muted)]'}`}
              style={
                showOptionalPins
                  ? {
                      color: OPTIONAL_PIN_COLOR,
                      backgroundColor: OPTIONAL_PIN_SOFT,
                    }
                  : undefined
              }
              title={
                showOptionalPins
                  ? 'Hide optional visit pins'
                  : 'Show optional visit pins'
              }
              aria-label="Toggle optional visit pins"
            >
              <Bookmark
                className="h-4 w-4 shrink-0"
                fill={showOptionalPins ? 'currentColor' : 'none'}
              />
              <span
                className={
                  compactMobile
                    ? 'hidden'
                    : 'hidden sm:inline lg:hidden xl:inline'
                }
              >
                Optional
              </span>
            </button>
          )}

          <button
            id="map-tile-style-btn"
            type="button"
            onClick={cycleTileStyle}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold text-[var(--wada-ink)] transition-colors hover:bg-white/80 active:bg-black/5 ${
              compactMobile
                ? 'h-9 min-w-[38px] px-2.5'
                : 'h-11 min-w-[44px] px-3 xl:px-3.5'
            }`}
            title={`Map style: ${TILE_STYLES[tileStyle].label}`}
            aria-label="Switch map style"
          >
            <Layers className="h-4 w-4 shrink-0" />
            <span
              className={
                compactMobile ? 'hidden' : 'hidden sm:inline lg:hidden xl:inline'
              }
            >
              {TILE_STYLES[tileStyle].label}
            </span>
          </button>
        </div>

        {/* Dedicated My Location Button (clearly labeled & easy to tap) */}
        <div className="washi-bar pointer-events-auto inline-flex items-center divide-x divide-[var(--wada-border)] overflow-hidden rounded-2xl border shadow-sm">
          <button
            id="map-my-location-btn"
            type="button"
            onClick={handleLocateMe}
            aria-pressed={geoStatus === 'active'}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 text-xs font-bold transition-colors hover:bg-white/85 active:bg-black/5 ${
              compactMobile
                ? 'h-9 px-2.5'
                : 'h-11 min-w-[44px] px-3.5'
            } ${geoStatus === 'active' ? '' : 'text-[var(--wada-ink)]'}`}
            style={
              geoStatus === 'active'
                ? {
                    color: USER_LOC_COLOR,
                    backgroundColor: USER_LOC_SOFT,
                  }
                : undefined
            }
            title="Show my current location on the map"
            aria-label="Show my current location"
          >
            {geoStatus === 'locating' ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin"
                style={{ color: USER_LOC_COLOR }}
              />
            ) : geoStatus === 'active' ? (
              <LocateFixed className="h-4 w-4 shrink-0" />
            ) : (
              <Locate className="h-4 w-4 shrink-0" />
            )}
            <span>
              {geoStatus === 'locating'
                ? 'Locating...'
                : compactMobile
                  ? 'Locate'
                  : 'My Location'}
            </span>
          </button>

          {geoStatus === 'active' && (
            <button
              id="map-clear-location-btn"
              type="button"
              onClick={handleStopLocation}
              className={`inline-flex cursor-pointer items-center justify-center text-[var(--wada-ink-muted)] transition-colors hover:bg-white/85 hover:text-[var(--wada-ink)] active:bg-black/5 ${
                compactMobile ? 'h-9 w-9' : 'h-11 w-11'
              }`}
              title="Hide my location"
              aria-label="Hide my location"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Plain-English Geolocation Error Notice */}
        {geoError && (
          <div
            role="alert"
            data-testid="map-geo-error"
            className="washi-bar pointer-events-auto flex max-w-[280px] items-start gap-2 rounded-2xl border border-amber-300/80 bg-amber-50/95 px-3 py-2 text-xs text-amber-950 shadow-md sm:max-w-[320px]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span className="min-w-0 flex-1 leading-snug font-medium">
              {geoError}
            </span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="-mt-1 -mr-1.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-amber-800 hover:bg-amber-900/10"
              aria-label="Dismiss location notice"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Floating Info Card (wide, unblocked, unified with stepper) */}
      {isAnyInfoCardOpen && (
        <div className="pointer-events-none absolute inset-x-2.5 bottom-4 z-[450] flex max-h-[56%] justify-center sm:inset-x-3 sm:bottom-5">
          {compactMobile ? (
            /* Compact single-row pill in phone portrait Split view (full details already visible in Timeline below) */
            <div
              ref={infoCardRef}
              data-testid="map-info-card-compact"
              className="washi-bar pointer-events-auto flex w-full items-center gap-2 rounded-2xl border px-2.5 py-1.5 shadow-lg"
            >
              {stopCardMeta ? (
                <>
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-display text-[0.6875rem] font-bold text-white"
                    style={{ backgroundColor: stopCardMeta.pinColor }}
                  >
                    {stopCardMeta.pinNum}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-display text-xs font-bold text-[var(--wada-ink)]">
                    {stopCardMeta.stop.title}
                  </span>
                  <a
                    href={stopCardMeta.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/6"
                    style={{ color: tokens.secondaryDeep }}
                    aria-label="Open in Google Maps"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </>
              ) : accCardMeta ? (
                <>
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: accCardMeta.color }}
                  >
                    <BedDouble className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-display text-xs font-bold text-[var(--wada-ink)]">
                    {accCardMeta.acc.name}
                  </span>
                  <a
                    href={accCardMeta.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/6"
                    style={{ color: tokens.secondaryDeep }}
                    aria-label="Open in Google Maps"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </>
              ) : optCardMeta ? (
                <>
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: OPTIONAL_PIN_COLOR }}
                  >
                    <Bookmark className="h-3.5 w-3.5" fill="currentColor" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-xs font-bold text-[var(--wada-ink)]">
                      {optCardMeta.visit.title}
                    </div>
                    {optCardMeta.nearestStop && (
                      <div className="truncate text-[0.625rem] font-semibold text-[#6D28D9]">
                        {formatShortDistance(optCardMeta.nearestStop.distanceKm)}{' '}
                        from #{optCardMeta.nearestStop.stopNumber}
                      </div>
                    )}
                  </div>
                  <a
                    href={optCardMeta.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/6"
                    style={{ color: tokens.secondaryDeep }}
                    aria-label="Open in Google Maps"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </>
              ) : null}
              <button
                type="button"
                onClick={dismissInfoCard}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink-muted)] transition-colors hover:bg-black/6 hover:text-[var(--wada-ink)]"
                aria-label="Close place details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : stopCardMeta ? (
            /* Full-width Stop Info Card */
            <div
              ref={infoCardRef}
              data-testid="map-info-card"
              onWheel={(e) => e.stopPropagation()}
              className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--wada-border-strong)] bg-[rgba(255,253,249,0.97)] shadow-[0_14px_34px_-8px_rgba(var(--wada-ink-rgb),0.26)] backdrop-blur-xl lg:max-w-[500px]"
            >
              <div
                className="h-[3px] w-full shrink-0"
                style={{ backgroundColor: stopCardMeta.pinColor }}
                aria-hidden="true"
              />

              {/* Card Header: Stop #, Day, Full Place Name, Address & Close */}
              <div className="flex shrink-0 items-start gap-2.5 px-3.5 pt-3 pb-2">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white shadow-2xs"
                  style={{ backgroundColor: stopCardMeta.pinColor }}
                  aria-label={`Stop ${stopCardMeta.pinNum}`}
                >
                  {stopCardMeta.pinNum}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                    {stopCardMeta.badgeLabel}
                  </div>
                  <h3 className="font-display text-[0.9375rem] leading-snug font-bold text-[var(--wada-ink)]">
                    {formatNoOrphans(stopCardMeta.stop.title, {
                      mode: 'title',
                    })}
                  </h3>
                  {stopCardMeta.locationLabel && (
                    <p className="mt-0.5 line-clamp-1 text-xs leading-snug text-[var(--wada-ink-muted)]">
                      {formatNoOrphans(stopCardMeta.locationLabel, {
                        mode: 'body',
                      })}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={dismissInfoCard}
                  className="-mt-1 -mr-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--wada-ink-muted)] transition-colors hover:bg-black/6 hover:text-[var(--wada-ink)] active:bg-black/10"
                  aria-label="Close place details"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Card Body: Photo + Scrollable Description (side-by-side when both exist) */}
              {(stopCardMeta.hasCoverPhoto || selectedStopSummaryHtml) && (
                <div className="min-h-0 flex-1 overflow-hidden px-3.5 pb-2.5">
                  <div
                    className={
                      stopCardMeta.hasCoverPhoto && selectedStopSummaryHtml
                        ? 'flex items-start gap-3'
                        : ''
                    }
                  >
                    {stopCardMeta.hasCoverPhoto && stopCardMeta.coverPhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          openStopPhotosLightbox(stopCardMeta.stop)
                        }
                        aria-label={`View full size photo of ${stopCardMeta.stop.title}`}
                        className={`group relative block shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/5 ${
                          selectedStopSummaryHtml
                            ? 'h-[88px] w-[108px] sm:h-[96px] sm:w-[126px]'
                            : 'h-[108px] w-full'
                        }`}
                      >
                        <StopPhotoImg
                          rawUrl={stopCardMeta.coverPhoto.url}
                          alt={
                            stopCardMeta.coverPhoto.alt?.trim() ||
                            stopCardMeta.stop.title
                          }
                          loading="lazy"
                          onFinalError={() =>
                            setFailedPhotoUrl(
                              stopCardMeta.coverPhoto?.url ?? null,
                            )
                          }
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                        {stopCardMeta.photoCount > 1 && (
                          <span className="absolute right-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold text-white">
                            1 / {stopCardMeta.photoCount}
                          </span>
                        )}
                      </button>
                    )}

                    {selectedStopSummaryHtml && (
                      <div
                        className="overview-richtext popup-richtext thin-scrollbar min-w-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-1"
                        dangerouslySetInnerHTML={{
                          __html: selectedStopSummaryHtml,
                        }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Card Footer: Unified Stop Stepper + Open Google Maps */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--wada-border)] bg-[var(--wada-surface-subtle)]/70 px-2.5 py-1.5">
                {flatVisibleStops.length > 1 ? (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      id="map-prev-stop-btn"
                      type="button"
                      onClick={() => handleStep(-1)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink)] transition-colors hover:bg-black/6 active:bg-black/10"
                      aria-label="Previous stop"
                    >
                      <ChevronLeft className="h-4.5 w-4.5" />
                    </button>
                    <span className="shrink-0 px-1 text-center font-mono-code text-xs font-semibold whitespace-nowrap text-[var(--wada-ink-soft)]">
                      {selectedIndex + 1} / {flatVisibleStops.length}
                    </span>
                    <button
                      id="map-next-stop-btn"
                      type="button"
                      onClick={() => handleStep(1)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink)] transition-colors hover:bg-black/6 active:bg-black/10"
                      aria-label="Next stop"
                    >
                      <ChevronRight className="h-4.5 w-4.5" />
                    </button>
                  </div>
                ) : (
                  <div />
                )}

                <a
                  href={stopCardMeta.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap transition-all hover:brightness-95 active:scale-[0.98]"
                  style={{
                    backgroundColor: tokens.secondarySoft,
                    color: tokens.secondaryDeep,
                  }}
                >
                  <span>Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            </div>
          ) : accCardMeta ? (
            /* Full-width Accommodation Info Card */
            <div
              ref={infoCardRef}
              data-testid="map-info-card-accommodation"
              onWheel={(e) => e.stopPropagation()}
              className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--wada-border-strong)] bg-[rgba(255,253,249,0.97)] shadow-[0_14px_34px_-8px_rgba(var(--wada-ink-rgb),0.26)] backdrop-blur-xl lg:max-w-[500px]"
            >
              <div
                className="h-[3px] w-full shrink-0"
                style={{ backgroundColor: accCardMeta.color }}
                aria-hidden="true"
              />

              <div className="flex shrink-0 items-start gap-2.5 px-3.5 pt-3 pb-2">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-2xs"
                  style={{ backgroundColor: accCardMeta.color }}
                  aria-hidden="true"
                >
                  <BedDouble className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <div
                    className="text-[0.6875rem] font-bold tracking-wide uppercase"
                    style={{ color: accCardMeta.color }}
                  >
                    {accCardMeta.roleLabel}
                  </div>
                  <h3 className="font-display text-[0.9375rem] leading-snug font-bold text-[var(--wada-ink)]">
                    {formatNoOrphans(accCardMeta.acc.name, { mode: 'title' })}
                  </h3>
                  {accCardMeta.acc.dates && (
                    <div className="mt-0.5 text-xs font-semibold text-[var(--wada-ink-soft)]">
                      {formatNoOrphans(accCardMeta.acc.dates, { mode: 'body' })}
                      {accCardMeta.acc.nights
                        ? ` · ${accCardMeta.acc.nights}`
                        : ''}
                    </div>
                  )}
                  {accCardMeta.locationLabel && (
                    <p className="mt-0.5 line-clamp-1 text-xs leading-snug text-[var(--wada-ink-muted)]">
                      {formatNoOrphans(accCardMeta.locationLabel, {
                        mode: 'body',
                      })}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={dismissInfoCard}
                  className="-mt-1 -mr-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--wada-ink-muted)] transition-colors hover:bg-black/6 hover:text-[var(--wada-ink)] active:bg-black/10"
                  aria-label="Close accommodation details"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {accCardMeta.hasCoverPhoto && accCardMeta.coverPhoto && (
                <div className="px-3.5 pb-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      openAccommodationPhotosLightbox(accCardMeta.acc)
                    }
                    aria-label={`View full size photo of ${accCardMeta.acc.name}`}
                    className="group relative block h-[104px] w-full cursor-zoom-in overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/5"
                  >
                    <StopPhotoImg
                      rawUrl={accCardMeta.coverPhoto.url}
                      alt={
                        accCardMeta.coverPhoto.alt?.trim() ||
                        accCardMeta.acc.name
                      }
                      loading="lazy"
                      onFinalError={() =>
                        setFailedPhotoUrl(accCardMeta.coverPhoto?.url ?? null)
                      }
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    {accCardMeta.photoCount > 1 && (
                      <span className="absolute right-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold text-white">
                        1 / {accCardMeta.photoCount}
                      </span>
                    )}
                  </button>
                </div>
              )}

              <div className="flex shrink-0 items-center justify-end border-t border-[var(--wada-border)] bg-[var(--wada-surface-subtle)]/70 px-3 py-1.5">
                <a
                  href={accCardMeta.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap transition-all hover:brightness-95 active:scale-[0.98]"
                  style={{
                    backgroundColor: tokens.secondarySoft,
                    color: tokens.secondaryDeep,
                  }}
                >
                  <span>Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            </div>
          ) : optCardMeta ? (
            /* Full-width Optional Visit Info Card (overlay pin on day/trip maps) */
            <div
              ref={infoCardRef}
              data-testid="map-info-card-optional"
              onWheel={(e) => e.stopPropagation()}
              className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--wada-border-strong)] bg-[rgba(255,253,249,0.97)] shadow-[0_14px_34px_-8px_rgba(var(--wada-ink-rgb),0.26)] backdrop-blur-xl lg:max-w-[500px]"
            >
              <div
                className="h-[3px] w-full shrink-0"
                style={{ backgroundColor: OPTIONAL_PIN_COLOR }}
                aria-hidden="true"
              />

              {/* Card Header: Violet Bookmark Icon, Optional Label, Title, Address & Close */}
              <div className="flex shrink-0 items-start gap-2.5 px-3.5 pt-3 pb-2">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-2xs"
                  style={{ backgroundColor: OPTIONAL_PIN_COLOR }}
                  aria-hidden="true"
                >
                  <Bookmark className="h-3.5 w-3.5" fill="currentColor" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[0.6875rem] font-bold tracking-wide uppercase"
                      style={{ color: OPTIONAL_PIN_COLOR }}
                    >
                      Optional Visit
                    </span>
                    {optCardMeta.purposeMeta && (
                      <>
                        <span
                          className="text-[0.6875rem] text-[var(--wada-border-strong)]"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-[0.6875rem] font-semibold text-[var(--wada-ink-soft)]">
                          {optCardMeta.purposeMeta.label}
                        </span>
                      </>
                    )}
                    {optCardMeta.cityLabel && (
                      <>
                        <span
                          className="text-[0.6875rem] text-[var(--wada-border-strong)]"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                          {optCardMeta.cityLabel}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-[0.9375rem] leading-snug font-bold text-[var(--wada-ink)]">
                    {formatNoOrphans(optCardMeta.visit.title, {
                      mode: 'title',
                    })}
                  </h3>
                  {optCardMeta.locationLabel && (
                    <p className="mt-0.5 line-clamp-1 text-xs leading-snug text-[var(--wada-ink-muted)]">
                      {formatNoOrphans(optCardMeta.locationLabel, {
                        mode: 'body',
                      })}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={dismissInfoCard}
                  className="-mt-1 -mr-1.5 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--wada-ink-muted)] transition-colors hover:bg-black/6 hover:text-[var(--wada-ink)] active:bg-black/10"
                  aria-label="Close optional visit details"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Proximity Pills: Distance to nearest planned stop & user's live location */}
              {(optCardMeta.nearestStop ||
                optCardMeta.distanceFromUser !== null) && (
                <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-3.5 pb-2">
                  {optCardMeta.nearestStop && (
                    <span
                      data-testid="optional-nearest-stop-distance"
                      className="inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold"
                      style={{
                        backgroundColor: OPTIONAL_PIN_SOFT,
                        color: OPTIONAL_PIN_COLOR,
                      }}
                    >
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {formatShortDistance(optCardMeta.nearestStop.distanceKm)}{' '}
                        from Stop #{optCardMeta.nearestStop.stopNumber} (
                        {optCardMeta.nearestStop.title})
                      </span>
                    </span>
                  )}
                  {optCardMeta.distanceFromUser !== null && (
                    <span
                      data-testid="optional-user-distance"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold"
                      style={{
                        backgroundColor: USER_LOC_SOFT,
                        color: USER_LOC_COLOR,
                      }}
                    >
                      <LocateFixed className="h-3 w-3 shrink-0" />
                      <span>
                        {formatShortDistance(optCardMeta.distanceFromUser)} from
                        you
                      </span>
                    </span>
                  )}
                </div>
              )}

              {/* Card Body: Photo + Scrollable Description */}
              {(optCardMeta.hasCoverPhoto || selectedOptionalSummaryHtml) && (
                <div className="min-h-0 flex-1 overflow-hidden px-3.5 pb-2.5">
                  <div
                    className={
                      optCardMeta.hasCoverPhoto && selectedOptionalSummaryHtml
                        ? 'flex items-start gap-3'
                        : ''
                    }
                  >
                    {optCardMeta.hasCoverPhoto && optCardMeta.coverPhoto && (
                      <button
                        type="button"
                        onClick={() =>
                          openOptionalVisitPhotosLightbox(optCardMeta.visit)
                        }
                        aria-label={`View full size photo of ${optCardMeta.visit.title}`}
                        className={`group relative block shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/5 ${
                          selectedOptionalSummaryHtml
                            ? 'h-[84px] w-[104px] sm:h-[96px] sm:w-[126px]'
                            : 'h-[92px] w-full sm:h-[104px]'
                        }`}
                      >
                        <StopPhotoImg
                          rawUrl={optCardMeta.coverPhoto.url}
                          alt={
                            optCardMeta.coverPhoto.alt?.trim() ||
                            optCardMeta.visit.title
                          }
                          loading="lazy"
                          onFinalError={() =>
                            setFailedPhotoUrl(
                              optCardMeta.coverPhoto?.url ?? null,
                            )
                          }
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                        {optCardMeta.photoCount > 1 && (
                          <span className="absolute right-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold text-white">
                            1 / {optCardMeta.photoCount}
                          </span>
                        )}
                      </button>
                    )}

                    {selectedOptionalSummaryHtml && (
                      <div
                        className="overview-richtext popup-richtext thin-scrollbar min-w-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-1"
                        dangerouslySetInnerHTML={{
                          __html: selectedOptionalSummaryHtml,
                        }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Card Footer */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--wada-border)] bg-[var(--wada-surface-subtle)]/70 px-3 py-1.5">
                <span className="truncate text-[0.6875rem] font-medium text-[var(--wada-ink-muted)]">
                  Saved idea · not in daily route
                </span>
                <a
                  href={optCardMeta.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap transition-all hover:brightness-95 active:scale-[0.98]"
                  style={{
                    backgroundColor: tokens.secondarySoft,
                    color: tokens.secondaryDeep,
                  }}
                >
                  <span>Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Minimal Bottom Stepper Pill when no info card is open (full Map view & desktop) */}
      {hasStops && !isAnyInfoCardOpen && !compactMobile && (
        <div className="pointer-events-none absolute inset-x-3 bottom-4 z-[420] flex justify-center sm:bottom-5">
          <div className="washi-bar pointer-events-auto flex w-full max-w-[320px] items-center justify-between gap-1 rounded-2xl border p-1 shadow-md">
            <button
              id="map-prev-stop-btn"
              type="button"
              onClick={() => handleStep(-1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink)] transition-colors hover:bg-black/6 active:bg-black/10"
              aria-label="Previous stop"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>

            <span className="truncate px-1.5 text-xs font-semibold text-[var(--wada-ink-soft)]">
              Tap a pin · {flatVisibleStops.length}{' '}
              {isOptionalVisitsView
                ? flatVisibleStops.length === 1
                  ? 'place'
                  : 'places'
                : flatVisibleStops.length === 1
                  ? 'stop'
                  : 'stops'}
            </span>

            <button
              id="map-next-stop-btn"
              type="button"
              onClick={() => handleStep(1)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink)] transition-colors hover:bg-black/6 active:bg-black/10"
              aria-label="Next stop"
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
