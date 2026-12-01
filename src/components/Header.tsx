import { CheckCircle2, Compass, Info, Mountain } from 'lucide-react'
import { TRIP_METADATA } from '../data/itinerary'

export type ActiveTab = 'itinerary' | 'info'

interface HeaderProps {
  activeTab: ActiveTab
  onTabChange: (tab: ActiveTab) => void
  completedCount: number
  totalStops: number
}

export function Header({
  activeTab,
  onTabChange,
  completedCount,
  totalStops,
}: HeaderProps) {
  const progressPct = totalStops > 0 ? Math.round((completedCount / totalStops) * 100) : 0

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E9F0] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            id="brand-home-btn"
            type="button"
            onClick={() => onTabChange('itinerary')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B365D] text-white shadow-sm transition-transform hover:scale-[1.03] active:scale-[0.98]"
            aria-label="Hokkaido 2027 Home"
          >
            <Mountain className="h-5 w-5" strokeWidth={2.2} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-extrabold tracking-tight text-[#111827] sm:text-lg">
                {TRIP_METADATA.title}
              </h1>
              <span className="hidden rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[11px] font-medium text-[#334155] md:inline-block">
                {TRIP_METADATA.dateRange}
              </span>
            </div>
            <p className="truncate text-xs text-[#64748B]">
              {TRIP_METADATA.subtitle}
            </p>
          </div>
        </div>

        {/* Center / Right Navigation */}
        <div className="flex items-center gap-3">
          {/* Progress indicator (desktop) */}
          <div
            className="hidden items-center gap-2 rounded-lg border border-[#E5E9F0] bg-[#F8FAFC] px-3 py-1.5 lg:flex"
            title="Stops checked off during the trip"
          >
            <CheckCircle2 className="h-4 w-4 text-[#1E7A6E]" />
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#1E293B]">
                {completedCount}/{totalStops}
              </span>
              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#1E7A6E] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Primary Segmented Nav */}
          <nav
            aria-label="Primary sections"
            className="flex items-center rounded-xl border border-[#E5E9F0] bg-[#F1F5F9] p-1"
          >
            <button
              id="nav-itinerary-btn"
              type="button"
              onClick={() => onTabChange('itinerary')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:px-3.5 sm:text-sm ${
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
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:px-3.5 sm:text-sm ${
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
