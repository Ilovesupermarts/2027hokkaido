import { Check, Palette, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  SEASON_ORDER,
  SEASONAL_PALETTES,
  type DetectedSeasonInfo,
  type SeasonalPalette,
  type SeasonMode,
} from '../theme/haishokuTheme'

interface PalettePopoverProps {
  activePalette: SeasonalPalette
  detectedSeason: DetectedSeasonInfo
  seasonMode: SeasonMode
  onSeasonModeChange: (mode: SeasonMode) => void
}

export function PalettePopover({
  activePalette,
  detectedSeason,
  seasonMode,
  onSeasonModeChange,
}: PalettePopoverProps) {
  const [open, setOpen] = useState(false)
  const [copiedHex, setCopiedHex] = useState<string | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleCopyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {})
    setCopiedHex(hex)
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hex ? null : prev))
    }, 1500)
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        id="haishoku-palette-btn"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`Haishoku Jiten Palette — ${activePalette.seasonLabel}: ${activePalette.title}`}
        className="group flex items-center gap-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] px-2 py-1 text-left shadow-2xs backdrop-blur-md transition-all hover:border-[var(--wada-border-strong)] hover:bg-white/95 lg:gap-2 lg:px-2.5 lg:py-1.5"
      >
        {/* Overlapping Sanzo Wada ink pigment circles */}
        <span className="flex items-center -space-x-1" aria-hidden="true">
          {activePalette.swatches.slice(0, 4).map((sw) => (
            <span
              key={sw.hex}
              className="h-3.5 w-3.5 rounded-full border border-white/90 shadow-2xs transition-transform group-hover:scale-105 lg:h-4 lg:w-4"
              style={{ backgroundColor: sw.hex }}
            />
          ))}
        </span>
        <span className="hidden items-baseline gap-1 sm:inline-flex">
          <span className="font-editorial text-xs font-semibold text-[var(--wada-ink)]">
            {activePalette.seasonKanji}
          </span>
          <span className="text-[11px] font-semibold text-[var(--wada-ink-soft)]">
            {activePalette.seasonLabel}
          </span>
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="A Dictionary of Color Combinations Seasonal Palette"
          className="fixed inset-x-3 top-14 z-50 mx-auto max-w-sm overflow-hidden rounded-2xl border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/96 shadow-2xl backdrop-blur-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+10px)] sm:right-0 sm:w-[348px]"
        >
          {/* Authentic Haishoku Jiten proportional color-block header strip */}
          <div className="flex h-3 w-full">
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

          <div className="p-4">
            {/* Title row */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <Palette
                    className="h-3.5 w-3.5"
                    style={{ color: activePalette.tokens.primary }}
                  />
                  <span className="font-mono-code text-[10px] font-semibold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                    配色事典 · {activePalette.plateCode}
                  </span>
                </div>
                <h3 className="font-editorial mt-1 text-base font-bold text-[var(--wada-ink)]">
                  {activePalette.title}
                </h3>
                <p className="font-jp text-[11px] font-medium text-[var(--wada-ink-muted)]">
                  {activePalette.jpTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--wada-ink-muted)] transition-colors hover:bg-black/5 hover:text-[var(--wada-ink)]"
                aria-label="Close palette inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
              {activePalette.description}
            </p>

            {/* Auto-detected travel season badge */}
            <div
              className="mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
              style={{
                backgroundColor: activePalette.tokens.secondarySoft,
                borderColor: activePalette.tokens.border,
              }}
            >
              <div className="flex items-center gap-1.5 text-[var(--wada-ink)]">
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: activePalette.tokens.secondary }}
                />
                <span>
                  Travel dates:{' '}
                  <strong className="font-semibold">
                    {detectedSeason.dateSummary || 'Seasonal Auto'}
                  </strong>
                </span>
              </div>
              <span className="shrink-0 font-mono-code text-[10px] font-bold text-[var(--wada-secondary-deep)] uppercase">
                {SEASONAL_PALETTES[detectedSeason.season].seasonKanji}{' '}
                {SEASONAL_PALETTES[detectedSeason.season].seasonLabel}
              </span>
            </div>

            {/* Sanzo Wada 5-color Swatch Plate */}
            <div className="mt-3.5 space-y-1.5">
              {activePalette.swatches.map((sw) => {
                const isCopied = copiedHex === sw.hex
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => handleCopyHex(sw.hex)}
                    className="group flex w-full items-center justify-between gap-2.5 rounded-xl border border-[var(--wada-border)] bg-white/75 px-2.5 py-2 text-left transition-all hover:border-[var(--wada-border-strong)] hover:bg-white"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-7 w-7 shrink-0 rounded-lg border border-black/10 shadow-2xs"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <span className="truncate text-xs font-bold text-[var(--wada-ink)]">
                            {sw.name}
                          </span>
                          <span className="font-jp shrink-0 text-[10.5px] text-[var(--wada-ink-muted)]">
                            {sw.jpName}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--wada-ink-muted)]">
                          {sw.role}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono-code text-[10.5px] font-semibold text-[var(--wada-ink-soft)]">
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-[var(--wada-botanical)]" />
                          <span className="text-[var(--wada-botanical-deep)]">
                            Copied
                          </span>
                        </>
                      ) : (
                        sw.hex
                      )}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Season Mode Switcher (Auto + 4 Seasonal Combinations) */}
            <div className="mt-4 border-t border-[var(--wada-border)] pt-3">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                <span>Season Combination</span>
                {seasonMode !== 'auto' && (
                  <button
                    type="button"
                    onClick={() => onSeasonModeChange('auto')}
                    className="font-semibold text-[var(--wada-primary)] hover:underline"
                  >
                    Reset to Travel Season
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  onClick={() => onSeasonModeChange('auto')}
                  className={`rounded-lg border px-1.5 py-1.5 text-center text-[10.5px] font-bold transition-all ${
                    seasonMode === 'auto'
                      ? 'border-transparent text-white shadow-xs'
                      : 'border-[var(--wada-border)] bg-white/70 text-[var(--wada-ink-soft)] hover:bg-white'
                  }`}
                  style={
                    seasonMode === 'auto'
                      ? { backgroundColor: activePalette.tokens.ink }
                      : undefined
                  }
                >
                  Auto
                </button>
                {SEASON_ORDER.map((sid) => {
                  const p = SEASONAL_PALETTES[sid]
                  const isActive = seasonMode === sid
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => onSeasonModeChange(sid)}
                      className={`flex flex-col items-center justify-center rounded-lg border py-1 text-center transition-all ${
                        isActive
                          ? 'border-transparent text-white shadow-xs'
                          : 'border-[var(--wada-border)] bg-white/70 text-[var(--wada-ink-soft)] hover:bg-white'
                      }`}
                      style={
                        isActive ? { backgroundColor: p.tokens.primary } : undefined
                      }
                    >
                      <span className="font-editorial text-xs leading-none font-bold">
                        {p.seasonKanji}
                      </span>
                      <span className="mt-0.5 text-[9px] font-semibold opacity-90">
                        {p.seasonLabel}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
