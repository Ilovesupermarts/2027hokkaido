import { ArrowRight, BookOpen, Calendar, MapPin } from 'lucide-react'
import { useMemo } from 'react'
import { deriveCircuitRoute, deriveShortDateRange } from '../data/store'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'
import type { ItineraryBundle } from '../types/itinerary'
import { isRichTextEmpty } from '../utils/sanitizeHtml'
import { formatNoOrphans, formatRichTextForDisplay } from '../utils/typography'

interface OverviewPanelProps {
  bundle: ItineraryBundle
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
  onSelectDay: (dayId: string) => void
  scrollLocked?: boolean
}

export function OverviewPanel({
  bundle,
  activePalette,
  scrollBridge,
  onSelectDay,
  scrollLocked = false,
}: OverviewPanelProps) {
  const { tokens } = activePalette
  const sanitizedHtml = useMemo(
    () => formatRichTextForDisplay(bundle.overviewContent),
    [bundle.overviewContent],
  )
  const isEmpty = useMemo(() => isRichTextEmpty(sanitizedHtml), [sanitizedHtml])
  const shortDateRange = useMemo(() => deriveShortDateRange(bundle), [bundle])
  const circuitRoute = useMemo(() => deriveCircuitRoute(bundle), [bundle])
  const totalStops = useMemo(
    () => bundle.days.reduce((sum, d) => sum + d.stops.length, 0),
    [bundle.days],
  )
  const firstDay = bundle.days[0]
  const heading =
    bundle.overviewTitle?.trim() || `${bundle.tripMetadata.title} Overview`

  return (
    <div
      onScroll={(e) => {
        if (scrollLocked) return
        const el = e.currentTarget
        scrollBridge.notifyScroll(el.scrollTop, el.scrollHeight, el.clientHeight)
      }}
      className={`thin-scrollbar flex-1 px-3 py-3 sm:px-5 sm:py-5 ${
        scrollLocked ? 'overflow-y-hidden touch-pan-y' : 'overflow-y-auto'
      }`}
    >
      <div className="space-y-4 pb-6 sm:space-y-5 sm:pb-8">
        <article
          aria-labelledby="overview-panel-heading"
          className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-6"
          style={{
            backgroundImage: `radial-gradient(circle at 100% 0%, ${tokens.primary}14 0%, transparent 52%)`,
          }}
        >
          {/* Sanzo Wada top accent bar */}
          <div
            className="absolute inset-x-0 top-0 flex h-[3px]"
            aria-hidden="true"
          >
            <div
              className="w-[54%]"
              style={{ backgroundColor: tokens.primaryDeep }}
            />
            <div
              className="w-[26%]"
              style={{ backgroundColor: tokens.tertiary }}
            />
            <div
              className="w-[20%]"
              style={{ backgroundColor: tokens.secondary }}
            />
          </div>

          {/* Header */}
          <header className="pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-code text-[0.6875rem] font-bold tracking-wide text-white shadow-2xs"
                style={{ backgroundColor: tokens.primaryDeep }}
              >
                <BookOpen className="h-3 w-3" />
                <span>OVERVIEW</span>
              </span>

              {shortDateRange && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--wada-ink-soft)]">
                  <Calendar className="h-3 w-3 text-[var(--wada-ink-muted)]" />
                  <span>{shortDateRange}</span>
                </span>
              )}

              {bundle.days.length > 0 && (
                <>
                  <span className="text-xs text-[var(--wada-border-strong)]">
                    •
                  </span>
                  <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                    {bundle.days.length}{' '}
                    {bundle.days.length === 1 ? 'Day' : 'Days'} · {totalStops}{' '}
                    {totalStops === 1 ? 'Stop' : 'Stops'}
                  </span>
                </>
              )}
            </div>

            <h2
              id="overview-panel-heading"
              className="font-editorial mt-2 text-lg font-bold text-balance text-[var(--wada-ink)] sm:text-[1.375rem]"
            >
              {formatNoOrphans(heading, { mode: 'title' })}
            </h2>

            {circuitRoute && (
              <div className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-[var(--wada-ink-muted)]">
                <MapPin
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: tokens.secondaryDeep }}
                />
                <span className="text-pretty">
                  {formatNoOrphans(circuitRoute, { mode: 'body' })}
                </span>
              </div>
            )}
          </header>

          <div
            className="my-4 border-t border-[var(--wada-border)]"
            aria-hidden="true"
          />

          {/* Rich Text Body */}
          {isEmpty ? (
            <div className="rounded-xl border border-dashed border-[var(--wada-border-strong)] bg-[var(--wada-surface-subtle)] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[var(--wada-ink)]">
                No overview content yet
              </p>
              <p className="mt-1 text-xs text-[var(--wada-ink-muted)]">
                Open Admin Studio → Overview to write your trip summary, notes,
                and highlights.
              </p>
            </div>
          ) : (
            <div
              id="overview-richtext-content"
              className="overview-richtext"
              dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
            />
          )}

          {/* Quick Jump Footer */}
          {firstDay && (
            <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wada-border)] pt-4">
              <button
                type="button"
                onClick={() => onSelectDay('all')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--wada-border-strong)] bg-[var(--wada-surface)] px-3 py-2 text-xs font-semibold text-[var(--wada-ink)] transition-colors hover:bg-white"
              >
                <Calendar className="h-3.5 w-3.5 opacity-80" />
                <span>
                  All {bundle.days.length}{' '}
                  {bundle.days.length === 1 ? 'Day' : 'Days'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectDay(firstDay.id)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-all hover:brightness-105 active:scale-[0.98]"
                style={{ backgroundColor: tokens.ink }}
              >
                <span>
                  Start Day {firstDay.dayNumber}
                  {firstDay.region ? ` · ${firstDay.region}` : ''}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </footer>
          )}
        </article>
      </div>
    </div>
  )
}
