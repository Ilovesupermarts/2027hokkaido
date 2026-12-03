import { Image as ImageIcon, Mountain } from 'lucide-react'
import type {
  DetectedSeasonInfo,
  SeasonalPalette,
  SeasonMode,
} from '../theme/haishokuTheme'
import type { TripMetadata } from '../types/itinerary'
import { PalettePopover } from './PalettePopover'

interface HeaderProps {
  tripMetadata: TripMetadata
  shortDateRange: string
  activePalette: SeasonalPalette
  detectedSeason: DetectedSeasonInfo
  seasonMode: SeasonMode
  onSeasonModeChange: (mode: SeasonMode) => void
  onBackToIntro?: () => void
}

export function Header({
  tripMetadata,
  shortDateRange,
  activePalette,
  detectedSeason,
  seasonMode,
  onSeasonModeChange,
  onBackToIntro,
}: HeaderProps) {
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

      <div className="mx-auto flex h-12 max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-6 lg:h-15">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
          <div
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm lg:h-9 lg:w-9"
            style={{
              background: `linear-gradient(135deg, ${tokens.ink} 0%, ${tokens.secondary} 100%)`,
            }}
            aria-hidden="true"
          >
            <Mountain className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={2.1} />
            <span
              className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FAF7F1] lg:h-3 lg:w-3"
              style={{ backgroundColor: tokens.primary }}
            />
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <h2 className="font-editorial truncate text-[16px] font-bold tracking-tight text-[var(--wada-ink)] lg:text-xl">
              {tripMetadata.title}
            </h2>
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
        </div>

        {/* Right Controls: Back to Intro & Seasonal Palette Picker */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {onBackToIntro && (
            <button
              id="header-back-to-intro-btn"
              type="button"
              onClick={onBackToIntro}
              title="Scroll back to photo intro"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] px-2.5 text-xs font-semibold text-[var(--wada-ink)] transition-colors hover:border-[var(--wada-border-strong)] hover:bg-white lg:h-9 lg:px-3"
            >
              <ImageIcon className="h-3.5 w-3.5 text-[var(--wada-secondary-deep)]" />
              <span className="hidden sm:inline">Intro</span>
            </button>
          )}
          <PalettePopover
            activePalette={activePalette}
            detectedSeason={detectedSeason}
            seasonMode={seasonMode}
            onSeasonModeChange={onSeasonModeChange}
          />
        </div>
      </div>
    </header>
  )
}
