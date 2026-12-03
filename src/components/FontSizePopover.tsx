import { ALargeSmall, Check, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  getReaderFontSizeOption,
  READER_FONT_SIZE_OPTIONS,
  type ReaderFontSize,
} from '../theme/fontSize'
import type { SeasonalPalette } from '../theme/haishokuTheme'

interface FontSizePopoverProps {
  fontSize: ReaderFontSize
  onFontSizeChange: (size: ReaderFontSize) => void
  activePalette: SeasonalPalette
}

export function FontSizePopover({
  fontSize,
  onFontSizeChange,
  activePalette,
}: FontSizePopoverProps) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const { tokens } = activePalette
  const activeOption = getReaderFontSizeOption(fontSize)
  const isEnlarged = fontSize !== 'normal'

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        id="header-font-size-btn"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Change text size (current: ${activeOption.label})`}
        title="Change text size for easier reading"
        className="inline-flex h-[34px] items-center gap-1.5 rounded-xl border px-2.5 text-[12px] font-semibold shadow-2xs transition-colors lg:h-[38px] lg:gap-2 lg:px-3 lg:text-[13px]"
        style={
          isEnlarged
            ? {
                backgroundColor: tokens.primarySoft,
                borderColor: `${tokens.primary}55`,
                color: tokens.primaryDeep,
              }
            : {
                backgroundColor: 'var(--wada-surface)',
                borderColor: 'var(--wada-border)',
                color: 'var(--wada-ink)',
              }
        }
      >
        <ALargeSmall
          className="h-[18px] w-[18px] shrink-0 lg:h-[20px] lg:w-[20px]"
          strokeWidth={2.1}
        />
        <span className="sm:hidden">{activeOption.mobileButtonLabel}</span>
        <span className="hidden sm:inline">{activeOption.buttonLabel}</span>
      </button>

      {open && (
        <div
          id="font-size-popover"
          role="dialog"
          aria-label="Reading text size"
          className="fixed inset-x-3 top-[calc(3rem+12px)] z-50 mx-auto max-w-[348px] overflow-hidden rounded-2xl border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/98 shadow-2xl backdrop-blur-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+10px)] sm:right-0 sm:w-[332px]"
        >
          {/* Seasonal accent ribbon */}
          <div className="flex h-[3px] w-full" aria-hidden="true">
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

          <div className="p-[16px]">
            {/* Title row */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-[6px]">
                  <ALargeSmall
                    className="h-[18px] w-[18px] shrink-0"
                    style={{ color: tokens.primaryDeep }}
                  />
                  <h3 className="font-editorial text-[16px] leading-tight font-bold text-[var(--wada-ink)]">
                    Text Size
                  </h3>
                </div>
                <p className="mt-[3px] text-[12.5px] leading-snug text-[var(--wada-ink-muted)]">
                  Choose a comfortable size for easy reading
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg text-[var(--wada-ink-muted)] transition-colors hover:bg-black/5 hover:text-[var(--wada-ink)]"
                aria-label="Close text size menu"
              >
                <X className="h-[17px] w-[17px]" />
              </button>
            </div>

            {/* Three large, easy-to-tap size options */}
            <div
              role="radiogroup"
              aria-label="Select text size"
              className="mt-[14px] grid grid-cols-3 gap-[8px]"
            >
              {READER_FONT_SIZE_OPTIONS.map((opt) => {
                const isSelected = fontSize === opt.id
                return (
                  <button
                    key={opt.id}
                    id={`font-size-option-${opt.id}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onFontSizeChange(opt.id)}
                    className={`relative flex min-h-[84px] flex-col items-center justify-between rounded-xl border px-[8px] py-[10px] text-center transition-all active:scale-[0.98] ${
                      isSelected
                        ? 'border-transparent text-white shadow-sm'
                        : 'border-[var(--wada-border-strong)] bg-white/85 text-[var(--wada-ink)] hover:bg-white'
                    }`}
                    style={
                      isSelected
                        ? {
                            backgroundColor: tokens.ink,
                            boxShadow: `0 6px 16px -6px ${tokens.ink}80`,
                          }
                        : undefined
                    }
                  >
                    {isSelected && (
                      <span
                        className="absolute top-[6px] right-[6px] flex h-[16px] w-[16px] items-center justify-center rounded-full bg-white/20"
                        aria-hidden="true"
                      >
                        <Check className="h-[11px] w-[11px] text-white" strokeWidth={3} />
                      </span>
                    )}

                    <span
                      className="font-editorial flex h-[30px] items-center justify-center leading-none font-bold"
                      style={{ fontSize: `${opt.glyphPx}px` }}
                      aria-hidden="true"
                    >
                      Aa
                    </span>

                    <span className="mt-[4px] text-[12.5px] leading-tight font-bold">
                      {opt.label}
                    </span>
                    <span
                      className={`font-mono-code text-[11px] font-semibold ${
                        isSelected
                          ? 'text-white/80'
                          : 'text-[var(--wada-ink-muted)]'
                      }`}
                    >
                      {opt.percent}%
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Live sample preview */}
            <div
              className="mt-[12px] rounded-xl border px-[12px] py-[10px]"
              style={{
                backgroundColor: tokens.secondarySoft,
                borderColor: tokens.border,
              }}
            >
              <div className="text-[11px] font-bold tracking-wide text-[var(--wada-ink-muted)] uppercase">
                Preview
              </div>
              <p
                className="mt-[3px] leading-snug font-medium text-[var(--wada-ink)] transition-all duration-150"
                style={{ fontSize: `${activeOption.previewPx}px` }}
              >
                Day 1 · Sapporo — Easy-to-read itinerary text
              </p>
            </div>

            {/* Reset button when enlarged */}
            {isEnlarged && (
              <div className="mt-[10px] flex justify-end">
                <button
                  type="button"
                  onClick={() => onFontSizeChange('normal')}
                  className="inline-flex items-center gap-[5px] rounded-lg px-[8px] py-[5px] text-[12.5px] font-semibold transition-colors hover:bg-black/5"
                  style={{ color: tokens.primaryDeep }}
                >
                  <RotateCcw className="h-[13px] w-[13px]" />
                  <span>Reset to Normal</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
