import {
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Ticket,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { ItineraryDay } from '../types/itinerary'

export type MobileViewMode = 'split' | 'timeline' | 'map'

interface DaySelectorBarProps {
  days: ItineraryDay[]
  selectedDayId: string // 'overview', 'bookings', 'quick-info', 'optional-visits', 'all', or day.id
  onSelectDay: (dayId: string) => void
  activePalette: SeasonalPalette
  dayColorMap: Record<string, string>
  quickInfoCount?: number
  bookingsCount?: number
  optionalVisitsCount?: number
}

export function DaySelectorBar({
  days,
  selectedDayId,
  onSelectDay,
  activePalette,
  dayColorMap,
  quickInfoCount = 0,
  bookingsCount = 0,
  optionalVisitsCount = 0,
}: DaySelectorBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const totalStops = days.reduce((sum, d) => sum + d.stops.length, 0)
  const orderedIds = [
    'overview',
    'bookings',
    'quick-info',
    'optional-visits',
    'all',
    ...days.map((d) => d.id),
  ]
  const currentIdx = Math.max(0, orderedIds.indexOf(selectedDayId))
  const activeColor =
    selectedDayId === 'overview'
      ? activePalette.tokens.primaryDeep
      : selectedDayId === 'bookings'
        ? activePalette.tokens.botanicalDeep
        : selectedDayId === 'quick-info'
          ? activePalette.tokens.secondaryDeep
          : selectedDayId === 'optional-visits'
            ? activePalette.tokens.tertiaryDeep
            : selectedDayId === 'all'
              ? activePalette.tokens.ink
              : (dayColorMap[selectedDayId] ?? activePalette.tokens.ink)
  const selectedDay =
    selectedDayId === 'overview' ||
    selectedDayId === 'bookings' ||
    selectedDayId === 'quick-info' ||
    selectedDayId === 'optional-visits' ||
    selectedDayId === 'all'
      ? null
      : (days.find((d) => d.id === selectedDayId) ?? null)

  const activeLabel =
    selectedDayId === 'overview'
      ? 'Overview'
      : selectedDayId === 'bookings'
        ? bookingsCount > 0
          ? `Bookings (${bookingsCount})`
          : 'Bookings'
        : selectedDayId === 'quick-info'
          ? quickInfoCount > 0
            ? `Quick Info (${quickInfoCount})`
            : 'Quick Info'
          : selectedDayId === 'optional-visits'
            ? optionalVisitsCount > 0
              ? `Optional Visits (${optionalVisitsCount})`
              : 'Optional Visits'
            : selectedDay
              ? `Day ${selectedDay.dayNumber} · ${selectedDay.shortDate} — ${selectedDay.region}`
              : `All ${days.length} ${days.length === 1 ? 'Day' : 'Days'} (${totalStops} stops)`

  const handleStepDay = (delta: number) => {
    const nextIdx = (currentIdx + delta + orderedIds.length) % orderedIds.length
    setMenuOpen(false)
    onSelectDay(orderedIds[nextIdx])
  }

  const handleChooseDay = (dayId: string) => {
    onSelectDay(dayId)
    setMenuOpen(false)
  }

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const updateScrollArrows = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    updateScrollArrows()
    window.addEventListener('resize', updateScrollArrows)
    return () => window.removeEventListener('resize', updateScrollArrows)
  }, [updateScrollArrows, days.length])

  const scrollStrip = (direction: -1 | 1) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: direction * 260, behavior: 'smooth' })
  }

  return (
    <div className="washi-bar relative z-30 shrink-0 border-b">
      {/* Mobile Portrait Day Controls (< lg): Full-width Prev / Custom Themed Dropdown / Next */}
      <div className="px-3 py-2 lg:hidden">
        <div className="flex items-center gap-1.5">
          <button
            id="mobile-prev-day-btn"
            type="button"
            onClick={() => handleStepDay(-1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] active:scale-95"
            aria-label="Previous day"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div ref={dropdownRef} className="relative min-w-0 flex-1">
            <button
              id="mobile-day-select"
              type="button"
              aria-label="Select itinerary day"
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-transparent px-3 text-left text-xs font-bold text-white shadow-sm transition-colors focus:outline-none active:scale-[0.99]"
              style={{ backgroundColor: activeColor }}
            >
              <span className="min-w-0 truncate">{activeLabel}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-white/90 transition-transform duration-150 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="listbox"
                aria-label="Itinerary days"
                className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/98 shadow-2xl backdrop-blur-xl"
              >
                {/* Haishoku seasonal accent strip */}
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

                <div className="thin-scrollbar max-h-[min(68dvh,460px)] space-y-1 overflow-y-auto p-1.5">
                  <button
                    id="mobile-day-option-overview"
                    type="button"
                    role="option"
                    aria-selected={selectedDayId === 'overview'}
                    onClick={() => handleChooseDay('overview')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selectedDayId === 'overview'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink)] hover:bg-black/5'
                    }`}
                    style={
                      selectedDayId === 'overview'
                        ? { backgroundColor: activePalette.tokens.primaryDeep }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <BookOpen
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selectedDayId === 'overview'
                            ? 'text-white/90'
                            : 'text-[var(--wada-primary-deep)]'
                        }`}
                      />
                      <span className="truncate text-xs font-bold">
                        Overview
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {selectedDayId === 'overview' && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </div>
                  </button>

                  <button
                    id="mobile-day-option-bookings"
                    type="button"
                    role="option"
                    aria-selected={selectedDayId === 'bookings'}
                    onClick={() => handleChooseDay('bookings')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selectedDayId === 'bookings'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink)] hover:bg-black/5'
                    }`}
                    style={
                      selectedDayId === 'bookings'
                        ? { backgroundColor: activePalette.tokens.botanicalDeep }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Ticket
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selectedDayId === 'bookings'
                            ? 'text-white/90'
                            : 'text-[var(--wada-botanical-deep)]'
                        }`}
                      />
                      <span className="truncate text-xs font-bold">
                        Bookings
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {bookingsCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold ${
                            selectedDayId === 'bookings'
                              ? 'bg-white/20 text-white'
                              : 'bg-black/6 text-[var(--wada-ink-muted)]'
                          }`}
                        >
                          {bookingsCount}
                        </span>
                      )}
                      {selectedDayId === 'bookings' && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </div>
                  </button>

                  <button
                    id="mobile-day-option-quick-info"
                    type="button"
                    role="option"
                    aria-selected={selectedDayId === 'quick-info'}
                    onClick={() => handleChooseDay('quick-info')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selectedDayId === 'quick-info'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink)] hover:bg-black/5'
                    }`}
                    style={
                      selectedDayId === 'quick-info'
                        ? { backgroundColor: activePalette.tokens.secondaryDeep }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Info
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selectedDayId === 'quick-info'
                            ? 'text-white/90'
                            : 'text-[var(--wada-secondary-deep)]'
                        }`}
                      />
                      <span className="truncate text-xs font-bold">
                        Quick Info
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {quickInfoCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold ${
                            selectedDayId === 'quick-info'
                              ? 'bg-white/20 text-white'
                              : 'bg-black/6 text-[var(--wada-ink-muted)]'
                          }`}
                        >
                          {quickInfoCount}{' '}
                          {quickInfoCount === 1 ? 'card' : 'cards'}
                        </span>
                      )}
                      {selectedDayId === 'quick-info' && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </div>
                  </button>

                  <button
                    id="mobile-day-option-optional-visits"
                    type="button"
                    role="option"
                    aria-selected={selectedDayId === 'optional-visits'}
                    onClick={() => handleChooseDay('optional-visits')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selectedDayId === 'optional-visits'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink)] hover:bg-black/5'
                    }`}
                    style={
                      selectedDayId === 'optional-visits'
                        ? { backgroundColor: activePalette.tokens.tertiaryDeep }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Bookmark
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selectedDayId === 'optional-visits'
                            ? 'text-white/90'
                            : 'text-[var(--wada-tertiary-deep)]'
                        }`}
                      />
                      <span className="truncate text-xs font-bold">
                        Optional Visits
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {optionalVisitsCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold ${
                            selectedDayId === 'optional-visits'
                              ? 'bg-white/20 text-white'
                              : 'bg-black/6 text-[var(--wada-ink-muted)]'
                          }`}
                        >
                          {optionalVisitsCount}
                        </span>
                      )}
                      {selectedDayId === 'optional-visits' && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedDayId === 'all'}
                    onClick={() => handleChooseDay('all')}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      selectedDayId === 'all'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink)] hover:bg-black/5'
                    }`}
                    style={
                      selectedDayId === 'all'
                        ? { backgroundColor: activePalette.tokens.ink }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Calendar
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selectedDayId === 'all'
                            ? 'text-white/90'
                            : 'text-[var(--wada-ink-muted)]'
                        }`}
                      />
                      <span className="truncate text-xs font-bold">
                        All {days.length} {days.length === 1 ? 'Day' : 'Days'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold ${
                          selectedDayId === 'all'
                            ? 'bg-white/20 text-white'
                            : 'bg-black/6 text-[var(--wada-ink-muted)]'
                        }`}
                      >
                        {totalStops} stops
                      </span>
                      {selectedDayId === 'all' && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </div>
                  </button>

                  <div
                    className="my-1 border-t border-[var(--wada-border)]"
                    aria-hidden="true"
                  />

                  {days.map((day) => {
                    const isSelected = selectedDayId === day.id
                    const dayColor = dayColorMap[day.id] ?? day.accentColor
                    return (
                      <button
                        key={day.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleChooseDay(day.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? 'text-white shadow-xs'
                            : 'text-[var(--wada-ink)] hover:bg-black/5'
                        }`}
                        style={
                          isSelected ? { backgroundColor: dayColor } : undefined
                        }
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/50"
                            style={{
                              backgroundColor: isSelected
                                ? '#FFFDF9'
                                : dayColor,
                            }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold">
                                Day {day.dayNumber}
                              </span>
                              <span
                                className={`font-mono-code text-[0.625rem] ${
                                  isSelected
                                    ? 'text-white/85'
                                    : 'text-[var(--wada-ink-muted)]'
                                }`}
                              >
                                {day.shortDate}
                              </span>
                            </div>
                            <div
                              className={`truncate text-[0.6875rem] font-medium ${
                                isSelected
                                  ? 'text-white/90'
                                  : 'text-[var(--wada-ink-soft)]'
                              }`}
                            >
                              {day.region}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-mono-code text-[0.625rem] font-semibold ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-black/6 text-[var(--wada-ink-muted)]'
                            }`}
                          >
                            {day.stops.length}
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-white" />
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            id="mobile-next-day-btn"
            type="button"
            onClick={() => handleStepDay(1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] active:scale-95"
            aria-label="Next day"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Desktop Horizontal Day Pills (lg+) with Scroll Arrows */}
      <div className="mx-auto hidden max-w-[1600px] items-center justify-between gap-2 px-6 py-2.5 lg:flex">
        <div className="relative flex min-w-0 flex-1 items-center">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollStrip(-1)}
              className="absolute left-0 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/95 text-[var(--wada-ink)] shadow-sm transition-colors hover:bg-white"
              aria-label="Scroll days left"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}

          <div
            ref={scrollRef}
            onScroll={updateScrollArrows}
            role="tablist"
            aria-label="Itinerary days"
            className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
          >
            <button
              id="day-pill-overview"
              role="tab"
              aria-selected={selectedDayId === 'overview'}
              type="button"
              onClick={() => onSelectDay('overview')}
              className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${
                selectedDayId === 'overview'
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white/95'
              }`}
              style={
                selectedDayId === 'overview'
                  ? {
                      backgroundColor: activePalette.tokens.primaryDeep,
                      boxShadow: `0 6px 16px -6px ${activePalette.tokens.primaryDeep}80`,
                    }
                  : undefined
              }
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 opacity-90" />
              <span className="text-xs font-bold tracking-tight">Overview</span>
            </button>

            <button
              id="day-pill-bookings"
              role="tab"
              aria-selected={selectedDayId === 'bookings'}
              type="button"
              onClick={() => onSelectDay('bookings')}
              className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${
                selectedDayId === 'bookings'
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white/95'
              }`}
              style={
                selectedDayId === 'bookings'
                  ? {
                      backgroundColor: activePalette.tokens.botanicalDeep,
                      boxShadow: `0 6px 16px -6px ${activePalette.tokens.botanicalDeep}80`,
                    }
                  : undefined
              }
            >
              <Ticket className="h-3.5 w-3.5 shrink-0 opacity-90" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-tight">
                  Bookings
                </span>
                {bookingsCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                      selectedDayId === 'bookings'
                        ? 'bg-white/20 text-white'
                        : 'bg-black/6 text-[var(--wada-ink-soft)]'
                    }`}
                  >
                    {bookingsCount}
                  </span>
                )}
              </div>
            </button>

            <button
              id="day-pill-quick-info"
              role="tab"
              aria-selected={selectedDayId === 'quick-info'}
              type="button"
              onClick={() => onSelectDay('quick-info')}
              className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${
                selectedDayId === 'quick-info'
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white/95'
              }`}
              style={
                selectedDayId === 'quick-info'
                  ? {
                      backgroundColor: activePalette.tokens.secondaryDeep,
                      boxShadow: `0 6px 16px -6px ${activePalette.tokens.secondaryDeep}80`,
                    }
                  : undefined
              }
            >
              <Info className="h-3.5 w-3.5 shrink-0 opacity-90" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-tight">
                  Quick Info
                </span>
                {quickInfoCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                      selectedDayId === 'quick-info'
                        ? 'bg-white/20 text-white'
                        : 'bg-black/6 text-[var(--wada-ink-soft)]'
                    }`}
                  >
                    {quickInfoCount}
                  </span>
                )}
              </div>
            </button>

            <button
              id="day-pill-optional-visits"
              role="tab"
              aria-selected={selectedDayId === 'optional-visits'}
              type="button"
              onClick={() => onSelectDay('optional-visits')}
              className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${
                selectedDayId === 'optional-visits'
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white/95'
              }`}
              style={
                selectedDayId === 'optional-visits'
                  ? {
                      backgroundColor: activePalette.tokens.tertiaryDeep,
                      boxShadow: `0 6px 16px -6px ${activePalette.tokens.tertiaryDeep}80`,
                    }
                  : undefined
              }
            >
              <Bookmark className="h-3.5 w-3.5 shrink-0 opacity-90" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-tight">
                  Optional Visits
                </span>
                {optionalVisitsCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                      selectedDayId === 'optional-visits'
                        ? 'bg-white/20 text-white'
                        : 'bg-black/6 text-[var(--wada-ink-soft)]'
                    }`}
                  >
                    {optionalVisitsCount}
                  </span>
                )}
              </div>
            </button>

            <button
              id="day-pill-all"
              role="tab"
              aria-selected={selectedDayId === 'all'}
              type="button"
              onClick={() => onSelectDay('all')}
              className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-left transition-all ${
                selectedDayId === 'all'
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white/95'
              }`}
              style={
                selectedDayId === 'all'
                  ? { backgroundColor: activePalette.tokens.ink }
                  : undefined
              }
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 opacity-85" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-tight">
                  All {days.length} {days.length === 1 ? 'Day' : 'Days'}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                    selectedDayId === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-black/6 text-[var(--wada-ink-soft)]'
                  }`}
                >
                  {totalStops}
                </span>
              </div>
            </button>

            <div
              className="mx-0.5 h-5 w-px shrink-0 bg-[var(--wada-border-strong)]"
              aria-hidden="true"
            />

            {days.map((day) => {
              const isSelected = selectedDayId === day.id
              const dayColor = dayColorMap[day.id] ?? day.accentColor

              return (
                <button
                  key={day.id}
                  id={`day-pill-${day.id}`}
                  role="tab"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => onSelectDay(day.id)}
                  className={`group relative flex shrink-0 items-center gap-2 overflow-hidden rounded-xl border px-3 py-1.5 text-left transition-all ${
                    isSelected
                      ? 'border-transparent text-white shadow-sm'
                      : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:-translate-y-0.5 hover:border-[var(--wada-border-strong)] hover:bg-white/95'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: dayColor,
                          boxShadow: `0 6px 16px -6px ${dayColor}80`,
                        }
                      : undefined
                  }
                >
                  {/* Signature Haishoku micro pigment dot */}
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/40 transition-transform group-hover:scale-110"
                    style={{
                      backgroundColor: isSelected ? '#FFFDF9' : dayColor,
                    }}
                  />
                  <div className="leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">
                        Day {day.dayNumber}
                      </span>
                      <span
                        className={`font-mono-code text-[0.625rem] ${
                          isSelected
                            ? 'text-white/85'
                            : 'text-[var(--wada-ink-muted)]'
                        }`}
                      >
                        {day.shortDate}
                      </span>
                    </div>
                    <div
                      className={`max-w-[7rem] truncate text-[0.625rem] font-medium ${
                        isSelected
                          ? 'text-white/90'
                          : 'text-[var(--wada-ink-muted)]'
                      }`}
                    >
                      {day.region}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollStrip(1)}
              className="absolute right-0 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--wada-border-strong)] bg-[var(--wada-paper)]/95 text-[var(--wada-ink)] shadow-sm transition-colors hover:bg-white"
              aria-label="Scroll days right"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
