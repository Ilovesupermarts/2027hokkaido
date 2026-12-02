import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { ItineraryDay } from '../types/itinerary'

export type MobileViewMode = 'split' | 'timeline' | 'map'

interface DaySelectorBarProps {
  days: ItineraryDay[]
  selectedDayId: string // 'all' or day.id
  onSelectDay: (dayId: string) => void
  activePalette: SeasonalPalette
  dayColorMap: Record<string, string>
}

export function DaySelectorBar({
  days,
  selectedDayId,
  onSelectDay,
  activePalette,
  dayColorMap,
}: DaySelectorBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const totalStops = days.reduce((sum, d) => sum + d.stops.length, 0)
  const orderedIds = ['all', ...days.map((d) => d.id)]
  const currentIdx = Math.max(0, orderedIds.indexOf(selectedDayId))
  const activeColor =
    selectedDayId === 'all'
      ? activePalette.tokens.ink
      : (dayColorMap[selectedDayId] ?? activePalette.tokens.ink)

  const handleStepDay = (delta: number) => {
    const nextIdx = (currentIdx + delta + orderedIds.length) % orderedIds.length
    onSelectDay(orderedIds[nextIdx])
  }

  const updateScrollArrows = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    updateScrollArrows()
    window.addEventListener('resize', updateScrollArrows)
    return () => window.removeEventListener('resize', updateScrollArrows)
  }, [updateScrollArrows, days.length])

  const scrollStrip = (direction: -1 | 1) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: direction * 260, behavior: 'smooth' })
  }

  return (
    <div className="washi-bar relative z-20 shrink-0 border-b">
      {/* Mobile Portrait Day Controls (< lg): Full-width Prev/Dropdown/Next */}
      <div className="px-3 py-2 lg:hidden">
        <div className="flex items-center gap-1.5">
          <button
            id="mobile-prev-day-btn"
            type="button"
            onClick={() => handleStepDay(-1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] active:scale-95"
            aria-label="Previous day"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="relative min-w-0 flex-1">
            <select
              id="mobile-day-select"
              aria-label="Select itinerary day"
              value={selectedDayId}
              onChange={(e) => onSelectDay(e.target.value)}
              className="h-9 w-full appearance-none truncate rounded-xl border border-transparent pr-8 pl-3 text-xs font-bold text-white shadow-sm transition-colors focus:outline-none"
              style={{ backgroundColor: activeColor }}
            >
              <option value="all" className="bg-white text-[#12354E]">
                All {days.length} {days.length === 1 ? 'Day' : 'Days'} (
                {totalStops} stops)
              </option>
              {days.map((day) => (
                <option
                  key={day.id}
                  value={day.id}
                  className="bg-white text-[#12354E]"
                >
                  Day {day.dayNumber} · {day.shortDate} — {day.region}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-white/90" />
          </div>

          <button
            id="mobile-next-day-btn"
            type="button"
            onClick={() => handleStepDay(1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] active:scale-95"
            aria-label="Next day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Desktop Horizontal Day Pills (lg+) with Scroll Arrows */}
      <div className="mx-auto hidden max-w-[1600px] items-center justify-between gap-2 px-6 py-2.5 lg:flex">
        <div className="relative flex min-w-0 flex-1 items-center">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollStrip(-1)}
              className="absolute left-0 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/95 text-[var(--wada-ink)] shadow-sm transition-colors hover:bg-white"
              aria-label="Scroll days left"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}

          <div
            ref={scrollRef}
            onScroll={updateScrollArrows}
            role="tablist"
            aria-label="Itinerary days"
            className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
          >
            <button
              id="day-pill-all"
              role="tab"
              aria-selected={selectedDayId === 'all'}
              type="button"
              onClick={() => onSelectDay('all')}
              className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${
                selectedDayId === 'all'
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white/95'
              }`}
              style={
                selectedDayId === 'all'
                  ? { backgroundColor: activePalette.tokens.ink }
                  : undefined
              }
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 opacity-85" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-tight">
                  All {days.length} {days.length === 1 ? 'Day' : 'Days'}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono-code text-[10px] font-semibold ${
                    selectedDayId === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-black/6 text-[var(--wada-ink-soft)]'
                  }`}
                >
                  {totalStops}
                </span>
              </div>
            </button>

            <div
              className="mx-0.5 h-5 w-px shrink-0 bg-[var(--wada-border-strong)]"
              aria-hidden="true"
            />

            {days.map((day) => {
              const isSelected = selectedDayId === day.id
              const dayColor = dayColorMap[day.id] ?? day.accentColor

              return (
                <button
                  key={day.id}
                  id={`day-pill-${day.id}`}
                  role="tab"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => onSelectDay(day.id)}
                  className={`group relative flex shrink-0 items-center gap-2 overflow-hidden rounded-xl border px-3 py-1.5 text-left transition-all ${
                    isSelected
                      ? 'border-transparent text-white shadow-sm'
                      : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:-translate-y-0.5 hover:border-[var(--wada-border-strong)] hover:bg-white/95'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: dayColor,
                          boxShadow: `0 6px 16px -6px ${dayColor}80`,
                        }
                      : undefined
                  }
                >
                  {/* Signature Haishoku micro pigment dot */}
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/40 transition-transform group-hover:scale-110"
                    style={{
                      backgroundColor: isSelected ? '#FFFDF9' : dayColor,
                    }}
                  />
                  <div className="leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">
                        Day {day.dayNumber}
                      </span>
                      <span
                        className={`font-mono-code text-[10px] ${
                          isSelected
                            ? 'text-white/85'
                            : 'text-[var(--wada-ink-muted)]'
                        }`}
                      >
                        {day.shortDate}
                      </span>
                    </div>
                    <div
                      className={`max-w-[100px] truncate text-[10px] font-medium ${
                        isSelected
                          ? 'text-white/90'
                          : 'text-[var(--wada-ink-muted)]'
                      }`}
                    >
                      {day.region}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollStrip(1)}
              className="absolute right-0 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/95 text-[var(--wada-ink)] shadow-sm transition-colors hover:bg-white"
              aria-label="Scroll days right"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
