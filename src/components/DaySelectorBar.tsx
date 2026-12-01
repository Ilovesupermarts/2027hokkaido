import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ItineraryDay } from '../types/itinerary'

export type MobileViewMode = 'split' | 'timeline' | 'map'

interface DaySelectorBarProps {
  days: ItineraryDay[]
  selectedDayId: string // 'all' or day.id
  onSelectDay: (dayId: string) => void
  stopCountByDay: Record<string, number>
  totalMatchingStops: number
  isFiltering: boolean
}

export function DaySelectorBar({
  days,
  selectedDayId,
  onSelectDay,
  stopCountByDay,
  totalMatchingStops,
  isFiltering,
}: DaySelectorBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const orderedIds = ['all', ...days.map((d) => d.id)]
  const currentIdx = Math.max(0, orderedIds.indexOf(selectedDayId))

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
    <div className="shrink-0 border-b border-[#E5E9F0] bg-white">
      {/* Mobile Portrait Day Controls (< lg): Full-width Prev/Dropdown/Next + One-tap All & D1..D8 */}
      <div className="space-y-1.5 px-3 py-2 lg:hidden">
        <div className="flex items-center gap-1.5">
          <button
            id="mobile-prev-day-btn"
            type="button"
            onClick={() => handleStepDay(-1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E9F0] bg-[#F8FAFC] text-[#334155] active:bg-slate-100"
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
              className="h-9 w-full appearance-none truncate rounded-xl border border-[#1B365D]/20 bg-[#1B365D] pr-8 pl-3 text-xs font-bold text-white shadow-2xs focus:border-[#1B365D] focus:outline-none"
            >
              <option value="all" className="bg-white text-[#111827]">
                All {days.length} {days.length === 1 ? 'Day' : 'Days'} (
                {totalMatchingStops} stops)
              </option>
              {days.map((day) => {
                const count = stopCountByDay[day.id] ?? 0
                const suffix = isFiltering ? ` (${count})` : ''
                return (
                  <option
                    key={day.id}
                    value={day.id}
                    className="bg-white text-[#111827]"
                  >
                    Day {day.dayNumber} · {day.shortDate} — {day.region}
                    {suffix}
                  </option>
                )
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-white/90" />
          </div>

          <button
            id="mobile-next-day-btn"
            type="button"
            onClick={() => handleStepDay(1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E9F0] bg-[#F8FAFC] text-[#334155] active:bg-slate-100"
            aria-label="Next day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* One-tap All + D1..DN quick day switcher */}
        <div
          role="tablist"
          aria-label="Quick day switcher"
          className={
            days.length <= 9
              ? 'grid gap-1'
              : 'no-scrollbar flex gap-1 overflow-x-auto'
          }
          style={
            days.length <= 9
              ? {
                  gridTemplateColumns: `repeat(${days.length + 1}, minmax(0, 1fr))`,
                }
              : undefined
          }
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedDayId === 'all'}
            onClick={() => onSelectDay('all')}
            className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-bold transition-colors ${
              days.length > 9 ? 'shrink-0' : ''
            } ${
              selectedDayId === 'all'
                ? 'bg-[#1B365D] text-white shadow-2xs'
                : 'bg-[#F1F5F9] text-[#475569] active:bg-slate-200'
            }`}
          >
            All
          </button>
          {days.map((day) => {
            const isSelected = selectedDayId === day.id
            const count = stopCountByDay[day.id] ?? 0
            const dimmed = isFiltering && count === 0 && !isSelected
            return (
              <button
                key={day.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectDay(day.id)}
                className={`rounded-lg py-1.5 text-center text-[11px] font-bold transition-colors ${
                  isSelected
                    ? 'text-white shadow-2xs'
                    : dimmed
                      ? 'bg-slate-100/70 text-slate-400'
                      : 'bg-[#F1F5F9] text-[#334155] active:bg-slate-200'
                }`}
                style={
                  isSelected ? { backgroundColor: day.accentColor } : undefined
                }
              >
                D{day.dayNumber}
              </button>
            )
          })}
        </div>
      </div>

      {/* Desktop Horizontal Day Pills (lg+) with Scroll Arrows */}
      <div className="mx-auto hidden max-w-[1600px] items-center justify-between gap-2 px-6 py-2.5 lg:flex">
        <div className="relative flex min-w-0 flex-1 items-center">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollStrip(-1)}
              className="absolute left-0 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE2EC] bg-white/95 text-[#1B365D] shadow-sm transition-colors hover:bg-slate-50"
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
                  ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
                  : 'border-[#E5E9F0] bg-[#F8FAFC] text-[#334155] hover:border-slate-300 hover:bg-white'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 opacity-85" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-tight">
                  All {days.length} {days.length === 1 ? 'Day' : 'Days'}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono-code text-[10px] font-medium ${
                    selectedDayId === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {totalMatchingStops}
                </span>
              </div>
            </button>

            <div
              className="mx-0.5 h-5 w-px shrink-0 bg-[#E5E9F0]"
              aria-hidden="true"
            />

            {days.map((day) => {
              const isSelected = selectedDayId === day.id
              const count = stopCountByDay[day.id] ?? 0
              const hasMatches = count > 0

              return (
                <button
                  key={day.id}
                  id={`day-pill-${day.id}`}
                  role="tab"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => onSelectDay(day.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition-all ${
                    isSelected
                      ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
                      : hasMatches || !isFiltering
                        ? 'border-[#E5E9F0] bg-white text-[#1E293B] hover:border-slate-300 hover:bg-[#F8FAFC]'
                        : 'border-dashed border-slate-200 bg-slate-50/70 text-slate-400 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: isSelected ? '#FFFFFF' : day.accentColor,
                      opacity:
                        !hasMatches && isFiltering && !isSelected ? 0.35 : 1,
                    }}
                  />
                  <div className="leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">
                        Day {day.dayNumber}
                      </span>
                      <span
                        className={`font-mono-code text-[10px] ${
                          isSelected ? 'text-white/80' : 'text-[#64748B]'
                        }`}
                      >
                        {day.shortDate}
                      </span>
                    </div>
                    <div
                      className={`max-w-[96px] truncate text-[10px] font-medium ${
                        isSelected ? 'text-white/90' : 'text-[#64748B]'
                      }`}
                    >
                      {day.region}
                    </div>
                  </div>
                  {isFiltering && (
                    <span
                      className={`ml-0.5 rounded-full px-1.5 py-0.5 font-mono-code text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : hasMatches
                            ? 'bg-[#1B365D]/10 text-[#1B365D]'
                            : 'bg-slate-200/70 text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollStrip(1)}
              className="absolute right-0 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE2EC] bg-white/95 text-[#1B365D] shadow-sm transition-colors hover:bg-slate-50"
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
