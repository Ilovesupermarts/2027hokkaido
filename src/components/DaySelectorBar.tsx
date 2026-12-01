import { Calendar, List, Map as MapIcon } from 'lucide-react'
import type { ItineraryDay } from '../types/itinerary'

export type MobileViewMode = 'timeline' | 'map'

interface DaySelectorBarProps {
  days: ItineraryDay[]
  selectedDayId: string // 'all' or day.id
  onSelectDay: (dayId: string) => void
  stopCountByDay: Record<string, number>
  totalMatchingStops: number
  isFiltering: boolean
  mobileView: MobileViewMode
  onMobileViewChange: (mode: MobileViewMode) => void
}

export function DaySelectorBar({
  days,
  selectedDayId,
  onSelectDay,
  stopCountByDay,
  totalMatchingStops,
  isFiltering,
  mobileView,
  onMobileViewChange,
}: DaySelectorBarProps) {
  return (
    <div className="border-b border-[#E5E9F0] bg-white">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        {/* Scrollable Day Pills */}
        <div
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
              <span className="text-xs font-bold tracking-tight">All 8 Days</span>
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

          <div className="mx-0.5 h-5 w-px shrink-0 bg-[#E5E9F0]" aria-hidden="true" />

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
                    opacity: !hasMatches && isFiltering && !isSelected ? 0.35 : 1,
                  }}
                />
                <div className="leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold">Day {day.dayNumber}</span>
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

        {/* Mobile / Tablet View Toggle */}
        <div className="flex shrink-0 items-center rounded-xl border border-[#E5E9F0] bg-[#F1F5F9] p-0.5 lg:hidden">
          <button
            id="mobile-view-timeline"
            type="button"
            onClick={() => onMobileViewChange('timeline')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              mobileView === 'timeline'
                ? 'bg-white text-[#1B365D] shadow-xs'
                : 'text-[#475569]'
            }`}
            aria-label="Timeline view"
          >
            <List className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Timeline</span>
          </button>
          <button
            id="mobile-view-map"
            type="button"
            onClick={() => onMobileViewChange('map')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              mobileView === 'map'
                ? 'bg-white text-[#1B365D] shadow-xs'
                : 'text-[#475569]'
            }`}
            aria-label="Map view"
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Map</span>
          </button>
        </div>
      </div>
    </div>
  )
}
