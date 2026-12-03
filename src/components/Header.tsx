import { Mountain } from 'lucide-react'
import type { ReaderFontSize } from '../theme/fontSize'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { TripMetadata } from '../types/itinerary'
import { FontSizePopover } from './FontSizePopover'

interface HeaderProps {
  tripMetadata: TripMetadata
  shortDateRange: string
  activePalette: SeasonalPalette
  fontSize: ReaderFontSize
  onFontSizeChange: (size: ReaderFontSize) => void
}

export function Header({
  tripMetadata,
  shortDateRange,
  activePalette,
  fontSize,
  onFontSizeChange,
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
            <h2 className="font-editorial truncate text-base font-bold tracking-tight text-[var(--wada-ink)] lg:text-xl">
              {tripMetadata.title}
            </h2>
            {shortDateRange && (
              <span
                className="hidden shrink-0 rounded-full border px-2 py-0.5 font-mono-code text-[0.625rem] font-semibold min-[420px]:inline-flex lg:px-2.5 lg:text-[0.6875rem]"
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

        {/* Right Control: Font Size Adjuster for Easy Reading */}
        <div className="flex items-center">
          <FontSizePopover
            fontSize={fontSize}
            onFontSizeChange={onFontSizeChange}
            activePalette={activePalette}
          />
        </div>
      </div>
    </header>
  )
}
