import { CheckCircle2, Compass, Info, Mountain } from 'lucide-react'
import type {
  DetectedSeasonInfo,
  SeasonalPalette,
  SeasonMode,
} from '../theme/haishokuTheme'
import type { TripMetadata } from '../types/itinerary'
import { PalettePopover } from './PalettePopover'

export type ActiveTab = 'itinerary' | 'info'

interface HeaderProps {
  tripMetadata: TripMetadata
  shortDateRange: string
  activeTab: ActiveTab
  onTabChange: (tab: ActiveTab) => void
  completedCount: number
  totalStops: number
  activePalette: SeasonalPalette
  detectedSeason: DetectedSeasonInfo
  seasonMode: SeasonMode
  onSeasonModeChange: (mode: SeasonMode) => void
}

export function Header({
  tripMetadata,
  shortDateRange,
  activeTab,
  onTabChange,
  completedCount,
  totalStops,
  activePalette,
  detectedSeason,
  seasonMode,
  onSeasonModeChange,
}: HeaderProps) {
  const progressPct =
    totalStops > 0 ? Math.round((completedCount / totalStops) * 100) : 0
  const { tokens } = activePalette

  return (
    <header className="washi-bar sticky top-0 z-40 shrink-0 border-b">
      {/* Sanzo Wada Haishoku Jiten proportional color-block ribbon */}
      <div className="flex h-[3px] w-full" aria-hidden="true">
        {activePalette.swatches.map((sw) => (
          <div
            key={sw.hex}
            className="h-full transition-colors duration-500"
            style={{
              width: `${sw.proportion}%`,
              backgroundColor: sw.hex,
            }}
          />
        ))}
      </div>

      <div className="mx-auto flex h-12 max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-6 lg:h-16">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
          <button
            id="brand-home-btn"
            type="button"
            onClick={() => onTabChange('itinerary')}
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm transition-transform hover:scale-[1.04] active:scale-[0.98] lg:h-10 lg:w-10"
            style={{
              background: `linear-gradient(135deg, ${tokens.ink} 0%, ${tokens.secondary} 100%)`,
            }}
            aria-label={`${tripMetadata.title} Home`}
          >
            <Mountain className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={2.1} />
            {/* Signature Wada lacquer seal dot */}
            <span
              className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FAF7F1] lg:h-3 lg:w-3"
              style={{ backgroundColor: tokens.primary }}
              aria-hidden="true"
            />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-editorial truncate text-[16px] font-bold tracking-tight text-[var(--wada-ink)] lg:text-xl">
                {tripMetadata.title}
              </h1>
              {shortDateRange && (
                <span
                  className="hidden shrink-0 rounded-full border px-2 py-0.5 font-mono-code text-[10px] font-semibold min-[420px]:inline-flex lg:px-2.5 lg:text-[11px]"
                  style={{
                    backgroundColor: tokens.primarySoft,
                    borderColor: `${tokens.primary}38`,
                    color: tokens.primaryDeep,
                  }}
                >
                  {shortDateRange}
                </span>
              )}
            </div>
            <p className="hidden truncate text-xs text-[var(--wada-ink-muted)] lg:block">
              {tripMetadata.subtitle}
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-2.5">
          {/* Interactive Haishoku Jiten Seasonal Palette Inspector */}
          <PalettePopover
            activePalette={activePalette}
            detectedSeason={detectedSeason}
            seasonMode={seasonMode}
            onSeasonModeChange={onSeasonModeChange}
          />

          {/* Progress indicator with seasonal ink gradient bar */}
          <div
            className="flex items-center gap-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] px-2.5 py-1 backdrop-blur-md lg:gap-2 lg:px-3 lg:py-1.5"
            title="Stops checked off during the trip"
          >
            <CheckCircle2
              className="h-3.5 w-3.5 lg:h-4 lg:w-4"
              style={{ color: tokens.botanical }}
            />
            <span className="font-mono-code text-[11px] font-semibold text-[var(--wada-ink)] lg:text-xs">
              {completedCount}/{totalStops}
            </span>
            <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-black/8 sm:block">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  background: `linear-gradient(90deg, ${tokens.secondary}, ${tokens.botanical}, ${tokens.tertiary})`,
                }}
              />
            </div>
          </div>

          {/* Primary Segmented Nav (desktop; mobile uses MobileBottomNav) */}
          <nav
            aria-label="Primary sections"
            className="hidden items-center rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] p-1 backdrop-blur-md lg:flex"
          >
            <button
              id="nav-itinerary-btn"
              type="button"
              onClick={() => onTabChange('itinerary')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all ${
                activeTab === 'itinerary'
                  ? 'text-white shadow-sm'
                  : 'text-[var(--wada-ink-soft)] hover:text-[var(--wada-ink)]'
              }`}
              style={
                activeTab === 'itinerary'
                  ? { backgroundColor: tokens.ink }
                  : undefined
              }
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
                  ? 'text-white shadow-sm'
                  : 'text-[var(--wada-ink-soft)] hover:text-[var(--wada-ink)]'
              }`}
              style={
                activeTab === 'info'
                  ? { backgroundColor: tokens.ink }
                  : undefined
              }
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
