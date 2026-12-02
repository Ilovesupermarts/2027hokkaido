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
import {
  BOOKING_META,
  CATEGORY_META,
  TRANSIT_MODE_LABEL,
} from '../data/categories'
import { formatConnectedFlightRoute } from '../data/airports'
import type {
  DayFlight,
  ItineraryDay,
  ItineraryStop,
  TransitMode,
} from '../types/itinerary'
import { formatDayDisplayDate } from '../utils/dates'

interface TimelinePanelProps {
  visibleDays: { day: ItineraryDay; stops: ItineraryStop[] }[]
  selectedDayId: string
  selectedStopId: string | null
  selectedFlightId?: string | null
  hoveredStopId: string | null
  selectionSource: 'timeline' | 'map' | 'hub'
  pinNumberMap: Record<string, number>
  pinColorMap: Record<string, string>
  completedStopIds: Set<string>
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
  completedStopIds,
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
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <SearchX className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-bold text-[#111827]">
          No matching stops found
        </h3>
        <p className="mt-1 max-w-xs text-sm text-[#64748B]">
          Try broadening your search keyword or switching to another day or
          category filter.
        </p>
        <button
          id="empty-reset-filters-btn"
          type="button"
          onClick={onResetFilters}
          className="mt-4 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
        >
          Reset all filters
        </button>
      </div>
    )
  }

  return (
    <div className="thin-scrollbar flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-5">
      <div className="space-y-6 pb-6 sm:space-y-8 sm:pb-8">
        {visibleDays.map(({ day, stops }) => {
          const dayFlights = day.flights ?? []
          if (stops.length === 0 && dayFlights.length === 0) return null
          const flightRouteSummary = formatConnectedFlightRoute(dayFlights)

          return (
            <section
              key={day.id}
              aria-labelledby={`day-heading-${day.id}`}
              className="space-y-2.5 sm:space-y-3"
            >
              {/* Day Header */}
              <div className="rounded-2xl border border-[#E5E9F0] bg-white p-3.5 shadow-2xs sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded-md px-2 py-0.5 font-mono-code text-[11px] font-semibold text-white"
                        style={{ backgroundColor: day.accentColor }}
                      >
                        DAY {day.dayNumber}
                      </span>
                      <span className="text-xs font-semibold text-[#475569]">
                        {formatDayDisplayDate(day)}
                      </span>
                      <span className="text-xs text-slate-300">•</span>
                      <span className="text-xs font-semibold text-[#1B365D]">
                        {day.region}
                      </span>
                    </div>
                    <h2
                      id={`day-heading-${day.id}`}
                      className="mt-1.5 text-base font-bold text-[#111827] sm:text-lg"
                    >
                      {day.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                      {day.subtitle}
                    </p>
                  </div>

                  {selectedDayId === 'all' && (
                    <button
                      type="button"
                      onClick={() => onFocusDayOnMap(day.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCE2EC] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D]/30 hover:bg-[#1B365D]/5"
                    >
                      <Navigation className="h-3 w-3" />
                      <span>Focus Day</span>
                    </button>
                  )}
                </div>

                {/* Day Quick Meta Strip */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#F1F5F9] pt-2.5 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <CloudSnow className="h-3.5 w-3.5 text-[#3B6E8C]" />
                    <span>{day.weatherHint}</span>
                  </span>
                  {day.overnightBase && (
                    <span className="inline-flex items-center gap-1.5">
                      <BedDouble className="h-3.5 w-3.5 text-[#1E7A6E]" />
                      <span className="font-medium text-[#334155]">
                        {day.overnightBase}
                      </span>
                    </span>
                  )}
                </div>

                {/* General Flight Route & Individual Flight Legs (when flights are detected) */}
                {dayFlights.length > 0 && (
                  <div className="mt-2.5 space-y-2 border-t border-[#F1F5F9] pt-2.5">
                    {flightRouteSummary && (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0369A1]">
                        <Plane className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
                        <span>Flight Route:</span>
                        <span className="font-mono-code tracking-tight text-[#1B365D]">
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
                            className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left text-[11px] transition-colors ${
                              isSelected
                                ? 'border-[#0284C7] bg-sky-50 ring-1 ring-[#0284C7]/30'
                                : 'border-[#1B365D]/15 bg-[#F8FAFC] hover:border-[#0284C7]/40 hover:bg-sky-50/60'
                            }`}
                            title="Show this flight route on map"
                          >
                            <Plane className="h-3 w-3 shrink-0 text-[#0284C7]" />
                            <span className="font-mono-code font-bold text-[#1B365D]">
                              {fl.flightNumber || 'FLIGHT'}
                            </span>
                            {(fl.origin || fl.destination) && (
                              <span className="font-mono-code font-semibold text-[#111827]">
                                {fl.origin} → {fl.destination}
                              </span>
                            )}
                            {(fl.departureTime || fl.arrivalTime) && (
                              <span className="font-mono-code text-[#475569]">
                                {fl.departureTime}–{fl.arrivalTime}
                              </span>
                            )}
                            {fl.duration && (
                              <span className="rounded bg-white px-1 py-0.2 font-mono-code text-[10px] text-[#64748B] ring-1 ring-[#E5E9F0]">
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
                  const booking = BOOKING_META[stop.bookingStatus]
                  const pinNumber = pinNumberMap[stop.id] ?? idx + 1
                  const pinColor = pinColorMap[stop.id] ?? cat.color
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
                        className={`group relative cursor-pointer rounded-2xl border p-4 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B365D] ${
                          isSelected
                            ? 'border-[#1B365D] bg-white shadow-md ring-1 ring-[#1B365D]/15'
                            : isHovered
                              ? 'border-slate-300 bg-white shadow-sm'
                              : 'border-[#E5E9F0] bg-white hover:border-slate-300'
                        } ${isCompleted ? 'opacity-80' : ''}`}
                      >
                        <div className="flex items-start gap-3.5">
                          {/* Matching Numbered Pin Badge */}
                          <div className="flex flex-col items-center pt-0.5">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white shadow-xs transition-transform ${
                                isSelected || isHovered ? 'scale-110' : ''
                              }`}
                              style={{ backgroundColor: pinColor }}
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
                                <span className="inline-flex items-center gap-1 font-mono-code text-xs font-semibold text-[#1E293B]">
                                  <Clock className="h-3 w-3 text-[#64748B]" />
                                  {stop.time}
                                </span>
                                <span className="text-xs text-slate-300">·</span>
                                <span className="text-xs text-[#64748B]">
                                  {stop.duration}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${cat.bgSoft} ${cat.textColor} ${cat.borderColor}`}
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
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  isCompleted
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-[#E5E9F0] bg-[#F8FAFC] text-[#64748B] hover:border-slate-300 hover:text-[#111827]'
                                }`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{isCompleted ? 'Done' : 'Check'}</span>
                              </button>
                            </div>

                            {/* Title + Japanese Name */}
                            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <h3
                                className={`text-[15px] font-bold text-[#111827] ${
                                  isCompleted ? 'line-through decoration-slate-400' : ''
                                }`}
                              >
                                {stop.title}
                              </h3>
                              <span className="font-jp text-xs font-medium text-[#64748B]">
                                {stop.japaneseName}
                              </span>
                            </div>

                            {/* Highlights & Location */}
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span>{stop.neighborhood}</span>
                              </span>
                              {stop.estimatedCostJpy && (
                                <>
                                  <span className="text-slate-300">•</span>
                                  <span className="font-medium text-[#475569]">
                                    {stop.estimatedCostJpy}
                                  </span>
                                </>
                              )}
                              {stop.mustSee && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#C85A32]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#A64522]">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  Must-See
                                </span>
                              )}
                              {stop.kidFavorite && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#B47616]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#8F5B0B]">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  Kid Favorite
                                </span>
                              )}
                            </div>

                            {/* Summary */}
                            <p className="mt-2 text-[13px] leading-relaxed text-[#374151]">
                              {stop.summary}
                            </p>

                            {/* Family Tip Callout */}
                            <div className="mt-2.5 rounded-xl bg-[#F8F6F2] px-3 py-2 text-xs leading-relaxed text-[#475569]">
                              <span className="font-semibold text-[#8F5B0B]">
                                Family Tip:{' '}
                              </span>
                              {stop.familyTip}
                            </div>

                            {/* Footer Actions */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                              <div className="flex flex-wrap items-center gap-1">
                                {stop.tags.slice(0, 3).map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-medium text-[#475569]"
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
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#1B365D]/8 px-2 py-1 text-[11px] font-semibold text-[#1B365D] transition-colors active:bg-[#1B365D]/15 lg:hidden"
                                    title="View pin on map"
                                  >
                                    <MapPin className="h-3 w-3" />
                                    <span>Pin</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={(e) => handleCopyJapanese(stop, e)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:bg-slate-100 hover:text-[#111827]"
                                  title="Copy Japanese name & address for taxi or navigation"
                                >
                                  {copiedId === stop.id ? (
                                    <>
                                      <Check className="h-3 w-3 text-emerald-600" />
                                      <span className="text-emerald-700">Copied</span>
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
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1B365D] transition-colors hover:bg-[#1B365D]/8"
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
                            className="absolute top-0 bottom-0 left-[31px] w-0.5 border-l-2 border-dashed border-slate-300"
                            aria-hidden="true"
                          />
                          <div className="relative z-10 ml-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E9F0] bg-[#FAFBFD] px-2.5 py-1 text-[11px] text-[#475569]">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#1B365D]">
                              <TransitIcon mode={stop.transitToNext.mode} />
                              {TRANSIT_MODE_LABEL[stop.transitToNext.mode]}
                            </span>
                            <span className="font-mono-code text-[10px] font-semibold text-[#64748B]">
                              {stop.transitToNext.duration}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-[#475569]">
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
