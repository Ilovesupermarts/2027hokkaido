import { CheckCircle2, Compass, Info, Mountain } from 'lucide-react'
import type { TripMetadata } from '../types/itinerary'

export type ActiveTab = 'itinerary' | 'info'

interface HeaderProps {
  tripMetadata: TripMetadata
  shortDateRange: string
  activeTab: ActiveTab
  onTabChange: (tab: ActiveTab) => void
  completedCount: number
  totalStops: number
}

export function Header({
  tripMetadata,
  shortDateRange,
  activeTab,
  onTabChange,
  completedCount,
  totalStops,
}: HeaderProps) {
  const progressPct =
    totalStops > 0 ? Math.round((completedCount / totalStops) * 100) : 0

  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-[#E5E9F0] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-6 lg:h-16">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
          <button
            id="brand-home-btn"
            type="button"
            onClick={() => onTabChange('itinerary')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white shadow-sm transition-transform hover:scale-[1.03] active:scale-[0.98] lg:h-10 lg:w-10"
            aria-label={`${tripMetadata.title} Home`}
          >
            <Mountain className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={2.2} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-extrabold tracking-tight text-[#111827] lg:text-lg">
                {tripMetadata.title}
              </h1>
              {shortDateRange && (
                <span className="shrink-0 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono-code text-[10px] font-medium text-[#334155] lg:px-2 lg:text-[11px]">
                  {shortDateRange}
                </span>
              )}
            </div>
            <p className="hidden truncate text-xs text-[#64748B] lg:block">
              {tripMetadata.subtitle}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 lg:gap-3">
          {/* Progress indicator (compact on mobile, expanded on desktop) */}
          <div
            className="flex items-center gap-1.5 rounded-lg border border-[#E5E9F0] bg-[#F8FAFC] px-2.5 py-1 lg:gap-2 lg:px-3 lg:py-1.5"
            title="Stops checked off during the trip"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#1E7A6E] lg:h-4 lg:w-4" />
            <span className="font-mono-code text-[11px] font-semibold text-[#1E293B] lg:text-xs">
              {completedCount}/{totalStops}
            </span>
            <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 sm:block">
              <div
                className="h-full rounded-full bg-[#1E7A6E] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Primary Segmented Nav (desktop; mobile uses MobileBottomNav) */}
          <nav
            aria-label="Primary sections"
            className="hidden items-center rounded-xl border border-[#E5E9F0] bg-[#F1F5F9] p-1 lg:flex"
          >
            <button
              id="nav-itinerary-btn"
              type="button"
              onClick={() => onTabChange('itinerary')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all ${
                activeTab === 'itinerary'
                  ? 'bg-white text-[#1B365D] shadow-xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              <Compass className="h-4 w-4" />
              <span>Itinerary</span>
            </button>
            <button
              id="nav-info-hub-btn"
              type="button"
              onClick={() => onTabChange('info')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all ${
                activeTab === 'info'
                  ? 'bg-white text-[#1B365D] shadow-xs'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              <Info className="h-4 w-4" />
              <span>Trip Info Hub</span>
            </button>
          </nav>
        </div>
      </div>
    </header>
  )
}
