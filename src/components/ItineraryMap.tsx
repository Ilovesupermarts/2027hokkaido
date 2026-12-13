import L from 'leaflet'
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  Maximize2,
  Route,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TRANSIT_MODE_LABEL } from '../data/categories'
import type { PrecomputedRoadLeg } from '../data/routes'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type {
  AccommodationInfo,
  ItineraryDay,
  ItineraryStop,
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
  getStopImageFallbackUrl,
  getStopPhotos,
  resolveStopImageUrl,
} from '../utils/stopImages'
import { formatNoOrphans, formatRichTextForDisplay } from '../utils/typography'
import type { LightboxPhoto } from './PhotoLightbox'

type TileStyleId = 'esri-street' | 'esri-topo' | 'esri-imagery'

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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function buildPopupHtml(
  stop: ItineraryStop,
  dayNumber: number,
  pinNumber: number,
  pinColor: string,
  palette: SeasonalPalette,
): string {
  const t = palette.tokens
  const mapsUrl = buildGoogleMapsPlaceUrl(stop)
  const loc = getStopLocationLabel(stop)
  const stopPhotos = getStopPhotos(stop)
  const coverPhoto = stopPhotos[0]
  const headerImgUrl = resolveStopImageUrl(coverPhoto?.url)
  const fallbackImgUrl = getStopImageFallbackUrl(coverPhoto?.url)
  const photoCount = stopPhotos.length
  const summaryHtml = !isRichTextEmpty(stop.summary)
    ? formatRichTextForDisplay(stop.summary)
    : ''
  const imgErrorHandler =
    fallbackImgUrl && fallbackImgUrl !== headerImgUrl
      ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${escapeHtml(fallbackImgUrl)}';}else{this.parentElement.style.display='none';}`
      : `this.parentElement.style.display='none'`

  const badgeLabel =
    dayNumber > 0
      ? `Day ${dayNumber}`
      : stop.neighborhood?.trim()
        ? `Optional Visit · ${stop.neighborhood.trim()}`
        : 'Optional Visit'

  return `
    <div style="padding: 12px 14px; font-family: Inter, sans-serif; border-top: 3px solid ${pinColor};">
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
        <span style="display:inline-flex; align-items:center; justify-content:center; width:1.375rem; height:1.375rem; border-radius:9999px; background:${pinColor}; color:#fff; font-weight:700; font-size:0.6875rem; flex-shrink:0;">
          ${pinNumber}
        </span>
        <span style="font-size:0.6875rem; font-weight:600; color:${t.inkMuted};">
          ${escapeHtml(badgeLabel)}
        </span>
      </div>
      <div style="font-weight:700; font-size:0.875rem; color:${t.ink}; line-height:1.3; text-wrap:balance; hyphens:none;">
        ${escapeHtml(formatNoOrphans(stop.title, { mode: 'title' }))}
      </div>
      ${
        loc
          ? `<div style="font-size:0.6875rem; color:${t.inkMuted}; margin-top:2px; text-wrap:pretty; hyphens:none;">${escapeHtml(formatNoOrphans(loc, { mode: 'body' }))}</div>`
          : ''
      }
      ${
        headerImgUrl
          ? `<div data-lightbox-stop-id="${escapeHtml(stop.id)}" role="button" tabindex="0" aria-label="View full size photo of ${escapeHtml(stop.title)}" style="position:relative; margin-top:8px; cursor:zoom-in;"><img src="${escapeHtml(headerImgUrl)}" alt="${escapeHtml(coverPhoto?.alt?.trim() || stop.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="${imgErrorHandler}" style="width:100%; height:92px; object-fit:cover; border-radius:8px; display:block; border:1px solid ${t.border};" />${
              photoCount > 1
                ? `<span style="position:absolute; right:6px; bottom:6px; background:rgba(0,0,0,0.58); color:#fff; font-size:0.625rem; font-weight:600; padding:1px 6px; border-radius:9999px;">1 / ${photoCount}</span>`
                : ''
            }</div>`
          : ''
      }
      ${
        summaryHtml
          ? `<div class="overview-richtext popup-richtext thin-scrollbar" style="margin:8px 0 10px 0;">${summaryHtml}</div>`
          : ''
      }
      <div style="display:flex; align-items:center; justify-content:flex-end; border-top:1px solid ${t.border}; padding-top:8px; margin-top:8px;">
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="font-size:0.6875rem; font-weight:700; color:${t.secondaryDeep}; text-decoration:none;">
          Open Google Maps ↗
        </a>
      </div>
    </div>
  `
}

function buildAccommodationPopupHtml(
  acc: AccommodationInfo,
  accStop: ItineraryStop,
  roleLabel: string,
  pinColor: string,
  palette: SeasonalPalette,
): string {
  const t = palette.tokens
  const mapsUrl = buildGoogleMapsPlaceUrl(accStop)
  const loc = getAccommodationLocationLabel(acc)
  const accPhotos = getAccommodationPhotos(acc)
  const coverPhoto = accPhotos[0]
  const headerImgUrl = resolveStopImageUrl(coverPhoto?.url)
  const fallbackImgUrl = getStopImageFallbackUrl(coverPhoto?.url)
  const photoCount = accPhotos.length
  const imgErrorHandler =
    fallbackImgUrl && fallbackImgUrl !== headerImgUrl
      ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${escapeHtml(fallbackImgUrl)}';}else{this.parentElement.style.display='none';}`
      : `this.parentElement.style.display='none'`

  return `
    <div style="padding: 12px 14px; font-family: Inter, sans-serif; border-top: 3px solid ${pinColor};">
      <div style="font-size:0.65rem; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; color:${pinColor}; margin-bottom:4px;">
        ${escapeHtml(roleLabel)}
      </div>
      <div style="font-weight:700; font-size:0.875rem; color:${t.ink}; line-height:1.3; text-wrap:balance; hyphens:none;">
        ${escapeHtml(formatNoOrphans(acc.name, { mode: 'title' }))}
      </div>
      ${
        acc.dates
          ? `<div style="font-size:0.6875rem; font-weight:600; color:${t.inkSoft}; margin-top:3px;">${escapeHtml(formatNoOrphans(acc.dates, { mode: 'body' }))}${acc.nights ? ` · ${escapeHtml(acc.nights)}` : ''}</div>`
          : ''
      }
      ${
        loc
          ? `<div style="font-size:0.6875rem; color:${t.inkMuted}; margin-top:2px; text-wrap:pretty; hyphens:none;">${escapeHtml(formatNoOrphans(loc, { mode: 'body' }))}</div>`
          : ''
      }
      ${
        headerImgUrl
          ? `<div data-lightbox-acc-id="${escapeHtml(acc.id)}" role="button" tabindex="0" aria-label="View full size photo of ${escapeHtml(acc.name)}" style="position:relative; margin-top:8px; cursor:zoom-in;"><img src="${escapeHtml(headerImgUrl)}" alt="${escapeHtml(coverPhoto?.alt?.trim() || acc.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="${imgErrorHandler}" style="width:100%; height:92px; object-fit:cover; border-radius:8px; display:block; border:1px solid ${t.border};" />${
              photoCount > 1
                ? `<span style="position:absolute; right:6px; bottom:6px; background:rgba(0,0,0,0.58); color:#fff; font-size:0.625rem; font-weight:600; padding:1px 6px; border-radius:9999px;">1 / ${photoCount}</span>`
                : ''
            }</div>`
          : ''
      }
      <div style="display:flex; align-items:center; justify-content:flex-end; border-top:1px solid ${t.border}; padding-top:8px; margin-top:8px;">
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="font-size:0.6875rem; font-weight:700; color:${t.secondaryDeep}; text-decoration:none;">
          Open Google Maps ↗
        </a>
      </div>
    </div>
  `
}

export function ItineraryMap({
  visibleDays,
  allDays,
  accommodations,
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
  const mapRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const routeLayerRef = useRef<L.LayerGroup | null>(null)
  const markerLayerRef = useRef<L.LayerGroup | null>(null)
  const markersByIdRef = useRef<Record<string, L.Marker>>({})
  const wasVisibleRef = useRef<boolean>(isVisible)
  const prevCompactMobileRef = useRef<boolean>(compactMobile)
  const pendingFitRef = useRef<boolean>(false)
  const onOpenPhotoLightboxRef = useRef(onOpenPhotoLightbox)
  const flatVisibleStopsRef = useRef<{ day: ItineraryDay; stop: ItineraryStop }[]>([])
  const accommodationsRef = useRef<AccommodationInfo[]>(accommodations)

  const [tileStyle, setTileStyle] = useState<TileStyleId>('esri-street')
  const [showRoutes, setShowRoutes] = useState(true)
  const [gmapsKeyRev, setGmapsKeyRev] = useState(0)

  useEffect(() => {
    onOpenPhotoLightboxRef.current = onOpenPhotoLightbox
  }, [onOpenPhotoLightbox])

  useEffect(() => {
    accommodationsRef.current = accommodations
  }, [accommodations])

  useEffect(() => {
    return subscribeGoogleMapsKeyChange(() => {
      clearDynamicRouteCache()
      setGmapsKeyRev((r) => r + 1)
    })
  }, [])

  const flatVisibleStops = useMemo(
    () =>
      visibleDays.flatMap(({ day, stops }) =>
        stops.map((stop) => ({ day, stop })),
      ),
    [visibleDays],
  )

  useEffect(() => {
    flatVisibleStopsRef.current = flatVisibleStops
  }, [flatVisibleStops])

  const selectedIndex = useMemo(
    () => flatVisibleStops.findIndex((entry) => entry.stop.id === selectedStopId),
    [flatVisibleStops, selectedStopId],
  )

  const selectedEntry =
    selectedIndex >= 0 ? flatVisibleStops[selectedIndex] : null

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

    L.control.zoom({ position: 'bottomright' }).addTo(map)

    const defaultCfg = TILE_STYLES['esri-street']
    const initialTile = L.tileLayer(defaultCfg.url, {
      attribution: defaultCfg.attribution,
      maxZoom: 19,
      maxNativeZoom: defaultCfg.maxNativeZoom,
    }).addTo(map)

    tileLayerRef.current = initialTile
    routeLayerRef.current = L.layerGroup().addTo(map)
    markerLayerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    let popupListenerController: AbortController | null = null

    const handlePopupOpen = (e: L.PopupEvent) => {
      popupListenerController?.abort()
      popupListenerController = new AbortController()
      const { signal } = popupListenerController

      const popupEl = e.popup.getElement()
      const trigger = popupEl?.querySelector<HTMLElement>(
        '[data-lightbox-stop-id], [data-lightbox-acc-id]',
      )
      if (!trigger) return

      const openForTrigger = (ev: Event) => {
        ev.preventDefault()
        ev.stopPropagation()

        const stopId = trigger.dataset.lightboxStopId
        if (stopId) {
          const entry = flatVisibleStopsRef.current.find(
            (item) => item.stop.id === stopId,
          )
          if (!entry) return
          const photos: LightboxPhoto[] = getStopPhotos(entry.stop)
            .map((photo): LightboxPhoto | null => {
              if (!resolveStopImageUrl(photo.url)) return null
              return {
                rawUrl: photo.url,
                alt: photo.alt?.trim() || entry.stop.title,
                attribution: photo.attribution?.trim() || undefined,
              }
            })
            .filter((item): item is LightboxPhoto => item !== null)
          if (photos.length > 0) {
            onOpenPhotoLightboxRef.current?.(photos, 0, entry.stop.title)
          }
          return
        }

        const accId = trigger.dataset.lightboxAccId
        if (accId) {
          const acc = accommodationsRef.current.find((item) => item.id === accId)
          if (!acc) return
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
            onOpenPhotoLightboxRef.current?.(photos, 0, acc.name)
          }
        }
      }

      trigger.addEventListener('click', openForTrigger, { signal })
      trigger.addEventListener(
        'keydown',
        (ev: KeyboardEvent) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            openForTrigger(ev)
          }
        },
        { signal },
      )
    }

    const handlePopupClose = () => {
      popupListenerController?.abort()
      popupListenerController = null
    }

    map.on('popupopen', handlePopupOpen)
    map.on('popupclose', handlePopupClose)

    const resizeObserver = new ResizeObserver(() => {
      const el = containerRef.current
      if (!el || el.clientWidth <= 0 || el.clientHeight <= 0) return
      map.invalidateSize({ animate: false })
    })
    resizeObserver.observe(containerRef.current)

    return () => {
      popupListenerController?.abort()
      map.off('popupopen', handlePopupOpen)
      map.off('popupclose', handlePopupClose)
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      routeLayerRef.current = null
      markerLayerRef.current = null
      markersByIdRef.current = {}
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

      if (pts.length === 1) {
        map.setView(pts[0], 14, { animate: canAnimate })
        return
      }

      const bounds = L.latLngBounds(pts)
      map.fitBounds(bounds, {
        paddingTopLeft: [48, 68],
        paddingBottomRight: [48, 86],
        maxZoom: 14,
        animate: canAnimate,
      })
    },
    [flatVisibleStops, visibleDays, accommodations, allDays, selectedDayId],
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
          popupAnchor: [0, isOverview ? -32 : -36],
        })

        const marker = L.marker([stop.lat, stop.lng], {
          icon,
          zIndexOffset: pinNum,
        })

        marker.bindTooltip(`<strong>#${pinNum} ${escapeHtml(stop.title)}</strong>`, {
          direction: 'top',
          offset: [0, isOverview ? -30 : -34],
          opacity: 0.96,
        })

        marker.bindPopup(
          buildPopupHtml(stop, day.dayNumber, pinNum, pinColor, activePalette),
          {
            closeButton: true,
            autoPanPaddingTopLeft: L.point(24, 68),
            autoPanPaddingBottomRight: L.point(24, 90),
          },
        )

        marker.on('click', () => {
          onSelectStopFromMap(stop)
        })
        marker.on('mouseover', () => {
          onHoverStop(stop.id)
        })
        marker.on('mouseout', () => {
          onHoverStop(null)
        })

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
            popupAnchor: [0, -36],
          })

          const marker = L.marker([coords.lat, coords.lng], {
            icon,
            zIndexOffset: 50,
          })
          marker.bindTooltip(
            `<strong>Stay: ${escapeHtml(entry.acc.name)}</strong>`,
            {
              direction: 'top',
              offset: [0, -34],
              opacity: 0.96,
            },
          )
          marker.bindPopup(
            buildAccommodationPopupHtml(
              entry.acc,
              accStop,
              entry.roleLabel,
              entry.color,
              activePalette,
            ),
            {
              closeButton: true,
              autoPanPaddingTopLeft: L.point(24, 68),
              autoPanPaddingBottomRight: L.point(24, 90),
            },
          )
          marker.addTo(markerLayer)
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

  // Sync active/hovered pin visual elevation in-place without closing popups
  useEffect(() => {
    for (const [stopId, marker] of Object.entries(markersByIdRef.current)) {
      const pinEl = marker.getElement()?.querySelector('.hokkaido-pin')
      const isSelected = stopId === selectedStopId
      const isHovered = stopId === hoveredStopId
      const baseZ = pinNumberMap[stopId] ?? 1

      if (pinEl) {
        pinEl.classList.toggle('hokkaido-pin--active', isSelected)
        pinEl.classList.toggle('hokkaido-pin--hovered', isHovered && !isSelected)
      }
      marker.setZIndexOffset(isSelected ? 1000 : isHovered ? 500 : baseZ)
    }
  }, [selectedStopId, hoveredStopId, visibleDays, pinNumberMap])

  // Fit bounds when day changes or user clicks Fit Route
  useEffect(() => {
    fitToVisibleStops(true)
  }, [selectedDayId, fitTrigger, fitToVisibleStops])

  // Focus selected stop & open its popup safely (guards against Leaflet flyTo() NaN on 0x0 hidden containers)
  useEffect(() => {
    const map = mapRef.current
    const el = containerRef.current
    const wasVisible = wasVisibleRef.current
    const compactChanged = prevCompactMobileRef.current !== compactMobile
    wasVisibleRef.current = isVisible
    prevCompactMobileRef.current = compactMobile

    if (!map || !el || !isVisible) return

    // If map just became visible with no selected stop and a fit was deferred, apply it now
    if (!selectedStopId) {
      if (!wasVisible && pendingFitRef.current) {
        const rafId = window.requestAnimationFrame(() => {
          fitToVisibleStops(false)
        })
        return () => window.cancelAnimationFrame(rafId)
      }
      return
    }

    const entry = flatVisibleStops.find((e) => e.stop.id === selectedStopId)
    if (
      !entry ||
      !Number.isFinite(entry.stop.lat) ||
      !Number.isFinite(entry.stop.lng)
    ) {
      return
    }

    pendingFitRef.current = false
    const targetLatLng: [number, number] = [entry.stop.lat, entry.stop.lng]
    const minZoom =
      selectedDayId === 'all' ||
      selectedDayId === 'overview' ||
      selectedDayId === 'bookings' ||
      selectedDayId === 'quick-info' ||
      selectedDayId === 'optional-visits'
        ? 12
        : 14

    const computePopupCenteredLatLng = (
      zoom: number,
      viewportHeight: number,
    ): [number, number] => {
      // Shift map center slightly north so the pin sits in the lower-middle and the
      // popup (with header thumbnail) has ample room below the top floating controls.
      const offsetY = Math.min(135, Math.max(48, Math.round(viewportHeight * 0.24)))
      const projected = map.project(targetLatLng, zoom)
      const shifted = map.unproject(
        L.point(projected.x, projected.y - offsetY),
        zoom,
      )
      return [shifted.lat, shifted.lng]
    }

    const applyInstantFocus = () => {
      if (el.clientWidth <= 0 || el.clientHeight <= 0) return
      map.invalidateSize({ animate: false })
      const curZoom = Number.isFinite(map.getZoom()) ? map.getZoom() : minZoom
      const targetZoom = Math.min(18, Math.max(curZoom, minZoom))
      const focusLatLng = computePopupCenteredLatLng(targetZoom, el.clientHeight)
      map.setView(focusLatLng, targetZoom, { animate: false })
      const marker = markersByIdRef.current[selectedStopId]
      if (marker && !marker.isPopupOpen()) {
        marker.openPopup()
      }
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
      const focusLatLng = computePopupCenteredLatLng(targetZoom, size.y)
      map.flyTo(focusLatLng, targetZoom, {
        duration: 0.65,
        easeLinearity: 0.25,
      })
      const marker = markersByIdRef.current[selectedStopId]
      if (marker && !marker.isPopupOpen()) {
        marker.openPopup()
      }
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
    locateTrigger,
    flatVisibleStops,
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
    onSelectStopFromMap(flatVisibleStops[nextIdx].stop)
  }

  const cycleTileStyle = () => {
    const order: TileStyleId[] = ['esri-street', 'esri-topo', 'esri-imagery']
    const next = order[(order.indexOf(tileStyle) + 1) % order.length]
    setTileStyle(next)
  }

  const hasStops = flatVisibleStops.length > 0
  const { tokens } = activePalette
  const isOptionalVisitsView =
    selectedDayId === 'optional-visits' &&
    visibleDays.length === 1 &&
    visibleDays[0].day.id === 'optional-visits'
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

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#EAE5DC] ${
        compactMobile ? 'map-compact-mobile' : ''
      } ${hasStops && !compactMobile ? 'map-has-stepper' : ''}`}
    >
      {/* Leaflet Container */}
      <div
        ref={containerRef}
        id="hokkaido-leaflet-map"
        className="h-full w-full"
        aria-label="Interactive itinerary map"
      />

      {/* Top-Left Compact Map Status */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-[400] flex max-w-[calc(100%-132px)] flex-col gap-1.5 sm:top-3 sm:left-3 sm:gap-2">
        <div className="washi-bar pointer-events-auto inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-1 shadow-sm sm:gap-2 sm:px-3 sm:py-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: activeDayColor }}
            aria-hidden="true"
          />
          <span
            className="truncate font-display text-[0.6875rem] font-bold sm:text-xs"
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
          <span className="text-[var(--wada-border-strong)]">|</span>
          <span className="shrink-0 font-mono-code text-[0.625rem] font-semibold text-[var(--wada-ink-muted)] sm:text-[0.6875rem]">
            {flatVisibleStops.length}{' '}
            {flatVisibleStops.length === 1 ? 'pin' : 'pins'}
          </span>
        </div>
      </div>

      {/* Top-Right Floating Map Controls */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex flex-row gap-1 sm:top-3 sm:right-3 sm:gap-1.5">
        <button
          id="map-fit-route-btn"
          type="button"
          onClick={() => fitToVisibleStops(true)}
          className={`washi-bar inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold text-[var(--wada-ink)] shadow-sm transition-all hover:bg-white ${
            compactMobile ? '' : 'sm:px-3 sm:py-2'
          }`}
          title="Fit map to visible pins"
          aria-label="Fit map to route"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span className={compactMobile ? 'hidden' : 'hidden sm:inline'}>
            {isOptionalVisitsView ? 'Fit Pins' : 'Fit Route'}
          </span>
        </button>

        {!isOptionalVisitsView && (
          <button
            id="map-toggle-routes-btn"
            type="button"
            onClick={() => setShowRoutes((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold shadow-sm backdrop-blur-md transition-all ${
              compactMobile ? '' : 'sm:px-3 sm:py-2'
            } ${
              showRoutes
                ? 'border-transparent text-white'
                : 'washi-bar text-[var(--wada-ink-soft)] hover:bg-white'
            }`}
            style={showRoutes ? { backgroundColor: activeDayColor } : undefined}
            title="Toggle route lines"
            aria-label="Toggle route lines"
          >
            <Route className="h-3.5 w-3.5" />
            <span className={compactMobile ? 'hidden' : 'hidden sm:inline'}>
              Routes
            </span>
          </button>
        )}

        <button
          id="map-tile-style-btn"
          type="button"
          onClick={cycleTileStyle}
          className={`washi-bar inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold text-[var(--wada-ink)] shadow-sm transition-all hover:bg-white ${
            compactMobile ? '' : 'sm:px-3 sm:py-2'
          }`}
          title="Switch map tile theme"
          aria-label="Switch map style"
        >
          <Layers className="h-3.5 w-3.5" />
          <span className={compactMobile ? 'hidden' : 'hidden sm:inline'}>
            {TILE_STYLES[tileStyle].label}
          </span>
        </button>
      </div>

      {/* Bottom-Center Stop Stepper Pill (full Map view & desktop) */}
      {hasStops && (
        <div
          className={`pointer-events-none absolute right-2.5 bottom-3 left-2.5 z-[400] justify-center sm:right-auto sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2 ${
            compactMobile ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="washi-bar pointer-events-auto flex w-full max-w-md items-center justify-between gap-1 rounded-2xl border p-1.5 shadow-lg sm:w-auto sm:max-w-full">
            <button
              id="map-prev-stop-btn"
              type="button"
              onClick={() => handleStep(-1)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink)] transition-colors hover:bg-black/6 sm:h-8 sm:w-8"
              aria-label="Previous stop"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-1.5 sm:flex-none sm:px-2">
              {selectedEntry ? (
                <>
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-display text-[0.6875rem] font-bold text-white shadow-2xs"
                    style={{
                      backgroundColor:
                        pinColorMap[selectedEntry.stop.id] ?? tokens.ink,
                    }}
                  >
                    {pinNumberMap[selectedEntry.stop.id]}
                  </span>
                  <div className="min-w-0 flex-1 sm:max-w-[240px]">
                    <div className="truncate text-xs font-bold text-[var(--wada-ink)]">
                      {selectedEntry.stop.title}
                    </div>
                    <div className="truncate text-[0.625rem] text-[var(--wada-ink-muted)]">
                      {selectedEntry.day.dayNumber > 0
                        ? `Day ${selectedEntry.day.dayNumber}`
                        : 'Optional Visit'}
                      {getStopLocationLabel(selectedEntry.stop)
                        ? ` · ${getStopLocationLabel(selectedEntry.stop)}`
                        : ''}
                    </div>
                  </div>
                  <a
                    href={buildGoogleMapsPlaceUrl(selectedEntry.stop)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/6 sm:h-7 sm:w-7"
                    style={{ color: tokens.secondaryDeep }}
                    title="Open in Google Maps"
                    aria-label="Open in Google Maps"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </>
              ) : (
                <span className="truncate px-1 text-xs font-medium text-[var(--wada-ink-soft)]">
                  Tap a pin or step through {flatVisibleStops.length}{' '}
                  {isOptionalVisitsView ? 'places' : 'stops'}
                </span>
              )}
            </div>

            <button
              id="map-next-stop-btn"
              type="button"
              onClick={() => handleStep(1)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--wada-ink)] transition-colors hover:bg-black/6 sm:h-8 sm:w-8"
              aria-label="Next stop"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
