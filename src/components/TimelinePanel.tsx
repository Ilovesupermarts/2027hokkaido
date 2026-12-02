import {
  BedDouble,
  Bus,
  CableCar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CloudSnow,
  Copy,
  ExternalLink,
  Footprints,
  MapPin,
  Navigation,
  Plane,
  SearchX,
  Sparkles,
  Star,
  TrainFront,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatConnectedFlightRoute } from '../data/airports'
import {
  BOOKING_META,
  CATEGORY_META,
  TRANSIT_MODE_LABEL,
} from '../data/categories'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type {
  DayFlight,
  ItineraryDay,
  ItineraryStop,
  TransitMode,
} from '../types/itinerary'
import { formatDayDisplayDate } from '../utils/dates'
import type { InkScrollBridge } from '../theme/inkScrollBridge'

interface TimelinePanelProps {
  visibleDays: { day: ItineraryDay; stops: ItineraryStop[] }[]
  selectedDayId: string
  selectedStopId: string | null
  selectedFlightId?: string | null
  hoveredStopId: string | null
  selectionSource: 'timeline' | 'map' | 'hub'
  pinNumberMap: Record<string, number>
  pinColorMap: Record<string, string>
  dayColorMap: Record<string, string>
  completedStopIds: Set<string>
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
  onSelectStop: (stop: ItineraryStop) => void
  onSelectFlight?: (flight: DayFlight) => void
  onLocateStopOnMap?: (stop: ItineraryStop) => void
  onHoverStop: (stopId: string | null) => void
  onToggleComplete: (stopId: string) => void
  onFocusDayOnMap: (dayId: string) => void
  onResetFilters: () => void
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
  }
}

export function TimelinePanel({
  visibleDays,
  selectedDayId,
  selectedStopId,
  selectedFlightId = null,
  hoveredStopId,
  selectionSource,
  pinNumberMap,
  pinColorMap,
  dayColorMap,
  completedStopIds,
  activePalette,
  scrollBridge,
  onSelectStop,
  onSelectFlight,
  onLocateStopOnMap,
  onHoverStop,
  onToggleComplete,
  onFocusDayOnMap,
  onResetFilters,
}: TimelinePanelProps) {
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const { tokens, categoryColors } = activePalette

  useEffect(() => {
    if (!selectedStopId || selectionSource === 'timeline') return
    const el = cardRefs.current[selectedStopId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [selectedStopId, selectionSource])

  const handleCopyJapanese = (stop: ItineraryStop, e: React.MouseEvent) => {
    e.stopPropagation()
    const text = `${stop.japaneseName} (${stop.address})`
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedId(stop.id)
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === stop.id ? null : prev))
    }, 1800)
  }

  const totalVisibleStops = visibleDays.reduce(
    (sum, item) => sum + item.stops.length,
    0,
  )
  const totalVisibleFlights = visibleDays.reduce(
    (sum, item) => sum + (item.day.flights?.length ?? 0),
    0,
  )

  if (totalVisibleStops === 0 && totalVisibleFlights === 0) {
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
            No matching stops found
          </h3>
          <p className="mt-1 max-w-xs text-sm text-[var(--wada-ink-muted)]">
            Try broadening your search keyword or switching to another day or
            category filter.
          </p>
          <button
            id="empty-reset-filters-btn"
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm transition-transform hover:scale-[1.02]"
            style={{ backgroundColor: tokens.primary }}
          >
            Reset all filters
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      onScroll={(e) => {
        const el = e.currentTarget
        scrollBridge.notifyScroll(el.scrollTop, el.scrollHeight, el.clientHeight)
      }}
      className="thin-scrollbar flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-5"
    >
      <div className="space-y-6 pb-6 sm:space-y-8 sm:pb-8">
        {visibleDays.map(({ day, stops }) => {
          const dayFlights = day.flights ?? []
          if (stops.length === 0 && dayFlights.length === 0) return null
          const flightRouteSummary = formatConnectedFlightRoute(dayFlights)
          const dayColor = dayColorMap[day.id] ?? day.accentColor

          return (
            <section
              key={day.id}
              aria-labelledby={`day-heading-${day.id}`}
              className="space-y-2.5 sm:space-y-3"
            >
              {/* Editorial Haishoku Day Header Card */}
              <div
                className="washi-card relative overflow-hidden rounded-2xl border p-3.5 sm:p-4"
                style={{
                  backgroundImage: `radial-gradient(circle at 100% 0%, ${dayColor}16 0%, transparent 56%)`,
                }}
              >
                {/* Mini Haishoku 3-band color-block strip along top */}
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
                        className="inline-flex items-center rounded-md px-2 py-0.5 font-mono-code text-[11px] font-bold text-white shadow-2xs"
                        style={{ backgroundColor: dayColor }}
                      >
                        DAY {day.dayNumber}
                      </span>
                      <span className="text-xs font-semibold text-[var(--wada-ink-soft)]">
                        {formatDayDisplayDate(day)}
                      </span>
                      <span className="text-xs text-[var(--wada-border-strong)]">
                        •
                      </span>
                      <span
                        className="text-xs font-bold"
                        style={{ color: dayColor }}
                      >
                        {day.region}
                      </span>
                    </div>
                    <h2
                      id={`day-heading-${day.id}`}
                      className="font-editorial mt-1.5 text-base font-bold text-[var(--wada-ink)] sm:text-[19px]"
                    >
                      {day.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                      {day.subtitle}
                    </p>
                  </div>

                  {selectedDayId === 'all' && (
                    <button
                      type="button"
                      onClick={() => onFocusDayOnMap(day.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all hover:text-white"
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

                {/* Day Quick Meta Strip */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--wada-border)] pt-2.5 text-[11px] text-[var(--wada-ink-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <CloudSnow
                      className="h-3.5 w-3.5"
                      style={{ color: tokens.secondary }}
                    />
                    <span>{day.weatherHint}</span>
                  </span>
                  {day.overnightBase && (
                    <span className="inline-flex items-center gap-1.5">
                      <BedDouble
                        className="h-3.5 w-3.5"
                        style={{ color: tokens.botanical }}
                      />
                      <span className="font-semibold text-[var(--wada-ink-soft)]">
                        {day.overnightBase}
                      </span>
                    </span>
                  )}
                </div>

                {/* General Flight Route & Individual Flight Legs */}
                {dayFlights.length > 0 && (
                  <div className="mt-2.5 space-y-2 border-t border-[var(--wada-border)] pt-2.5">
                    {flightRouteSummary && (
                      <div
                        className="flex items-center gap-1.5 text-[11px] font-bold"
                        style={{ color: tokens.secondaryDeep }}
                      >
                        <Plane
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: tokens.secondary }}
                        />
                        <span>Flight Route:</span>
                        <span className="font-mono-code tracking-tight text-[var(--wada-ink)]">
                          {flightRouteSummary}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {dayFlights.map((fl) => {
                        const isSelected = selectedFlightId === fl.id
                        return (
                          <button
                            key={fl.id}
                            type="button"
                            onClick={() => onSelectFlight?.(fl)}
                            className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-[11px] transition-all"
                            style={
                              isSelected
                                ? {
                                    borderColor: tokens.secondary,
                                    backgroundColor: tokens.secondarySoft,
                                    boxShadow: `0 0 0 2px ${tokens.secondary}26`,
                                  }
                                : {
                                    borderColor: tokens.border,
                                    backgroundColor: 'rgba(255,255,255,0.75)',
                                  }
                            }
                            title="Show this flight route on map"
                          >
                            <Plane
                              className="h-3 w-3 shrink-0"
                              style={{ color: tokens.secondary }}
                            />
                            <span className="font-mono-code font-bold text-[var(--wada-ink)]">
                              {fl.flightNumber || 'FLIGHT'}
                            </span>
                            {(fl.origin || fl.destination) && (
                              <span className="font-mono-code font-semibold text-[var(--wada-ink)]">
                                {fl.origin} → {fl.destination}
                              </span>
                            )}
                            {(fl.departureTime || fl.arrivalTime) && (
                              <span className="font-mono-code text-[var(--wada-ink-soft)]">
                                {fl.departureTime}–{fl.arrivalTime}
                              </span>
                            )}
                            {fl.duration && (
                              <span className="rounded bg-white/90 px-1 py-0.2 font-mono-code text-[10px] text-[var(--wada-ink-muted)] ring-1 ring-black/8">
                                {fl.duration}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Chronological Stops */}
              <div className="relative space-y-0">
                {stops.map((stop, idx) => {
                  const isSelected = selectedStopId === stop.id
                  const isHovered = hoveredStopId === stop.id
                  const isCompleted = completedStopIds.has(stop.id)
                  const cat = CATEGORY_META[stop.category]
                  const catStyle = categoryColors[stop.category]
                  const booking = BOOKING_META[stop.bookingStatus]
                  const pinNumber = pinNumberMap[stop.id] ?? idx + 1
                  const pinColor = pinColorMap[stop.id] ?? catStyle.color
                  const nextStop = stops[idx + 1]
                  const showTransitLeg = Boolean(stop.transitToNext && nextStop)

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
                        className={`washi-card group relative cursor-pointer overflow-hidden rounded-2xl border p-4 transition-all duration-200 focus:outline-none ${
                          isSelected
                            ? 'bg-white/95 shadow-md'
                            : isHovered
                              ? '-translate-y-[1px] bg-white/92 shadow-sm'
                              : ''
                        } ${isCompleted ? 'opacity-78' : ''}`}
                        style={
                          isSelected
                            ? {
                                borderColor: pinColor,
                                boxShadow: `0 0 0 1px ${pinColor}30, 0 12px 26px -12px ${pinColor}45`,
                              }
                            : undefined
                        }
                      >
                        {/* Left pigment spine that illuminates on hover/selection */}
                        <span
                          className="absolute inset-y-3 left-0 w-[3px] rounded-r-full transition-all duration-200"
                          style={{
                            backgroundColor: pinColor,
                            opacity: isSelected ? 1 : isHovered ? 0.8 : 0.25,
                          }}
                          aria-hidden="true"
                        />

                        <div className="flex items-start gap-3.5 pl-1">
                          {/* Matching Numbered Pin Badge */}
                          <div className="flex flex-col items-center pt-0.5">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white shadow-xs ring-2 ring-[#FFFDF9] transition-transform ${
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
                          </div>

                          {/* Card Body */}
                          <div className="min-w-0 flex-1">
                            {/* Top Meta Row */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 font-mono-code text-xs font-semibold text-[var(--wada-ink)]">
                                  <Clock className="h-3 w-3 text-[var(--wada-ink-muted)]" />
                                  {stop.time}
                                </span>
                                <span className="text-xs text-[var(--wada-border-strong)]">
                                  ·
                                </span>
                                <span className="text-xs text-[var(--wada-ink-muted)]">
                                  {stop.duration}
                                </span>
                                <span
                                  className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: catStyle.softBg,
                                    color: catStyle.deep,
                                    borderColor: catStyle.border,
                                  }}
                                >
                                  {cat.shortLabel}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${booking.className}`}
                                >
                                  {booking.label}
                                </span>
                              </div>

                              {/* Visited Check Toggle */}
                              <button
                                id={`check-stop-${stop.id}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onToggleComplete(stop.id)
                                }}
                                title={
                                  isCompleted
                                    ? 'Mark as not visited'
                                    : 'Mark stop as visited'
                                }
                                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-all"
                                style={
                                  isCompleted
                                    ? {
                                        borderColor: `${tokens.botanical}45`,
                                        backgroundColor: tokens.botanicalSoft,
                                        color: tokens.botanicalDeep,
                                      }
                                    : {
                                        borderColor: tokens.border,
                                        backgroundColor:
                                          'rgba(255,255,255,0.65)',
                                        color: tokens.inkMuted,
                                      }
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{isCompleted ? 'Done' : 'Check'}</span>
                              </button>
                            </div>

                            {/* Title + Japanese Name */}
                            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <h3
                                className={`text-[15px] font-bold text-[var(--wada-ink)] ${
                                  isCompleted
                                    ? 'line-through decoration-[var(--wada-ink-muted)]'
                                    : ''
                                }`}
                              >
                                {stop.title}
                              </h3>
                              <span className="font-jp text-xs font-medium text-[var(--wada-ink-muted)]">
                                {stop.japaneseName}
                              </span>
                            </div>

                            {/* Highlights & Location */}
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--wada-ink-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span>{stop.neighborhood}</span>
                              </span>
                              {stop.estimatedCostJpy && (
                                <>
                                  <span className="text-[var(--wada-border-strong)]">
                                    •
                                  </span>
                                  <span className="font-semibold text-[var(--wada-ink-soft)]">
                                    {stop.estimatedCostJpy}
                                  </span>
                                </>
                              )}
                              {stop.mustSee && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: tokens.primarySoft,
                                    color: tokens.primaryDeep,
                                  }}
                                >
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  Must-See
                                </span>
                              )}
                              {stop.kidFavorite && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: tokens.tertiarySoft,
                                    color: tokens.tertiaryDeep,
                                  }}
                                >
                                  <Sparkles className="h-2.5 w-2.5" />
                                  Kid Favorite
                                </span>
                              )}
                            </div>

                            {/* Summary */}
                            <p className="mt-2 text-[13px] leading-relaxed text-[var(--wada-ink-soft)]">
                              {stop.summary}
                            </p>

                            {/* Family Tip Callout — tinted with seasonal warm highlight pigment */}
                            <div
                              className="mt-2.5 rounded-xl border-l-[3px] px-3 py-2 text-xs leading-relaxed text-[var(--wada-ink-soft)]"
                              style={{
                                backgroundColor: tokens.tertiarySoft,
                                borderLeftColor: tokens.tertiary,
                              }}
                            >
                              <span
                                className="font-bold"
                                style={{ color: tokens.tertiaryDeep }}
                              >
                                Family Tip:{' '}
                              </span>
                              {stop.familyTip}
                            </div>

                            {/* Footer Actions */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wada-border)] pt-2.5">
                              <div className="flex flex-wrap items-center gap-1">
                                {stop.tags.slice(0, 3).map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md border border-[var(--wada-border)] bg-white/70 px-2 py-0.5 text-[10px] font-medium text-[var(--wada-ink-soft)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>

                              <div className="flex items-center gap-1 sm:gap-1.5">
                                {onLocateStopOnMap && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      onLocateStopOnMap(stop)
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors lg:hidden"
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

                                <button
                                  type="button"
                                  onClick={(e) => handleCopyJapanese(stop, e)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--wada-ink-soft)] transition-colors hover:bg-black/5 hover:text-[var(--wada-ink)]"
                                  title="Copy Japanese name & address for taxi or navigation"
                                >
                                  {copiedId === stop.id ? (
                                    <>
                                      <Check
                                        className="h-3 w-3"
                                        style={{ color: tokens.botanical }}
                                      />
                                      <span
                                        style={{ color: tokens.botanicalDeep }}
                                      >
                                        Copied
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      <span>JP</span>
                                    </>
                                  )}
                                </button>

                                <a
                                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                    `${stop.title} ${stop.japaneseName} Hokkaido`,
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors hover:bg-black/5"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <span>Maps</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Route Connector to Next Stop */}
                      {showTransitLeg && stop.transitToNext && (
                        <div className="relative flex items-center gap-3 py-2 pl-7">
                          <div
                            className="absolute top-0 bottom-0 left-[34px] w-0.5 border-l-2 border-dashed"
                            style={{
                              borderColor: 'rgba(255, 253, 249, 0.88)',
                              filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.22))',
                            }}
                            aria-hidden="true"
                          />
                          <div className="washi-card relative z-10 ml-3 flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1 text-[11px] text-[var(--wada-ink-soft)]">
                            <span
                              className="inline-flex items-center gap-1 font-bold"
                              style={{ color: dayColor }}
                            >
                              <TransitIcon mode={stop.transitToNext.mode} />
                              {TRANSIT_MODE_LABEL[stop.transitToNext.mode]}
                            </span>
                            <span className="font-mono-code text-[10px] font-semibold text-[var(--wada-ink-muted)]">
                              {stop.transitToNext.duration}
                            </span>
                            <span className="text-[var(--wada-border-strong)]">
                              ·
                            </span>
                            <span className="text-[var(--wada-ink-soft)]">
                              {stop.transitToNext.label}
                            </span>
                          </div>
                        </div>
                      )}
                      {!showTransitLeg && idx < stops.length - 1 && (
                        <div className="h-3" />
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
