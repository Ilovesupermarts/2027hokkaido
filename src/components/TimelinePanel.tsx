import {
  BedDouble,
  Bus,
  CableCar,
  Car,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  ExternalLink,
  Footprints,
  MapPin,
  Navigation,
  Plane,
  SearchX,
  Ticket,
  TrainFront,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { TRANSIT_MODE_LABEL } from '../data/categories'
import { getStopPurpose } from '../data/purposes'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'
import type {
  AccommodationInfo,
  ItineraryDay,
  ItineraryStop,
  TransitLeg,
  TransitMode,
} from '../types/itinerary'
import {
  accommodationToVirtualStop,
  calculateAccommodationTransitLeg,
  getAccommodationCoords,
  getAccommodationLocationLabel,
  normalizeSimpleTransitMode,
  resolveDayAccommodations,
} from '../utils/accommodations'
import { formatDayDisplayDate } from '../utils/dates'
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  formatDistanceKm,
  getStopLocationLabel,
} from '../utils/routing'
import { isRichTextEmpty } from '../utils/sanitizeHtml'
import {
  getBookingScreenshots,
  getStopPhotos,
  resolveStopImageUrl,
} from '../utils/stopImages'
import { bookingAttachmentToLightboxPhoto } from '../utils/bookingAttachments'
import { formatNoOrphans, formatRichTextForDisplay } from '../utils/typography'
import type { LightboxPhoto, LightboxVariant } from './PhotoLightbox'
import { StopPhotoImg } from './StopPhotoImg'

function StopHeaderPhoto({
  stop,
  accentColor,
  onOpenPhotoLightbox,
}: {
  stop: ItineraryStop
  accentColor: string
  onOpenPhotoLightbox?: (
    photos: LightboxPhoto[],
    index: number,
    title?: string,
  ) => void
}) {
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollRafRef = useRef<number | null>(null)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  const didDragRef = useRef(false)

  const resolvedPhotos = getStopPhotos(stop)
    .map((photo) => {
      const resolvedSrc = resolveStopImageUrl(photo.url)
      if (!resolvedSrc || failedUrls.includes(photo.url)) return null
      return {
        rawUrl: photo.url,
        alt: photo.alt?.trim() || stop.title,
        attribution: photo.attribution?.trim() || '',
      }
    })
    .filter(
      (item): item is { rawUrl: string; alt: string; attribution: string } =>
        item !== null,
    )

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current)
      }
    }
  }, [])

  if (resolvedPhotos.length === 0) return null

  const clampedIndex = Math.min(activeIndex, resolvedPhotos.length - 1)
  const isMulti = resolvedPhotos.length > 1

  const markFailed = (rawUrl: string) => {
    setFailedUrls((prev) => (prev.includes(rawUrl) ? prev : [...prev, rawUrl]))
  }

  const scrollToPhoto = (nextIndex: number) => {
    const bounded = Math.max(0, Math.min(resolvedPhotos.length - 1, nextIndex))
    setActiveIndex(bounded)
    const el = trackRef.current
    if (!el) return
    el.scrollTo({
      left: bounded * el.clientWidth,
      behavior: 'smooth',
    })
  }

  const handleTrackScroll = () => {
    if (scrollRafRef.current !== null) return
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null
      const el = trackRef.current
      if (!el || el.clientWidth <= 0) return
      const next = Math.round(el.scrollLeft / el.clientWidth)
      const bounded = Math.max(0, Math.min(resolvedPhotos.length - 1, next))
      setActiveIndex(bounded)
    })
  }

  if (!isMulti) {
    const only = resolvedPhotos[0]
    return (
      <figure className="relative mt-2.5 overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/[0.04]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onOpenPhotoLightbox?.(resolvedPhotos, 0, stop.title)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation()
            }
          }}
          aria-label={`View full size photo of ${only.alt}`}
          className="block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wada-primary)]"
        >
          <StopPhotoImg
            rawUrl={only.rawUrl}
            alt={only.alt}
            loading="lazy"
            decoding="async"
            onFinalError={() => markFailed(only.rawUrl)}
            className="aspect-[16/9] max-h-56 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
          />
        </button>
        {only.attribution && (
          <figcaption className="pointer-events-none absolute right-2 bottom-2 max-w-[85%] truncate rounded-md bg-black/50 px-2 py-0.5 text-[0.625rem] font-medium text-white/90 backdrop-blur-xs">
            {only.attribution}
          </figcaption>
        )}
      </figure>
    )
  }

  const canPrev = clampedIndex > 0
  const canNext = clampedIndex < resolvedPhotos.length - 1

  return (
    <div
      className="mt-2.5"
      data-no-day-swipe="true"
      aria-roledescription="carousel"
      aria-label={`${stop.title} photos`}
    >
      <div className="relative overflow-hidden rounded-xl border border-[var(--wada-border)] bg-black/[0.04]">
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          onPointerDown={(e) => {
            dragStartRef.current = { x: e.clientX, y: e.clientY }
            didDragRef.current = false
          }}
          onPointerMove={(e) => {
            const start = dragStartRef.current
            if (
              start &&
              (Math.abs(e.clientX - start.x) > 8 ||
                Math.abs(e.clientY - start.y) > 8)
            ) {
              didDragRef.current = true
            }
          }}
          onTouchStart={(e) => {
            const touch = e.touches[0]
            if (touch) {
              dragStartRef.current = { x: touch.clientX, y: touch.clientY }
              didDragRef.current = false
            }
          }}
          onTouchMove={(e) => {
            const start = dragStartRef.current
            const touch = e.touches[0]
            if (
              start &&
              touch &&
              (Math.abs(touch.clientX - start.x) > 8 ||
                Math.abs(touch.clientY - start.y) > 8)
            ) {
              didDragRef.current = true
            }
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto scroll-smooth"
        >
          {resolvedPhotos.map((photo, idx) => (
            <figure
              key={`${photo.rawUrl}-${idx}`}
              className="relative w-full shrink-0 snap-center snap-always"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  if (didDragRef.current) {
                    didDragRef.current = false
                    return
                  }
                  onOpenPhotoLightbox?.(resolvedPhotos, idx, stop.title)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation()
                  }
                }}
                aria-label={`View full size photo ${idx + 1} of ${resolvedPhotos.length}: ${photo.alt}`}
                className="block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wada-primary)]"
              >
                <StopPhotoImg
                  rawUrl={photo.rawUrl}
                  alt={`${photo.alt} (${idx + 1} of ${resolvedPhotos.length})`}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onFinalError={() => markFailed(photo.rawUrl)}
                  className="aspect-[16/9] max-h-56 w-full select-none object-cover"
                />
              </button>
              {photo.attribution && (
                <figcaption className="pointer-events-none absolute right-2 bottom-2 max-w-[80%] truncate rounded-md bg-black/50 px-2 py-0.5 text-[0.625rem] font-medium text-white/90 backdrop-blur-xs">
                  {photo.attribution}
                </figcaption>
              )}
            </figure>
          ))}
        </div>

        {/* Subtle Left / Right Swipe Arrows */}
        {canPrev && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              scrollToPhoto(clampedIndex - 1)
            }}
            aria-label="Previous photo"
            className="absolute top-1/2 left-2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/32 text-white/90 shadow-xs backdrop-blur-xs transition-all hover:bg-black/55 active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {canNext && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              scrollToPhoto(clampedIndex + 1)
            }}
            aria-label="Next photo"
            className="absolute top-1/2 right-2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/32 text-white/90 shadow-xs backdrop-blur-xs transition-all hover:bg-black/55 active:scale-95"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Dot Counter Below Photo */}
      <div
        className="mt-2 flex items-center justify-center gap-1.5"
        role="tablist"
        aria-label="Photo selector"
        onClick={(e) => e.stopPropagation()}
      >
        {resolvedPhotos.map((photo, idx) => {
          const isCurrent = idx === clampedIndex
          return (
            <button
              key={`dot-${photo.rawUrl}-${idx}`}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Photo ${idx + 1} of ${resolvedPhotos.length}`}
              onClick={(e) => {
                e.stopPropagation()
                scrollToPhoto(idx)
              }}
              className="flex items-center justify-center rounded-full p-0.5 transition-all focus:outline-none"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-200 ${
                  isCurrent ? 'w-4' : 'w-1.5 bg-[var(--wada-ink)]/25 hover:bg-[var(--wada-ink)]/45'
                }`}
                style={isCurrent ? { backgroundColor: accentColor } : undefined}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface TimelinePanelProps {
  visibleDays: { day: ItineraryDay; stops: ItineraryStop[] }[]
  allDays: ItineraryDay[]
  accommodations: AccommodationInfo[]
  selectedDayId: string
  selectedStopId: string | null
  hoveredStopId: string | null
  selectionSource: 'timeline' | 'map'
  pinNumberMap: Record<string, number>
  pinColorMap: Record<string, string>
  dayColorMap: Record<string, string>
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
  onSelectStop: (stop: ItineraryStop) => void
  onLocateStopOnMap?: (stop: ItineraryStop) => void
  onHoverStop: (stopId: string | null) => void
  onFocusDayOnMap: (dayId: string) => void
  onOpenPhotoLightbox?: (
    photos: LightboxPhoto[],
    index: number,
    title?: string,
    options?: { variant?: LightboxVariant },
  ) => void
  scrollLocked?: boolean
}

function TransitIcon({ mode }: { mode: TransitMode }) {
  const cls = 'h-3.5 w-3.5 shrink-0'
  switch (mode) {
    case 'walk':
      return <Footprints className={cls} />
    case 'train':
      return <TrainFront className={cls} />
    case 'bus':
      return <Bus className={cls} />
    case 'drive':
      return <Car className={cls} />
    case 'ropeway':
      return <CableCar className={cls} />
    case 'flight':
      return <Plane className={cls} />
  }
}

export function TimelinePanel({
  visibleDays,
  allDays,
  accommodations,
  selectedDayId,
  selectedStopId,
  hoveredStopId,
  selectionSource,
  pinNumberMap,
  pinColorMap,
  dayColorMap,
  activePalette,
  scrollBridge,
  onSelectStop,
  onLocateStopOnMap,
  onHoverStop,
  onFocusDayOnMap,
  onOpenPhotoLightbox,
  scrollLocked = false,
}: TimelinePanelProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const prevSelectedDayIdRef = useRef(selectedDayId)
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [fallbackTransits, setFallbackTransits] = useState<
    Record<string, TransitLeg>
  >({})
  const requestedKeysRef = useRef<Set<string>>(new Set())
  const { tokens } = activePalette

  useEffect(() => {
    if (prevSelectedDayIdRef.current !== selectedDayId) {
      prevSelectedDayIdRef.current = selectedDayId
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' })
    }
  }, [selectedDayId])

  useEffect(() => {
    if (!selectedStopId || selectionSource === 'timeline') return
    const el = cardRefs.current[selectedStopId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [selectedStopId, selectionSource])

  // Compute fallback transit times for visible days if accommodation transit wasn't pre-saved yet
  useEffect(() => {
    let cancelled = false

    for (const { day, stops } of visibleDays) {
      if (stops.length === 0) continue
      const dayAcc = resolveDayAccommodations(day, accommodations, allDays)

      if (
        dayAcc.startAccommodation &&
        !day.startAccommodationTransit &&
        getAccommodationCoords(dayAcc.startAccommodation, allDays)
      ) {
        const mode = normalizeSimpleTransitMode(
          dayAcc.startAccommodation.defaultTransitMode,
        )
        const key = `start:${day.id}:${dayAcc.startAccommodation.id}:${stops[0].id}:${mode}`
        if (!requestedKeysRef.current.has(key)) {
          requestedKeysRef.current.add(key)
          void calculateAccommodationTransitLeg(
            dayAcc.startAccommodation,
            stops[0],
            'from-acc',
            mode,
            allDays,
          ).then((leg) => {
            if (!cancelled && leg) {
              setFallbackTransits((prev) => ({ ...prev, [key]: leg }))
            }
          })
        }
      }

      if (
        dayAcc.endAccommodation &&
        !day.endAccommodationTransit &&
        getAccommodationCoords(dayAcc.endAccommodation, allDays)
      ) {
        const lastStop = stops[stops.length - 1]
        const mode = normalizeSimpleTransitMode(
          dayAcc.endAccommodation.defaultTransitMode,
        )
        const key = `end:${day.id}:${dayAcc.endAccommodation.id}:${lastStop.id}:${mode}`
        if (!requestedKeysRef.current.has(key)) {
          requestedKeysRef.current.add(key)
          void calculateAccommodationTransitLeg(
            dayAcc.endAccommodation,
            lastStop,
            'to-acc',
            mode,
            allDays,
          ).then((leg) => {
            if (!cancelled && leg) {
              setFallbackTransits((prev) => ({ ...prev, [key]: leg }))
            }
          })
        }
      }
    }

    return () => {
      cancelled = true
    }
  }, [visibleDays, accommodations, allDays])

  if (visibleDays.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="washi-card flex max-w-sm flex-col items-center rounded-2xl border px-6 py-10 text-center">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl border"
            style={{
              backgroundColor: tokens.primarySoft,
              borderColor: `${tokens.primary}30`,
              color: tokens.primary,
            }}
          >
            <SearchX className="h-6 w-6" />
          </div>
          <h3 className="font-editorial mt-4 text-base font-bold text-[var(--wada-ink)]">
            No days scheduled
          </h3>
          <p className="mt-1 max-w-xs text-sm text-[var(--wada-ink-muted)]">
            Add days and stops in Admin Studio to view them here.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div
      ref={scrollContainerRef}
      onScroll={(e) => {
        if (scrollLocked) return
        const el = e.currentTarget
        scrollBridge.notifyScroll(el.scrollTop, el.scrollHeight, el.clientHeight)
      }}
      className={`thin-scrollbar flex-1 px-3 py-3 sm:px-5 sm:py-5 ${
        scrollLocked ? 'overflow-y-hidden touch-pan-y' : 'overflow-y-auto'
      }`}
    >
      <div className="space-y-6 pb-6 sm:space-y-8 sm:pb-8">
        {visibleDays.map(({ day, stops }) => {
          const dayColor = dayColorMap[day.id] ?? day.accentColor
          const dayAcc = resolveDayAccommodations(day, accommodations, allDays)

          const startAcc = dayAcc.startAccommodation
          const startAccStop = startAcc
            ? accommodationToVirtualStop(startAcc, day.id, allDays)
            : null
          const startDefaultMode = startAcc
            ? normalizeSimpleTransitMode(startAcc.defaultTransitMode)
            : 'train'
          const startFallbackKey =
            startAcc && stops[0]
              ? `start:${day.id}:${startAcc.id}:${stops[0].id}:${startDefaultMode}`
              : ''
          const startTransitLeg =
            day.startAccommodationTransit ??
            (startFallbackKey ? fallbackTransits[startFallbackKey] : undefined)

          const endAcc = dayAcc.endAccommodation
          const endAccStop = endAcc
            ? accommodationToVirtualStop(endAcc, day.id, allDays)
            : null
          const endDefaultMode = endAcc
            ? normalizeSimpleTransitMode(endAcc.defaultTransitMode)
            : 'train'
          const lastStop = stops[stops.length - 1]
          const endFallbackKey =
            endAcc && lastStop
              ? `end:${day.id}:${endAcc.id}:${lastStop.id}:${endDefaultMode}`
              : ''
          const endTransitLeg =
            day.endAccommodationTransit ??
            (endFallbackKey ? fallbackTransits[endFallbackKey] : undefined)

          return (
            <section
              key={day.id}
              aria-labelledby={`day-heading-${day.id}`}
              className="space-y-2.5 sm:space-y-3"
            >
              {/* Day Header Card: Date, Region/City, Day Title, Accommodation, Weather Hint */}
              <div
                className="washi-card relative overflow-hidden rounded-2xl border p-3.5 sm:p-4"
                style={{
                  backgroundImage: `radial-gradient(circle at 100% 0%, ${dayColor}16 0%, transparent 56%)`,
                }}
              >
                <div
                  className="absolute inset-x-0 top-0 flex h-[3px]"
                  aria-hidden="true"
                >
                  <div className="w-[58%]" style={{ backgroundColor: dayColor }} />
                  <div
                    className="w-[26%]"
                    style={{ backgroundColor: tokens.tertiary }}
                  />
                  <div
                    className="w-[16%]"
                    style={{ backgroundColor: tokens.secondary }}
                  />
                </div>

                <div className="flex flex-wrap items-start justify-between gap-2 pt-0.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded-md px-2 py-0.5 font-mono-code text-[0.6875rem] font-bold text-white shadow-2xs"
                        style={{ backgroundColor: dayColor }}
                      >
                        DAY {day.dayNumber}
                      </span>
                      <span className="text-xs font-semibold text-[var(--wada-ink-soft)]">
                        {formatDayDisplayDate(day)}
                      </span>
                      {day.region && (
                        <>
                          <span className="text-xs text-[var(--wada-border-strong)]">
                            •
                          </span>
                          <span
                            className="text-xs font-bold"
                            style={{ color: dayColor }}
                          >
                            {day.region}
                          </span>
                        </>
                      )}
                    </div>
                    <h2
                      id={`day-heading-${day.id}`}
                      className="font-editorial mt-1.5 text-base font-bold text-balance text-[var(--wada-ink)] sm:text-[1.1875rem]"
                    >
                      {formatNoOrphans(day.title, { mode: 'title' })}
                    </h2>
                    {dayAcc.headerAccommodation && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--wada-ink-soft)]">
                        <BedDouble
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: dayColor }}
                        />
                        <span className="text-balance">
                          {formatNoOrphans(dayAcc.headerAccommodation.name, {
                            mode: 'title',
                          })}
                        </span>
                        {dayAcc.isCheckoutOnlyDay && (
                          <span className="rounded-md bg-black/5 px-1.5 py-0.5 text-[0.625rem] font-semibold text-[var(--wada-ink-muted)]">
                            Check-out
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {selectedDayId === 'all' && (
                    <button
                      type="button"
                      onClick={() => onFocusDayOnMap(day.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[0.6875rem] font-semibold transition-all hover:text-white"
                      style={{
                        borderColor: `${dayColor}40`,
                        backgroundColor: `${dayColor}12`,
                        color: dayColor,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = dayColor
                        e.currentTarget.style.color = '#ffffff'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = `${dayColor}12`
                        e.currentTarget.style.color = dayColor
                      }}
                    >
                      <Navigation className="h-3 w-3" />
                      <span>Focus Day</span>
                    </button>
                  )}
                </div>

                {day.weatherHint && (
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-[var(--wada-border)] pt-2.5 text-xs text-[var(--wada-ink-muted)]">
                    <CloudSun
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: tokens.secondary }}
                    />
                    <span className="text-pretty">
                      {formatNoOrphans(day.weatherHint, { mode: 'body' })}
                    </span>
                  </div>
                )}
              </div>

              {/* Stops & Transit Connectors */}
              {stops.length === 0 ? (
                <div className="washi-card rounded-2xl border p-5 text-center text-xs text-[var(--wada-ink-muted)]">
                  No stops added for Day {day.dayNumber} yet.
                </div>
              ) : (
                <div className="relative space-y-0">
                  {/* Start of Day: Accommodation + Transit to First Stop */}
                  {startAcc && startAccStop && stops[0] && (
                    <div>
                      <div className="washi-card group relative overflow-hidden rounded-2xl border p-3 sm:p-3.5">
                        <span
                          className="absolute inset-y-3 left-0 w-[3px] rounded-r-full"
                          style={{
                            backgroundColor: dayColor,
                            opacity: 0.55,
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 pl-1.5">
                          <div className="flex items-start gap-2.5">
                            <span
                              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ring-2 ring-[#FFFDF9] sm:h-8 sm:w-8"
                              style={{ backgroundColor: dayColor }}
                              aria-label="Start accommodation"
                            >
                              <BedDouble className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[0.625rem] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                                {dayAcc.isStartCheckout
                                  ? 'Start · Check-out Accommodation'
                                  : 'Start · Accommodation'}
                              </div>
                              <div className="mt-0.5 text-[0.875rem] leading-snug font-bold break-words text-balance text-[var(--wada-ink)]">
                                {formatNoOrphans(startAcc.name, {
                                  mode: 'title',
                                })}
                              </div>
                              {getAccommodationLocationLabel(startAcc) && (
                                <a
                                  href={buildGoogleMapsPlaceUrl(startAccStop)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-start gap-1 text-[0.6875rem] leading-snug font-medium underline decoration-current/35 underline-offset-2 transition-colors hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                  title="Open accommodation in Google Maps"
                                >
                                  <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span className="min-w-0 break-words text-pretty">
                                    {formatNoOrphans(
                                      getAccommodationLocationLabel(startAcc),
                                      { mode: 'body' },
                                    )}
                                  </span>
                                </a>
                              )}
                              {(() => {
                                const shots = getBookingScreenshots(
                                  startAcc.bookingScreenshots,
                                  startAcc.name,
                                )
                                if (shots.length === 0) return null
                                return (
                                  <div className="mt-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenPhotoLightbox?.(
                                          shots.map((s, idx) =>
                                            bookingAttachmentToLightboxPhoto(
                                              s,
                                              `${startAcc.name} booking ${s.kind === 'pdf' ? 'PDF' : 'screenshot'} ${idx + 1}`,
                                            ),
                                          ),
                                          0,
                                          `${startAcc.name} — Booking`,
                                          { variant: 'maximized' },
                                        )
                                      }
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-0.5 text-[0.6875rem] font-bold transition-colors hover:bg-white active:scale-[0.98]"
                                      style={{ color: tokens.botanicalDeep }}
                                    >
                                      <Ticket className="h-3 w-3 shrink-0" />
                                      <span>
                                        {shots.some((s) => s.kind === 'pdf')
                                          ? 'Booking File'
                                          : 'Booking Screenshot'}
                                        {shots.length > 1
                                          ? `s (${shots.length})`
                                          : ''}
                                      </span>
                                    </button>
                                  </div>
                                )
                              })()}
                            </div>
                          </div>

                          <StopHeaderPhoto
                            stop={startAccStop}
                            accentColor={dayColor}
                            onOpenPhotoLightbox={onOpenPhotoLightbox}
                          />
                        </div>
                      </div>

                      {/* Transit Connector: Start Accommodation -> First Stop */}
                      <div className="relative flex items-center gap-3 py-2 pl-7">
                        <div
                          className="absolute top-0 bottom-0 left-[2.0625rem] w-0.5 border-l-2 border-dashed sm:left-[2.3125rem]"
                          style={{
                            borderColor: 'rgba(255, 253, 249, 0.88)',
                            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.22))',
                          }}
                          aria-hidden="true"
                        />
                        {startTransitLeg ? (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              startAccStop,
                              stops[0],
                              startTransitLeg.mode,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="washi-card relative z-10 ml-3 inline-flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1 text-[0.6875rem] text-[var(--wada-ink-soft)] transition-transform hover:scale-[1.01]"
                            title="Open directions from accommodation to first stop in Google Maps"
                          >
                            <span
                              className="inline-flex items-center gap-1 font-bold"
                              style={{ color: dayColor }}
                            >
                              <TransitIcon mode={startTransitLeg.mode} />
                              {TRANSIT_MODE_LABEL[startTransitLeg.mode]}
                            </span>
                            <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink)]">
                              {startTransitLeg.duration}
                            </span>
                            {startTransitLeg.label &&
                              !/^(Train|Car|Walk)\s*·/.test(
                                startTransitLeg.label,
                              ) && (
                                <span className="text-[0.6875rem] text-pretty text-[var(--wada-ink-soft)]">
                                  ·{' '}
                                  {formatNoOrphans(startTransitLeg.label, {
                                    mode: 'body',
                                  })}
                                </span>
                              )}
                            {typeof startTransitLeg.distanceKm === 'number' &&
                              startTransitLeg.distanceKm > 0 && (
                                <span className="text-[0.65625rem] text-[var(--wada-ink-muted)]">
                                  · {formatDistanceKm(startTransitLeg.distanceKm)}
                                </span>
                              )}
                            <ExternalLink
                              className="h-3 w-3 opacity-70"
                              style={{ color: tokens.secondaryDeep }}
                            />
                          </a>
                        ) : (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              startAccStop,
                              stops[0],
                              startDefaultMode,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="washi-card relative z-10 ml-3 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[0.6875rem] font-semibold text-[var(--wada-ink-soft)]"
                          >
                            <TransitIcon mode={startDefaultMode} />
                            <span>{TRANSIT_MODE_LABEL[startDefaultMode]}</span>
                            <ExternalLink
                              className="h-3 w-3 opacity-70"
                              style={{ color: tokens.secondaryDeep }}
                            />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {stops.map((stop, idx) => {
                    const isSelected = selectedStopId === stop.id
                    const isHovered = hoveredStopId === stop.id
                    const pinNumber = pinNumberMap[stop.id] ?? idx + 1
                    const pinColor = pinColorMap[stop.id] ?? dayColor
                    const nextStop = stops[idx + 1]
                    const showTransitLeg = Boolean(
                      stop.transitToNext && nextStop,
                    )
                    const locLabel = getStopLocationLabel(stop)
                    const purposeMeta = getStopPurpose(stop.purpose)
                    const PurposeIcon = purposeMeta?.icon

                    return (
                      <div key={stop.id}>
                        <div
                          ref={(el) => {
                            cardRefs.current[stop.id] = el
                          }}
                          id={`stop-card-${stop.id}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectStop(stop)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onSelectStop(stop)
                            }
                          }}
                          onMouseEnter={() => onHoverStop(stop.id)}
                          onMouseLeave={() => onHoverStop(null)}
                          className={`washi-card group relative cursor-pointer overflow-hidden rounded-2xl border p-3.5 transition-all duration-200 focus:outline-none sm:p-4 ${
                            isSelected
                              ? 'bg-white/95 shadow-md'
                              : isHovered
                                ? '-translate-y-[1px] bg-white/92 shadow-sm'
                                : ''
                          }`}
                          style={
                            isSelected
                              ? {
                                  borderColor: pinColor,
                                  boxShadow: `0 0 0 1px ${pinColor}30, 0 12px 26px -12px ${pinColor}45`,
                                }
                              : undefined
                          }
                        >
                          {/* Left pigment spine */}
                          <span
                            className="absolute inset-y-3 left-0 w-[3px] rounded-r-full transition-all duration-200"
                            style={{
                              backgroundColor: pinColor,
                              opacity: isSelected ? 1 : isHovered ? 0.8 : 0.25,
                            }}
                            aria-hidden="true"
                          />

                          <div className="min-w-0 pl-1.5">
                            {/* Pin + Title */}
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white shadow-xs ring-2 ring-[#FFFDF9] transition-transform sm:h-8 sm:w-8 ${
                                  isSelected || isHovered ? 'scale-110' : ''
                                }`}
                                style={{
                                  backgroundColor: pinColor,
                                  boxShadow: isSelected
                                    ? `0 0 0 3px ${pinColor}28`
                                    : undefined,
                                }}
                                aria-label={`Stop ${pinNumber}`}
                              >
                                {pinNumber}
                              </span>

                              <h3 className="min-w-0 flex-1 text-[0.9375rem] leading-snug font-bold text-balance text-[var(--wada-ink)]">
                                {formatNoOrphans(stop.title, { mode: 'title' })}
                              </h3>
                            </div>

                            {/* Location */}
                            {locLabel && (
                              <div className="mt-1.5 flex items-start gap-1 text-xs text-[var(--wada-ink-muted)]">
                                <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                <span className="min-w-0 break-words text-pretty">
                                  {formatNoOrphans(locLabel, { mode: 'body' })}
                                </span>
                              </div>
                            )}

                            {/* Header Image Carousel (before write-up) */}
                            <StopHeaderPhoto
                              stop={stop}
                              accentColor={pinColor}
                              onOpenPhotoLightbox={onOpenPhotoLightbox}
                            />

                            {/* Description */}
                            {!isRichTextEmpty(stop.summary) && (
                              <div
                                className="overview-richtext stop-richtext mt-2"
                                onClick={(e) => {
                                  if ((e.target as HTMLElement).closest('a')) {
                                    e.stopPropagation()
                                  }
                                }}
                                dangerouslySetInnerHTML={{
                                  __html: formatRichTextForDisplay(stop.summary),
                                }}
                              />
                            )}

                            {/* Footer: Purpose on left, Pin & Maps actions on right */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wada-border)] pt-2.5">
                              <div className="min-w-0">
                                {purposeMeta && PurposeIcon && (
                                  <span
                                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold"
                                    style={{
                                      backgroundColor: purposeMeta.bgColor,
                                      color: purposeMeta.textColor,
                                      borderColor: purposeMeta.borderColor,
                                    }}
                                  >
                                    <PurposeIcon className="h-3 w-3 shrink-0" />
                                    <span className="truncate">
                                      {purposeMeta.label}
                                    </span>
                                  </span>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {onLocateStopOnMap && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      onLocateStopOnMap(stop)
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[0.6875rem] font-semibold transition-colors lg:hidden"
                                    style={{
                                      backgroundColor: `${pinColor}16`,
                                      color: pinColor,
                                    }}
                                    title="View pin on map"
                                  >
                                    <MapPin className="h-3 w-3" />
                                    <span>Pin</span>
                                  </button>
                                )}

                                <a
                                  href={buildGoogleMapsPlaceUrl(stop)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[0.6875rem] font-semibold transition-colors hover:bg-black/5"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <span>Maps</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Transit Connector to Next Stop */}
                        {showTransitLeg && stop.transitToNext && nextStop && (
                          <div className="relative flex items-center gap-3 py-2 pl-7">
                            <div
                              className="absolute top-0 bottom-0 left-[2.0625rem] w-0.5 border-l-2 border-dashed sm:left-[2.3125rem]"
                              style={{
                                borderColor: 'rgba(255, 253, 249, 0.88)',
                                filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.22))',
                              }}
                              aria-hidden="true"
                            />
                            <a
                              href={buildGoogleMapsDirectionsUrl(
                                stop,
                                nextStop,
                                stop.transitToNext.mode,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="washi-card relative z-10 ml-3 inline-flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1 text-[0.6875rem] text-[var(--wada-ink-soft)] transition-transform hover:scale-[1.01]"
                              title="Open directions in Google Maps"
                            >
                              <span
                                className="inline-flex items-center gap-1 font-bold"
                                style={{ color: dayColor }}
                              >
                                <TransitIcon mode={stop.transitToNext.mode} />
                                {TRANSIT_MODE_LABEL[stop.transitToNext.mode]}
                              </span>
                              <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink)]">
                                {stop.transitToNext.duration}
                              </span>
                              {stop.transitToNext.label &&
                                !/^(Train|Car|Walk)\s*·/.test(
                                  stop.transitToNext.label,
                                ) && (
                                  <span className="text-[0.6875rem] text-pretty text-[var(--wada-ink-soft)]">
                                    ·{' '}
                                    {formatNoOrphans(stop.transitToNext.label, {
                                      mode: 'body',
                                    })}
                                  </span>
                                )}
                              {typeof stop.transitToNext.distanceKm ===
                                'number' &&
                                stop.transitToNext.distanceKm > 0 && (
                                  <span className="text-[0.65625rem] text-[var(--wada-ink-muted)]">
                                    · {formatDistanceKm(stop.transitToNext.distanceKm)}
                                  </span>
                                )}
                              <ExternalLink
                                className="h-3 w-3 opacity-70"
                                style={{ color: tokens.secondaryDeep }}
                              />
                            </a>
                          </div>
                        )}
                        {!showTransitLeg && idx < stops.length - 1 && (
                          <div className="h-3" />
                        )}
                      </div>
                    )
                  })}

                  {/* End of Day: Transit from Last Stop + Accommodation */}
                  {endAcc && endAccStop && lastStop && (
                    <div>
                      {/* Transit Connector: Last Stop -> End Accommodation */}
                      <div className="relative flex items-center gap-3 py-2 pl-7">
                        <div
                          className="absolute top-0 bottom-0 left-[2.0625rem] w-0.5 border-l-2 border-dashed sm:left-[2.3125rem]"
                          style={{
                            borderColor: 'rgba(255, 253, 249, 0.88)',
                            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.22))',
                          }}
                          aria-hidden="true"
                        />
                        {endTransitLeg ? (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              lastStop,
                              endAccStop,
                              endTransitLeg.mode,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="washi-card relative z-10 ml-3 inline-flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1 text-[0.6875rem] text-[var(--wada-ink-soft)] transition-transform hover:scale-[1.01]"
                            title="Open directions from last stop to accommodation in Google Maps"
                          >
                            <span
                              className="inline-flex items-center gap-1 font-bold"
                              style={{ color: dayColor }}
                            >
                              <TransitIcon mode={endTransitLeg.mode} />
                              {TRANSIT_MODE_LABEL[endTransitLeg.mode]}
                            </span>
                            <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink)]">
                              {endTransitLeg.duration}
                            </span>
                            {endTransitLeg.label &&
                              !/^(Train|Car|Walk)\s*·/.test(
                                endTransitLeg.label,
                              ) && (
                                <span className="text-[0.6875rem] text-pretty text-[var(--wada-ink-soft)]">
                                  ·{' '}
                                  {formatNoOrphans(endTransitLeg.label, {
                                    mode: 'body',
                                  })}
                                </span>
                              )}
                            {typeof endTransitLeg.distanceKm === 'number' &&
                              endTransitLeg.distanceKm > 0 && (
                                <span className="text-[0.65625rem] text-[var(--wada-ink-muted)]">
                                  · {formatDistanceKm(endTransitLeg.distanceKm)}
                                </span>
                              )}
                            <ExternalLink
                              className="h-3 w-3 opacity-70"
                              style={{ color: tokens.secondaryDeep }}
                            />
                          </a>
                        ) : (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              lastStop,
                              endAccStop,
                              endDefaultMode,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="washi-card relative z-10 ml-3 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[0.6875rem] font-semibold text-[var(--wada-ink-soft)]"
                          >
                            <TransitIcon mode={endDefaultMode} />
                            <span>{TRANSIT_MODE_LABEL[endDefaultMode]}</span>
                            <ExternalLink
                              className="h-3 w-3 opacity-70"
                              style={{ color: tokens.secondaryDeep }}
                            />
                          </a>
                        )}
                      </div>

                      <div className="washi-card group relative overflow-hidden rounded-2xl border p-3 sm:p-3.5">
                        <span
                          className="absolute inset-y-3 left-0 w-[3px] rounded-r-full"
                          style={{
                            backgroundColor: tokens.botanical,
                            opacity: 0.65,
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 pl-1.5">
                          <div className="flex items-start gap-2.5">
                            <span
                              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ring-2 ring-[#FFFDF9] sm:h-8 sm:w-8"
                              style={{ backgroundColor: tokens.botanical }}
                              aria-label="End accommodation"
                            >
                              <BedDouble className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[0.625rem] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                                {dayAcc.isEndCheckin
                                  ? 'End · Check-in Accommodation'
                                  : 'End · Accommodation'}
                              </div>
                              <div className="mt-0.5 text-[0.875rem] leading-snug font-bold break-words text-balance text-[var(--wada-ink)]">
                                {formatNoOrphans(endAcc.name, { mode: 'title' })}
                              </div>
                              {getAccommodationLocationLabel(endAcc) && (
                                <a
                                  href={buildGoogleMapsPlaceUrl(endAccStop)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-start gap-1 text-[0.6875rem] leading-snug font-medium underline decoration-current/35 underline-offset-2 transition-colors hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                  title="Open accommodation in Google Maps"
                                >
                                  <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span className="min-w-0 break-words text-pretty">
                                    {formatNoOrphans(
                                      getAccommodationLocationLabel(endAcc),
                                      { mode: 'body' },
                                    )}
                                  </span>
                                </a>
                              )}
                              {(() => {
                                const shots = getBookingScreenshots(
                                  endAcc.bookingScreenshots,
                                  endAcc.name,
                                )
                                if (shots.length === 0) return null
                                return (
                                  <div className="mt-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenPhotoLightbox?.(
                                          shots.map((s, idx) =>
                                            bookingAttachmentToLightboxPhoto(
                                              s,
                                              `${endAcc.name} booking ${s.kind === 'pdf' ? 'PDF' : 'screenshot'} ${idx + 1}`,
                                            ),
                                          ),
                                          0,
                                          `${endAcc.name} — Booking`,
                                          { variant: 'maximized' },
                                        )
                                      }
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-0.5 text-[0.6875rem] font-bold transition-colors hover:bg-white active:scale-[0.98]"
                                      style={{ color: tokens.botanicalDeep }}
                                    >
                                      <Ticket className="h-3 w-3 shrink-0" />
                                      <span>
                                        {shots.some((s) => s.kind === 'pdf')
                                          ? 'Booking File'
                                          : 'Booking Screenshot'}
                                        {shots.length > 1
                                          ? `s (${shots.length})`
                                          : ''}
                                      </span>
                                    </button>
                                  </div>
                                )
                              })()}
                            </div>
                          </div>

                          <StopHeaderPhoto
                            stop={endAccStop}
                            accentColor={tokens.botanical}
                            onOpenPhotoLightbox={onOpenPhotoLightbox}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
