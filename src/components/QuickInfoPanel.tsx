import {
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Search,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'
import type { QuickInfoCard } from '../types/itinerary'
import {
  extractPlainTextFromHtml,
  isRichTextEmpty,
} from '../utils/sanitizeHtml'
import { formatNoOrphans } from '../utils/typography'
import { QuickInfoRichText } from './QuickInfoRichText'

interface QuickInfoPanelProps {
  cards: QuickInfoCard[]
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
  scrollLocked?: boolean
}

export function QuickInfoPanel({
  cards,
  activePalette,
  scrollBridge,
  scrollLocked = false,
}: QuickInfoPanelProps) {
  const { tokens } = activePalette
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map())

  const [query, setQuery] = useState('')
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set())
  const [copiedToast, setCopiedToast] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const handleCopied = useCallback((copiedText: string) => {
    setCopiedToast(copiedText)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setCopiedToast(null)
      toastTimerRef.current = null
    }, 2000)
  }, [])

  const accentColors = useMemo(
    () => [
      tokens.secondaryDeep,
      tokens.primaryDeep,
      tokens.botanicalDeep,
      tokens.tertiaryDeep,
      tokens.accent5,
    ],
    [
      tokens.accent5,
      tokens.botanicalDeep,
      tokens.primaryDeep,
      tokens.secondaryDeep,
      tokens.tertiaryDeep,
    ],
  )

  const filteredCards = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) return cards
    return cards.filter((card) => {
      const titleMatch = card.title.toLowerCase().includes(trimmed)
      if (titleMatch) return true
      return extractPlainTextFromHtml(card.content)
        .toLowerCase()
        .includes(trimmed)
    })
  }, [cards, query])

  const toggleCollapse = useCallback((cardId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(cardId)) {
        next.delete(cardId)
      } else {
        next.add(cardId)
      }
      return next
    })
  }, [])

  const scrollToCard = useCallback((cardId: string) => {
    setCollapsedIds((prev) => {
      if (!prev.has(cardId)) return prev
      const next = new Set(prev)
      next.delete(cardId)
      return next
    })
    window.requestAnimationFrame(() => {
      const target = cardRefs.current.get(cardId)
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          if (scrollLocked) return
          const el = e.currentTarget
          scrollBridge.notifyScroll(
            el.scrollTop,
            el.scrollHeight,
            el.clientHeight,
          )
        }}
        className={`thin-scrollbar flex-1 px-3 py-3 sm:px-5 sm:py-5 ${
          scrollLocked ? 'overflow-y-hidden touch-pan-y' : 'overflow-y-auto'
        }`}
      >
        <div className="space-y-4 pb-10 sm:space-y-4 sm:pb-12">
          {/* Header Card */}
          <section
            aria-labelledby="quick-info-panel-heading"
            className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-5"
            style={{
              backgroundImage: `radial-gradient(circle at 100% 0%, ${tokens.secondary}16 0%, transparent 55%)`,
            }}
          >
            {/* Sanzo Wada top accent bar */}
            <div
              className="absolute inset-x-0 top-0 flex h-[3px]"
              aria-hidden="true"
            >
              <div
                className="w-[54%]"
                style={{ backgroundColor: tokens.secondaryDeep }}
              />
              <div
                className="w-[26%]"
                style={{ backgroundColor: tokens.primary }}
              />
              <div
                className="w-[20%]"
                style={{ backgroundColor: tokens.tertiary }}
              />
            </div>

            <div className="pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-code text-[0.6875rem] font-bold tracking-wide text-white shadow-2xs"
                  style={{ backgroundColor: tokens.secondaryDeep }}
                >
                  <Info className="h-3 w-3" />
                  <span>QUICK INFO</span>
                </span>
                <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                  {cards.length} {cards.length === 1 ? 'Card' : 'Cards'}
                </span>
              </div>

              <h2
                id="quick-info-panel-heading"
                className="font-editorial mt-2 text-lg font-bold text-[var(--wada-ink)] sm:text-[1.375rem]"
              >
                Trip Quick Info
              </h2>

              <p className="mt-1 text-xs leading-relaxed text-[var(--wada-ink-muted)]">
                Handy notes for transit, addresses, and check-ins. Tap any
                highlighted tag or quote block to copy it instantly.
              </p>

              {/* Search input when 4+ cards exist */}
              {cards.length >= 4 && (
                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wada-ink-muted)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter quick info cards..."
                    aria-label="Filter quick info cards"
                    className="w-full rounded-xl border border-[var(--wada-border-strong)] bg-white/85 py-1.5 pr-8 pl-8 text-xs text-[var(--wada-ink)] placeholder:text-[var(--wada-ink-muted)] focus:border-[var(--wada-secondary)] focus:bg-white focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear filter"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-0.5 text-[var(--wada-ink-muted)] hover:bg-black/5 hover:text-[var(--wada-ink)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Quick-jump title chips when 2+ cards exist */}
              {cards.length >= 2 && !query.trim() && (
                <div
                  data-no-day-swipe="true"
                  className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5"
                >
                  {cards.map((card, idx) => {
                    const accent = accentColors[idx % accentColors.length]
                    const label = card.title.trim() || `Card ${idx + 1}`
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => scrollToCard(card.id)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--wada-border)] bg-[var(--wada-surface)] px-2.5 py-1 text-[0.6875rem] font-semibold text-[var(--wada-ink)] transition-colors hover:border-[var(--wada-border-strong)] hover:bg-white active:scale-[0.98]"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: accent }}
                          aria-hidden="true"
                        />
                        <span className="max-w-[11rem] truncate">{label}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Cards List or Empty States */}
          {cards.length === 0 ? (
            <div className="washi-card rounded-2xl border p-5 sm:p-6">
              <div className="rounded-xl border border-dashed border-[var(--wada-border-strong)] bg-[var(--wada-surface-subtle)] px-4 py-8 text-center">
                <p className="text-sm font-semibold text-[var(--wada-ink)]">
                  No quick info cards yet
                </p>
                <p className="mt-1 text-xs text-[var(--wada-ink-muted)]">
                  Open Admin Studio → Quick Info to add transit notes, bus stop
                  details, addresses, and one-tap copy tags.
                </p>
              </div>
            </div>
          ) : filteredCards.length === 0 ? (
            <div className="washi-card rounded-2xl border px-4 py-7 text-center">
              <p className="text-xs font-semibold text-[var(--wada-ink)]">
                No cards match “{query.trim()}”
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-2 rounded-lg border border-[var(--wada-border-strong)] bg-white/80 px-3 py-1 text-xs font-semibold text-[var(--wada-ink)] hover:bg-white"
              >
                Show all {cards.length} cards
              </button>
            </div>
          ) : (
            <div className="space-y-3.5 sm:space-y-4">
              {filteredCards.map((card, idx) => {
                const originalIndex = cards.findIndex((c) => c.id === card.id)
                const accent =
                  accentColors[
                    (originalIndex >= 0 ? originalIndex : idx) %
                      accentColors.length
                  ]
                const isCollapsed = collapsedIds.has(card.id)
                const emptyContent = isRichTextEmpty(card.content)
                const heading = card.title.trim() || `Quick Info ${idx + 1}`

                return (
                  <article
                    key={card.id}
                    id={`quick-info-card-${card.id}`}
                    ref={(el) => {
                      if (el) {
                        cardRefs.current.set(card.id, el)
                      } else {
                        cardRefs.current.delete(card.id)
                      }
                    }}
                    className="washi-card relative scroll-mt-3 overflow-hidden rounded-2xl border transition-colors"
                  >
                    {/* Subtle card accent bar */}
                    <div
                      className="absolute inset-x-0 top-0 h-[3px]"
                      style={{ backgroundColor: accent }}
                      aria-hidden="true"
                    />

                    {/* Card Header */}
                    <header className="flex items-start justify-between gap-2 px-4 pt-3.5 pb-2.5 sm:px-5 sm:pt-4">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(card.id)}
                        aria-expanded={!isCollapsed}
                        className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left"
                      >
                        <span
                          className="mt-[0.42rem] h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/70"
                          style={{ backgroundColor: accent }}
                          aria-hidden="true"
                        />
                        <h3 className="font-editorial min-w-0 flex-1 text-base leading-[1.3] font-bold tracking-[-0.015em] text-[var(--wada-ink)] sm:text-[1.125rem]">
                          {formatNoOrphans(heading, { mode: 'title' })}
                        </h3>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCollapse(card.id)}
                        aria-label={
                          isCollapsed ? `Expand ${heading}` : `Collapse ${heading}`
                        }
                        aria-expanded={!isCollapsed}
                        className="-mt-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--wada-ink-muted)] transition-colors hover:bg-black/5 hover:text-[var(--wada-ink)]"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronUp className="h-4 w-4" />
                        )}
                      </button>
                    </header>

                    {/* Card Body */}
                    {!isCollapsed && (
                      <div className="border-t border-[var(--wada-border)] px-4 pt-3 pb-4 sm:px-5 sm:pt-3.5 sm:pb-5">
                        {emptyContent ? (
                          <p className="text-xs text-[var(--wada-ink-muted)] italic">
                            No details added yet.
                          </p>
                        ) : (
                          <QuickInfoRichText
                            html={card.content}
                            activePalette={activePalette}
                            onCopied={handleCopied}
                          />
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Floating Copy Confirmation Toast */}
      {copiedToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-center sm:inset-x-5 sm:bottom-4"
        >
          <div
            className="inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold text-white shadow-lg"
            style={{ backgroundColor: tokens.botanical }}
          >
            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.6} />
            <span className="truncate">Copied “{copiedToast}”</span>
          </div>
        </div>
      )}
    </div>
  )
}
