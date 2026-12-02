import L from 'leaflet'
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  Maximize2,
  Plane,
  Route,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  computeFlightArc,
  computeFlightDistanceKm,
  formatConnectedFlightRoute,
  getAirport,
  type AirportInfo,
} from '../data/airports'
import { CATEGORY_LIST, CATEGORY_META } from '../data/categories'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type {
  DayFlight,
  ItineraryDay,
  ItineraryStop,
} from '../types/itinerary'
import { fetchRoadRoute, getCachedRoadRoute } from '../utils/routing'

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
  selectedDayId: string
  selectedStopId: string | null
  selectedFlightId?: string | null
  hoveredStopId: string | null
  pinNumberMap: Record<string, number>
  pinColorMap: Record<string, string>
  dayColorMap: Record<string, string>
  activePalette: SeasonalPalette
  completedStopIds: Set<string>
  fitTrigger: number
  onSelectStopFromMap: (stop: ItineraryStop) => void
  onHoverStop: (stopId: string | null) => void
  isVisible: boolean
  compactMobile?: boolean
}

interface ResolvedFlightLeg {
  day: ItineraryDay
  flight: DayFlight
  origin: AirportInfo
  destination: AirportInfo
  arc: [number, number][]
  distanceKm: number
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
  const cat = CATEGORY_META[stop.category]
  const t = palette.tokens
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${stop.title} ${stop.japaneseName} Hokkaido`,
  )}`

  const timePart =
    stop.showTime && stop.time ? ` · ${escapeHtml(stop.time)}` : ''
  const durationHtml =
    stop.showTime && stop.duration
      ? `<span style="font-size:11px; color:${t.inkMuted};">${escapeHtml(stop.duration)}</span>`
      : '<span></span>'

  return `
    <div style="padding: 12px 14px; font-family: Inter, sans-serif; border-top: 3px solid ${pinColor};">
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
        <span style="display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; border-radius:9999px; background:${pinColor}; color:#fff; font-weight:700; font-size:11px; flex-shrink:0;">
          ${pinNumber}
        </span>
        <span style="font-size:11px; font-weight:600; color:${t.inkMuted};">
          Day ${dayNumber}${timePart} · ${escapeHtml(cat.shortLabel)}
        </span>
      </div>
      <div style="font-weight:700; font-size:14px; color:${t.ink}; line-height:1.3;">
        ${escapeHtml(stop.title)}
      </div>
      <div style="font-size:11px; color:${t.inkMuted}; margin-top:2px;">
        ${escapeHtml(stop.japaneseName)} · ${escapeHtml(stop.neighborhood)}
      </div>
      <p style="font-size:12px; color:${t.inkSoft}; line-height:1.45; margin:8px 0 10px 0;">
        ${escapeHtml(stop.summary)}
      </p>
      <div style="display:flex; align-items:center; justify-content:space-between; border-top:1px solid ${t.border}; padding-top:8px;">
        ${durationHtml}
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="font-size:11px; font-weight:700; color:${t.secondaryDeep}; text-decoration:none;">
          Open Google Maps ↗
        </a>
      </div>
    </div>
  `
}

export function ItineraryMap({
  visibleDays,
  selectedDayId,
  selectedStopId,
  selectedFlightId = null,
  hoveredStopId,
  pinNumberMap,
  pinColorMap,
  dayColorMap,
  activePalette,
  completedStopIds,
  fitTrigger,
  onSelectStopFromMap,
  onHoverStop,
  isVisible,
  compactMobile = false,
}: ItineraryMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const routeLayerRef = useRef<L.LayerGroup | null>(null)
  const flightLayerRef = useRef<L.LayerGroup | null>(null)
  const markerLayerRef = useRef<L.LayerGroup | null>(null)
  const markersByIdRef = useRef<Record<string, L.Marker>>({})
  const flightBadgesByIdRef = useRef<Record<string, L.Marker>>({})

  const [tileStyle, setTileStyle] = useState<TileStyleId>('esri-street')
  const [showRoutes, setShowRoutes] = useState(true)

  const flatVisibleStops = useMemo(
    () =>
      visibleDays.flatMap(({ day, stops }) =>
        stops.map((stop) => ({ day, stop })),
      ),
    [visibleDays],
  )

  // Detect any flights with known origin & destination airports on visible days
  const resolvedFlights = useMemo<ResolvedFlightLeg[]>(() => {
    const out: ResolvedFlightLeg[] = []
    for (const { day } of visibleDays) {
      for (const flight of day.flights ?? []) {
        const origin = getAirport(flight.origin)
        const destination = getAirport(flight.destination)
        if (!origin || !destination) continue
        if (origin.iata === destination.iata) continue
        const fromPt: [number, number] = [origin.lat, origin.lng]
        const toPt: [number, number] = [destination.lat, destination.lng]
        out.push({
          day,
          flight,
          origin,
          destination,
          arc: computeFlightArc(fromPt, toPt, 48),
          distanceKm: computeFlightDistanceKm(fromPt, toPt),
        })
      }
    }
    return out
  }, [visibleDays])

  const connectedFlightRouteLabel = useMemo(
    () => formatConnectedFlightRoute(resolvedFlights.map((rf) => rf.flight)),
    [resolvedFlights],
  )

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
    flightLayerRef.current = L.layerGroup().addTo(map)
    markerLayerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize()
    })
    resizeObserver.observe(containerRef.current)

    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      routeLayerRef.current = null
      flightLayerRef.current = null
      markerLayerRef.current = null
      markersByIdRef.current = {}
      flightBadgesByIdRef.current = {}
    }
  }, [])

  // Invalidate size whenever mobile tab toggles map into view or changes split height
  useEffect(() => {
    if (!isVisible || !mapRef.current) return
    const timer = window.setTimeout(() => {
      mapRef.current?.invalidateSize()
    }, 80)
    return () => window.clearTimeout(timer)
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

  // Fit bounds specifically to visible flight arcs
  const fitToFlightRoutes = useCallback(
    (animate = true) => {
      const map = mapRef.current
      if (!map || resolvedFlights.length === 0) return
      const pts: [number, number][] = []
      for (const rf of resolvedFlights) {
        for (const pt of rf.arc) pts.push(pt)
      }
      if (pts.length === 0) return
      const bounds = L.latLngBounds(pts)
      map.fitBounds(bounds, {
        paddingTopLeft: [48, 72],
        paddingBottomRight: [48, 86],
        maxZoom: 10,
        animate,
      })
    },
    [resolvedFlights],
  )

  // Fit bounds helper (includes detected flight routes when routes are visible)
  const fitToVisibleStops = useCallback(
    (animate = true) => {
      const map = mapRef.current
      if (!map) return

      const pts: [number, number][] = flatVisibleStops.map(
        ({ stop }) => [stop.lat, stop.lng] as [number, number],
      )

      if (showRoutes && resolvedFlights.length > 0) {
        for (const rf of resolvedFlights) {
          for (const pt of rf.arc) pts.push(pt)
        }
      }

      if (pts.length === 0) return

      if (pts.length === 1) {
        map.setView(pts[0], 14, { animate })
        return
      }

      const bounds = L.latLngBounds(pts)
      map.fitBounds(bounds, {
        paddingTopLeft: [48, 68],
        paddingBottomRight: [48, 86],
        maxZoom: resolvedFlights.length > 0 ? 11 : 14,
        animate,
      })
    },
    [flatVisibleStops, resolvedFlights, showRoutes],
  )

  // Draw actual road route polylines (instant precomputed OSRM geometries + live fallback for filtered subsets)
  useEffect(() => {
    const map = mapRef.current
    const routeLayer = routeLayerRef.current
    if (!map || !routeLayer) return

    routeLayer.clearLayers()
    if (!showRoutes) return

    let cancelled = false

    interface LegSpec {
      from: ItineraryStop
      to: ItineraryStop
      color: string
      dayLabel: string
    }

    const legs: LegSpec[] = []
    const isOverview = selectedDayId === 'all'
    const nonEmptyDays = visibleDays.filter((entry) => entry.stops.length > 0)

    nonEmptyDays.forEach(({ day, stops }, dayIdx) => {
      const dayColor = dayColorMap[day.id] ?? day.accentColor
      for (let i = 0; i < stops.length - 1; i++) {
        legs.push({
          from: stops[i],
          to: stops[i + 1],
          color: dayColor,
          dayLabel: `Day ${day.dayNumber}`,
        })
      }

      // Connect consecutive days along Hokkaido highways in Full Circuit overview
      if (isOverview && dayIdx < nonEmptyDays.length - 1) {
        const nextEntry = nonEmptyDays[dayIdx + 1]
        legs.push({
          from: stops[stops.length - 1],
          to: nextEntry.stops[0],
          color: dayColorMap[nextEntry.day.id] ?? nextEntry.day.accentColor,
          dayLabel: `Day ${day.dayNumber} → Day ${nextEntry.day.dayNumber}`,
        })
      }
    })

    const addRoadPolyline = (
      coords: [number, number][],
      leg: LegSpec,
      distanceKm?: number,
    ) => {
      const halo = L.polyline(coords, {
        color: '#FFFFFF',
        weight: 6.5,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(routeLayer)

      const line = L.polyline(coords, {
        color: leg.color,
        weight: 3.6,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeLayer)

      const distSuffix =
        typeof distanceKm === 'number' ? ` · ${distanceKm.toFixed(1)} km` : ''
      line.bindTooltip(
        `<strong>${escapeHtml(leg.dayLabel)}</strong>: ${escapeHtml(leg.from.title)} → ${escapeHtml(leg.to.title)}${distSuffix}`,
        { sticky: true, opacity: 0.96 },
      )

      line.on('mouseover', () => {
        line.setStyle({ weight: 5, opacity: 1 })
        halo.setStyle({ weight: 8 })
      })
      line.on('mouseout', () => {
        line.setStyle({ weight: 3.6, opacity: 0.92 })
        halo.setStyle({ weight: 6.5 })
      })

      return { halo, line }
    }

    const addShinkansenLeg = (
      segments: NonNullable<ReturnType<typeof getCachedRoadRoute>>['segments'],
      totalKm: number,
    ) => {
      if (!segments) return
      segments.forEach((seg) => {
        if (seg.kind === 'undersea-tunnel') {
          // Ocean-cyan outer glow + dashed deep sea-blue undersea rail tunnel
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
            `<strong>Seikan Undersea Tunnel (青函トンネル)</strong><br/>53.85 km total · 23.3 km under Tsugaru Strait · 240 m below sea level`,
            { sticky: true, opacity: 0.97 },
          )

          tunnelLine.on('mouseover', () => {
            tunnelLine.setStyle({ weight: 5 })
            glow.setStyle({ weight: 11, opacity: 0.4 })
          })
          tunnelLine.on('mouseout', () => {
            tunnelLine.setStyle({ weight: 3.8 })
            glow.setStyle({ weight: 9, opacity: 0.28 })
          })

          // Midpoint callout pill right over the Tsugaru Strait
          const midPt =
            seg.coordinates[Math.floor(seg.coordinates.length / 2)]
          if (midPt) {
            const tunnelIcon = L.divIcon({
              className: 'seikan-tunnel-marker',
              html: `<div class="seikan-tunnel-pill"><span>Seikan Undersea Tunnel · 53.85 km</span></div>`,
              iconSize: [0, 0],
              iconAnchor: [-10, 12],
            })
            const badge = L.marker(midPt, {
              icon: tunnelIcon,
              zIndexOffset: 450,
            })
            badge.bindPopup(
              `
              <div style="padding: 12px 14px; font-family: Inter, sans-serif;">
                <div style="font-size:11px; font-weight:700; color:#0369A1; text-transform:uppercase; letter-spacing:0.04em;">
                  Undersea Rail Crossing
                </div>
                <div style="font-weight:700; font-size:14px; color:#111827; margin-top:2px;">
                  Seikan Tunnel (青函トンネル)
                </div>
                <p style="font-size:12px; color:#374151; line-height:1.45; margin:6px 0 0 0;">
                  The world’s longest undersea railway tunnel at <strong>53.85 km</strong> (23.3 km beneath the seabed of the Tsugaru Strait, 240 m below sea level), connecting Hokkaido and Honshu along the Shinkansen track.
                </p>
              </div>
              `,
              { closeButton: true },
            )
            badge.addTo(routeLayer)
          }
          return
        }

        // Above-ground Shinkansen track: white casing + Hayabusa emerald rail + crisp white rail ties
        const casing = L.polyline(seg.coordinates, {
          color: '#FFFFFF',
          weight: 7.5,
          opacity: 0.94,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(routeLayer)

        const railBase = L.polyline(seg.coordinates, {
          color: '#007A5E',
          weight: 4.5,
          opacity: 0.96,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(routeLayer)

        const railTies = L.polyline(seg.coordinates, {
          color: '#FFFFFF',
          weight: 1.8,
          opacity: 0.9,
          dashArray: '6 8',
          lineCap: 'butt',
          interactive: false,
        }).addTo(routeLayer)

        railBase.bindTooltip(
          `<strong>${escapeHtml(seg.label)}</strong> · Total rail ${totalKm.toFixed(0)} km`,
          { sticky: true, opacity: 0.97 },
        )

        railBase.on('mouseover', () => {
          railBase.setStyle({ weight: 5.8 })
          casing.setStyle({ weight: 9 })
          railTies.setStyle({ weight: 2.2 })
        })
        railBase.on('mouseout', () => {
          railBase.setStyle({ weight: 4.5 })
          casing.setStyle({ weight: 7.5 })
          railTies.setStyle({ weight: 1.8 })
        })
      })
    }

    legs.forEach((leg) => {
      const cached = getCachedRoadRoute(leg.from, leg.to)
      if (cached) {
        if (cached.segments && cached.segments.length > 0) {
          addShinkansenLeg(cached.segments, cached.distanceKm)
        } else {
          addRoadPolyline(cached.coordinates, leg, cached.distanceKm)
        }
        return
      }

      // Temporary lightweight connector while live OSRM road path loads for non-adjacent filtered stops
      const tempCoords: [number, number][] = [
        [leg.from.lat, leg.from.lng],
        [leg.to.lat, leg.to.lng],
      ]
      const { halo, line } = addRoadPolyline(tempCoords, leg)

      void fetchRoadRoute(leg.from, leg.to).then((resolved) => {
        if (cancelled || !resolved) return
        halo.setLatLngs(resolved.coordinates)
        line.setLatLngs(resolved.coordinates)
        line.setTooltipContent(
          `<strong>${escapeHtml(leg.dayLabel)}</strong>: ${escapeHtml(leg.from.title)} → ${escapeHtml(leg.to.title)} · ${resolved.distanceKm.toFixed(1)} km`,
        )
      })
    })

    return () => {
      cancelled = true
    }
  }, [visibleDays, selectedDayId, showRoutes, dayColorMap])

  // Draw numbered markers
  useEffect(() => {
    const map = mapRef.current
    const markerLayer = markerLayerRef.current
    if (!map || !markerLayer) return

    markerLayer.clearLayers()
    markersByIdRef.current = {}

    const isOverview = selectedDayId === 'all'
    visibleDays.forEach(({ day, stops }) => {
      stops.forEach((stop, idx) => {
        const pinNum = pinNumberMap[stop.id] ?? idx + 1
        const pinColor =
          pinColorMap[stop.id] ?? activePalette.categoryColors[stop.category].color
        const isDone = completedStopIds.has(stop.id)

        const iconSize: [number, number] = isOverview ? [28, 34] : [32, 38]
        const iconAnchor: [number, number] = isOverview ? [14, 34] : [16, 38]

        const classes = [
          'hokkaido-pin',
          isOverview ? 'hokkaido-pin--overview' : '',
          isDone ? 'hokkaido-pin--done' : '',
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

        const tooltipTime =
          stop.showTime && stop.time ? ` · ${escapeHtml(stop.time)}` : ''
        marker.bindTooltip(
          `<strong>#${pinNum} ${escapeHtml(stop.title)}</strong>${tooltipTime}`,
          {
            direction: 'top',
            offset: [0, isOverview ? -30 : -34],
            opacity: 0.96,
          },
        )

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
    })
  }, [
    visibleDays,
    selectedDayId,
    pinNumberMap,
    pinColorMap,
    activePalette,
    completedStopIds,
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

  // Draw general aviation flight routes when flights are detected on visible days
  useEffect(() => {
    const map = mapRef.current
    const flightLayer = flightLayerRef.current
    if (!map || !flightLayer) return

    flightLayer.clearLayers()
    flightBadgesByIdRef.current = {}

    if (!showRoutes || resolvedFlights.length === 0) return

    const uniqueAirports = new Map<string, AirportInfo>()

    resolvedFlights.forEach(({ day, flight, origin, destination, arc, distanceKm }) => {
      uniqueAirports.set(origin.iata, origin)
      uniqueAirports.set(destination.iata, destination)

      const timeStr =
        flight.departureTime || flight.arrivalTime
          ? `${flight.departureTime || '--:--'} – ${flight.arrivalTime || '--:--'}`
          : ''
      const metaLine = [timeStr, flight.duration, `~${distanceKm.toLocaleString('en-US')} km`]
        .filter(Boolean)
        .join(' · ')

      // Soft sky outer glow
      const glow = L.polyline(arc, {
        color: '#38BDF8',
        weight: 8.5,
        opacity: 0.24,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(flightLayer)

      // Crisp dashed aviation path
      const line = L.polyline(arc, {
        color: '#0284C7',
        weight: 3.2,
        opacity: 0.94,
        dashArray: '8 7',
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(flightLayer)

      line.bindTooltip(
        `<strong>✈ ${escapeHtml(flight.flightNumber || 'Flight')}</strong> · ${escapeHtml(origin.iata)} → ${escapeHtml(destination.iata)}${timeStr ? ` (${escapeHtml(timeStr)})` : ''}`,
        { sticky: true, opacity: 0.97 },
      )

      line.on('mouseover', () => {
        line.setStyle({ weight: 4.5, opacity: 1 })
        glow.setStyle({ weight: 11, opacity: 0.38 })
      })
      line.on('mouseout', () => {
        line.setStyle({ weight: 3.2, opacity: 0.94 })
        glow.setStyle({ weight: 8.5, opacity: 0.24 })
      })

      // Mid-arc clickable flight callout pill
      const midPt = arc[Math.floor(arc.length / 2)]
      if (midPt) {
        const label = flight.flightNumber
          ? `✈ ${escapeHtml(flight.flightNumber)} · ${escapeHtml(origin.iata)}→${escapeHtml(destination.iata)}`
          : `✈ ${escapeHtml(origin.iata)}→${escapeHtml(destination.iata)}`

        const badgeIcon = L.divIcon({
          className: 'flight-map-marker',
          html: `<div class="flight-arc-pill">${label}</div>`,
          iconSize: [0, 0],
          iconAnchor: [54, 12],
        })

        const badge = L.marker(midPt, {
          icon: badgeIcon,
          zIndexOffset: 520,
        })

        badge.bindPopup(
          `
          <div style="padding: 12px 14px; font-family: Inter, sans-serif;">
            <div style="font-size:11px; font-weight:700; color:#0284C7; text-transform:uppercase; letter-spacing:0.04em;">
              Day ${day.dayNumber} Flight${flight.airline ? ` · ${escapeHtml(flight.airline)}` : ''}
            </div>
            <div style="font-weight:800; font-size:15px; color:#111827; margin-top:2px;">
              ${escapeHtml(flight.flightNumber || 'Flight')} &nbsp;${escapeHtml(origin.iata)} → ${escapeHtml(destination.iata)}
            </div>
            <div style="font-size:11.5px; color:#475569; margin-top:3px;">
              ${escapeHtml(origin.city)} (${escapeHtml(origin.name)}) → ${escapeHtml(destination.city)} (${escapeHtml(destination.name)})
            </div>
            ${
              metaLine
                ? `<div style="margin-top:8px; padding-top:8px; border-top:1px solid #F1F5F9; font-family:'JetBrains Mono',monospace; font-size:11px; font-weight:600; color:#1B365D;">${escapeHtml(metaLine)}</div>`
                : ''
            }
          </div>
          `,
          { closeButton: true },
        )

        badge.addTo(flightLayer)
        flightBadgesByIdRef.current[flight.id] = badge
      }
    })

    // Airport hub pills at each origin / destination
    uniqueAirports.forEach((airport) => {
      const airportIcon = L.divIcon({
        className: 'flight-map-marker',
        html: `<div class="flight-airport-pill">${escapeHtml(airport.iata)}</div>`,
        iconSize: [0, 0],
        iconAnchor: [22, 12],
      })
      const marker = L.marker([airport.lat, airport.lng], {
        icon: airportIcon,
        zIndexOffset: 480,
      })
      marker.bindPopup(
        `
        <div style="padding: 10px 13px; font-family: Inter, sans-serif;">
          <div style="font-size:10.5px; font-weight:700; color:#1B365D; text-transform:uppercase; letter-spacing:0.04em;">
            Airport · ${escapeHtml(airport.iata)}
          </div>
          <div style="font-weight:700; font-size:13.5px; color:#111827; margin-top:2px;">
            ${escapeHtml(airport.name)}
          </div>
          <div style="font-size:11.5px; color:#64748B; margin-top:2px;">
            ${escapeHtml(airport.city)}, ${escapeHtml(airport.country)}
          </div>
        </div>
        `,
        { closeButton: true },
      )
      marker.addTo(flightLayer)
    })
  }, [resolvedFlights, showRoutes])

  // Fit bounds when day changes or user clicks Fit Route
  useEffect(() => {
    fitToVisibleStops(true)
  }, [selectedDayId, fitTrigger, fitToVisibleStops])

  // Fly to a specific flight arc when clicked in TimelinePanel
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedFlightId) return
    const match = resolvedFlights.find((rf) => rf.flight.id === selectedFlightId)
    if (!match) return

    const bounds = L.latLngBounds(match.arc)
    map.fitBounds(bounds, {
      paddingTopLeft: [56, 76],
      paddingBottomRight: [56, 86],
      maxZoom: 9,
      animate: true,
    })

    const badge = flightBadgesByIdRef.current[selectedFlightId]
    if (badge && !badge.isPopupOpen()) {
      badge.openPopup()
    }
  }, [selectedFlightId, resolvedFlights])

  // Fly to selected stop & open its popup
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedStopId) return
    const entry = flatVisibleStops.find((e) => e.stop.id === selectedStopId)
    if (!entry) return

    const targetZoom = Math.max(map.getZoom(), selectedDayId === 'all' ? 12 : 14)
    map.flyTo([entry.stop.lat, entry.stop.lng], targetZoom, {
      duration: 0.65,
      easeLinearity: 0.25,
    })

    const marker = markersByIdRef.current[selectedStopId]
    if (marker && !marker.isPopupOpen()) {
      marker.openPopup()
    }
  }, [selectedStopId, flatVisibleStops, selectedDayId])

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
  const hasFlights = resolvedFlights.length > 0
  const { tokens, categoryColors } = activePalette
  const activeDayColor =
    selectedDayId === 'all'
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
        aria-label="Interactive Hokkaido itinerary map"
      />

      {/* Top-Left Compact Map Status / Legend */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-[400] flex max-w-[calc(100%-132px)] flex-col gap-1.5 sm:top-3 sm:left-3 sm:gap-2">
        <div className="washi-bar pointer-events-auto inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-1 shadow-sm sm:gap-2 sm:px-3 sm:py-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: activeDayColor }}
            aria-hidden="true"
          />
          <span
            className="truncate font-display text-[11px] font-bold sm:text-xs"
            style={{ color: tokens.ink }}
          >
            {selectedDayId === 'all'
              ? 'Full Circuit'
              : visibleDays[0]?.day
                ? `Day ${visibleDays[0].day.dayNumber} · ${visibleDays[0].day.region}`
                : 'Hokkaido Map'}
          </span>
          <span className="text-[var(--wada-border-strong)]">|</span>
          <span className="shrink-0 font-mono-code text-[10px] font-semibold text-[var(--wada-ink-muted)] sm:text-[11px]">
            {flatVisibleStops.length}{' '}
            {flatVisibleStops.length === 1 ? 'pin' : 'pins'}
          </span>
          {hasFlights && (
            <>
              <span className="text-[var(--wada-border-strong)]">|</span>
              <span
                className="shrink-0 font-mono-code text-[10px] font-bold sm:text-[11px]"
                style={{ color: tokens.secondaryDeep }}
              >
                {resolvedFlights.length}{' '}
                {resolvedFlights.length === 1 ? 'flight' : 'flights'}
              </span>
            </>
          )}
        </div>

        {/* General Flight Route Pill (shown whenever flights are detected) */}
        {hasFlights && connectedFlightRouteLabel && (
          <button
            id="map-flight-route-pill"
            type="button"
            onClick={() => {
              setShowRoutes(true)
              fitToFlightRoutes(true)
            }}
            className="pointer-events-auto inline-flex w-fit max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1 text-left shadow-sm backdrop-blur-md transition-all hover:scale-[1.01] sm:px-3 sm:py-1.5"
            style={{
              borderColor: `${tokens.secondary}45`,
              backgroundColor: 'rgba(255, 253, 249, 0.92)',
              color: tokens.secondaryDeep,
            }}
            title="Zoom to full flight route"
          >
            <Plane
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: tokens.secondary }}
            />
            <span className="truncate font-mono-code text-[10.5px] font-bold sm:text-[11px]">
              {connectedFlightRouteLabel}
            </span>
          </button>
        )}

        {/* Category Color Legend (single-day view, sm+) */}
        {selectedDayId !== 'all' && (
          <div className="washi-bar pointer-events-auto hidden flex-wrap items-center gap-2.5 rounded-xl border px-3 py-1.5 shadow-xs sm:inline-flex">
            {CATEGORY_LIST.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--wada-ink-soft)]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: categoryColors[cat.id].color }}
                />
                {cat.shortLabel}
              </span>
            ))}
            {hasFlights && showRoutes && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold"
                style={{ color: tokens.secondaryDeep }}
              >
                <span
                  className="inline-block h-0.5 w-3.5 border-t-2 border-dashed"
                  style={{ borderColor: tokens.secondary }}
                />
                Flight Route
              </span>
            )}
          </div>
        )}

        {/* Shinkansen, Undersea Tunnel & Flight Route Legend */}
        {showRoutes &&
          (selectedDayId === 'all' || selectedDayId === 'day-8') && (
            <div className="washi-bar pointer-events-auto hidden flex-wrap items-center gap-3 rounded-xl border px-3 py-1.5 shadow-xs sm:inline-flex">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[var(--wada-ink-soft)]">
                <span
                  className="inline-block h-1 w-4 rounded-full"
                  style={{ backgroundColor: tokens.ink }}
                />
                Road Route
              </span>
              {hasFlights && (
                <span
                  className="inline-flex items-center gap-1.5 text-[10px] font-semibold"
                  style={{ color: tokens.secondaryDeep }}
                >
                  <span
                    className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                    style={{ borderColor: tokens.secondary }}
                  />
                  Flight Route
                </span>
              )}
              <span
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold"
                style={{ color: tokens.botanicalDeep }}
              >
                <span
                  className="inline-block h-1.5 w-5 rounded-full"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, #007A5E 0 4px, #FFFFFF 4px 6px)',
                    border: '1px solid #007A5E',
                  }}
                />
                Shinkansen Track
              </span>
              <span
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold"
                style={{ color: tokens.secondaryDeep }}
              >
                <span
                  className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                  style={{ borderColor: tokens.secondaryDeep }}
                />
                Seikan Undersea Tunnel
              </span>
            </div>
          )}
      </div>

      {/* Top-Right Floating Map Controls */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex flex-row gap-1 sm:top-3 sm:right-3 sm:gap-1.5">
        <button
          id="map-fit-route-btn"
          type="button"
          onClick={() => fitToVisibleStops(true)}
          className="washi-bar inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold text-[var(--wada-ink)] shadow-sm transition-all hover:bg-white sm:px-3 sm:py-2"
          title="Fit map to visible pins"
          aria-label="Fit map to route"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Fit Route</span>
        </button>

        <button
          id="map-toggle-routes-btn"
          type="button"
          onClick={() => setShowRoutes((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold shadow-sm backdrop-blur-md transition-all sm:px-3 sm:py-2 ${
            showRoutes
              ? 'border-transparent text-white'
              : 'washi-bar text-[var(--wada-ink-soft)] hover:bg-white'
          }`}
          style={showRoutes ? { backgroundColor: activeDayColor } : undefined}
          title="Toggle route lines"
          aria-label="Toggle route lines"
        >
          <Route className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Routes</span>
        </button>

        <button
          id="map-tile-style-btn"
          type="button"
          onClick={cycleTileStyle}
          className="washi-bar inline-flex items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold text-[var(--wada-ink)] shadow-sm transition-all hover:bg-white sm:px-3 sm:py-2"
          title="Switch map tile theme"
          aria-label="Switch map style"
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">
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
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold text-white shadow-2xs"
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
                    <div className="truncate text-[10px] text-[var(--wada-ink-muted)]">
                      Day {selectedEntry.day.dayNumber}
                      {selectedEntry.stop.showTime && selectedEntry.stop.time
                        ? ` · ${selectedEntry.stop.time}`
                        : ''}{' '}
                      · {selectedEntry.stop.neighborhood}
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${selectedEntry.stop.title} ${selectedEntry.stop.japaneseName} Hokkaido`,
                    )}`}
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
                  Tap a pin or step through {flatVisibleStops.length} stops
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
