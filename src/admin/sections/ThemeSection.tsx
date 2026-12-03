import { Check, Palette, RotateCcw, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  resolveActivePalette,
  SEASON_ORDER,
  SEASONAL_PALETTES,
  type SeasonMode,
} from '../../theme/haishokuTheme'
import type { ItineraryBundle } from '../../types/itinerary'
import { CARD_CLS } from '../ui'

interface ThemeSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

export function ThemeSection({ bundle, onChange }: ThemeSectionProps) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null)

  const { seasonMode, detectedSeason, activePalette } = useMemo(
    () => resolveActivePalette(bundle),
    [bundle],
  )
  const detectedPalette = SEASONAL_PALETTES[detectedSeason.season]

  const handleSelectMode = (mode: SeasonMode) => {
    onChange((prev) => ({
      ...prev,
      themeSeasonMode: mode,
    }))
  }

  const handleCopyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {})
    setCopiedHex(hex)
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hex ? null : prev))
    }, 1500)
  }

  return (
    <div className="space-y-6">
      {/* Theme Selection Card */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
          <div className="flex items-start gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-2xs transition-colors"
              style={{ backgroundColor: activePalette.tokens.ink }}
            >
              <Palette className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#111827]">
                  Theme Color Palette
                </h2>
                <span
                  className="rounded-full px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-white"
                  style={{ backgroundColor: activePalette.tokens.primary }}
                >
                  {seasonMode === 'auto'
                    ? `Auto · ${activePalette.seasonLabel}`
                    : `${activePalette.seasonKanji} ${activePalette.seasonLabel}`}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Choose the Sanzo Wada (配色事典) seasonal color theme shown on
                the main itinerary site, then click{' '}
                <strong>Update Main Site</strong> to apply.
              </p>
            </div>
          </div>

          {seasonMode !== 'auto' && (
            <button
              id="admin-theme-reset-auto-btn"
              type="button"
              onClick={() => handleSelectMode('auto')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:bg-slate-50 hover:text-[#111827]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to Travel Season</span>
            </button>
          )}
        </div>

        {/* Auto-Match Option */}
        <div className="mt-4">
          <button
            id="admin-theme-option-auto"
            type="button"
            role="radio"
            aria-checked={seasonMode === 'auto'}
            onClick={() => handleSelectMode('auto')}
            className={`group flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
              seasonMode === 'auto'
                ? 'border-[#1B365D] bg-[#F8FAFC] ring-2 ring-[#1B365D]/15'
                : 'border-[#E5E9F0] bg-white hover:border-[#CBD5E1] hover:bg-[#FAFBFD]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                  seasonMode === 'auto'
                    ? 'bg-[#1B365D] text-white'
                    : 'bg-[#F1F5F9] text-[#475569]'
                }`}
              >
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#111827]">
                    Auto (Match Travel Dates)
                  </span>
                  <span className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#475569]">
                    Currently {detectedPalette.seasonKanji}{' '}
                    {detectedPalette.seasonLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Automatically selects the palette matching your itinerary dates
                  {detectedSeason.dateSummary
                    ? ` (${detectedSeason.dateSummary})`
                    : ''}
                  .
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className="flex items-center -space-x-1" aria-hidden="true">
                {detectedPalette.swatches.slice(0, 4).map((sw) => (
                  <span
                    key={sw.hex}
                    className="h-4 w-4 rounded-full border border-white shadow-2xs"
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </span>
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                  seasonMode === 'auto'
                    ? 'border-[#1B365D] bg-[#1B365D] text-white'
                    : 'border-[#CBD5E1] bg-white'
                }`}
              >
                {seasonMode === 'auto' && (
                  <Check className="h-3 w-3" strokeWidth={3} />
                )}
              </span>
            </div>
          </button>
        </div>

        {/* 4 Seasonal Color Combinations */}
        <div
          role="radiogroup"
          aria-label="Seasonal theme palettes"
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {SEASON_ORDER.map((sid) => {
            const p = SEASONAL_PALETTES[sid]
            const isExplicitlySelected = seasonMode === sid
            const isAutoActive =
              seasonMode === 'auto' && detectedSeason.season === sid

            return (
              <button
                key={sid}
                id={`admin-theme-option-${sid}`}
                type="button"
                role="radio"
                aria-checked={isExplicitlySelected}
                onClick={() => handleSelectMode(sid)}
                className={`group relative overflow-hidden rounded-2xl border bg-white text-left transition-all ${
                  isExplicitlySelected
                    ? 'shadow-sm'
                    : 'border-[#E5E9F0] hover:border-[#CBD5E1] hover:shadow-2xs'
                }`}
                style={
                  isExplicitlySelected
                    ? {
                        borderColor: p.tokens.primary,
                        boxShadow: `0 0 0 2px ${p.tokens.primary}26`,
                      }
                    : undefined
                }
              >
                {/* Authentic proportional Haishoku color-block header strip */}
                <div className="flex h-2.5 w-full" aria-hidden="true">
                  {p.swatches.map((sw) => (
                    <div
                      key={sw.hex}
                      style={{
                        width: `${sw.proportion}%`,
                        backgroundColor: sw.hex,
                      }}
                    />
                  ))}
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="font-editorial flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-2xs"
                        style={{ backgroundColor: p.tokens.primary }}
                      >
                        {p.seasonKanji}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#111827]">
                            {p.seasonLabel}
                          </span>
                          {isAutoActive && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              Auto active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-[#64748B]">
                          {p.monthNote}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        isExplicitlySelected
                          ? 'border-transparent text-white'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                      style={
                        isExplicitlySelected
                          ? { backgroundColor: p.tokens.primary }
                          : undefined
                      }
                    >
                      {isExplicitlySelected && (
                        <Check className="h-3 w-3" strokeWidth={3} />
                      )}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="font-editorial text-sm font-bold text-[#111827]">
                      {p.title}
                    </div>
                    <div className="font-jp text-[11px] text-[#64748B]">
                      {p.jpTitle}
                    </div>
                  </div>

                  {/* 5-color swatch dots */}
                  <div className="mt-3 flex items-center gap-1.5">
                    {p.swatches.map((sw) => (
                      <span
                        key={sw.hex}
                        title={`${sw.name} (${sw.hex})`}
                        className="h-5 flex-1 rounded-md border border-black/10"
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Active Palette Details & Swatch Plate */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E9F0] bg-white shadow-2xs">
        <div className="flex h-3 w-full" aria-hidden="true">
          {activePalette.swatches.map((sw) => (
            <div
              key={sw.hex}
              style={{
                width: `${sw.proportion}%`,
                backgroundColor: sw.hex,
              }}
            />
          ))}
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="font-mono-code text-[10.5px] font-semibold tracking-wider text-[#64748B] uppercase">
                配色事典 · {activePalette.plateCode}
              </span>
              <h3 className="font-editorial mt-1 text-lg font-bold text-[#111827]">
                {activePalette.title}
              </h3>
              <p className="font-jp text-xs font-medium text-[#64748B]">
                {activePalette.jpTitle}
              </p>
            </div>
            <span
              className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: activePalette.tokens.secondarySoft,
                color: activePalette.tokens.secondaryDeep,
              }}
            >
              Active Preview
            </span>
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
            {activePalette.description}
          </p>

          {/* 5 Swatches */}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {activePalette.swatches.map((sw) => {
              const isCopied = copiedHex === sw.hex
              return (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => handleCopyHex(sw.hex)}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] px-3 py-2.5 text-left transition-colors hover:border-[#CBD5E1] hover:bg-white"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-8 w-8 shrink-0 rounded-lg border border-black/10 shadow-2xs"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1.5">
                        <span className="truncate text-xs font-bold text-[#111827]">
                          {sw.name}
                        </span>
                        <span className="font-jp shrink-0 text-[10.5px] text-[#64748B]">
                          {sw.jpName}
                        </span>
                      </div>
                      <div className="truncate text-[10.5px] text-[#64748B]">
                        {sw.role}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono-code text-[10.5px] font-semibold text-[#475569]">
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      sw.hex
                    )}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Day Pigment Preview */}
          <div className="mt-4 border-t border-[#F1F5F9] pt-4">
            <div className="text-[10.5px] font-bold tracking-wider text-[#64748B] uppercase">
              Day Route &amp; Pin Colors
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {activePalette.dayColors.map((hex, idx) => (
                <span
                  key={`${hex}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono-code text-[10.5px] font-bold text-white shadow-2xs"
                  style={{ backgroundColor: hex }}
                >
                  Day {idx + 1}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
