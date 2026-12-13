import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ItineraryDay } from '../../types/itinerary'

interface AdminDayDropdownProps {
  days: ItineraryDay[]
  activeDay: ItineraryDay | null
  onSelectDay: (dayId: string) => void
}

/**
 * Custom themed dropdown menu for selecting an itinerary day in Admin Studio.
 * Styled in Admin Studio's Pine Teal (#1E7A6E) palette so it is immediately
 * distinguishable from the Deep Navy (#1B365D) Admin Section menu.
 */
export function AdminDayDropdown({
  days,
  activeDay,
  onSelectDay,
}: AdminDayDropdownProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

  const activeIndex = activeDay
    ? Math.max(
        0,
        days.findIndex((d) => d.id === activeDay.id),
      )
    : -1

  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    const activeEl = optionRefs.current[activeIndex]
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  if (days.length === 0 || !activeDay) {
    return (
      <div className="rounded-xl border border-dashed border-[#C6E2DC] bg-[#F4FAF8] px-3.5 py-3 text-xs text-[#475569]">
        No itinerary days yet — tap <strong>Add Day</strong> above to create Day
        1.
      </div>
    )
  }

  const handleChoose = (dayId: string) => {
    onSelectDay(dayId)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleStep = (delta: -1 | 1) => {
    const targetIdx = activeIndex + delta
    if (targetIdx < 0 || targetIdx >= days.length) return
    setOpen(false)
    onSelectDay(days[targetIdx].id)
  }

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      const nextIndex =
        e.key === 'ArrowDown'
          ? (activeIndex + 1) % days.length
          : (activeIndex - 1 + days.length) % days.length
      window.requestAnimationFrame(() => {
        optionRefs.current[nextIndex]?.focus()
      })
    }
  }

  const handleOptionKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      optionRefs.current[(idx + 1) % days.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      optionRefs.current[(idx - 1 + days.length) % days.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      optionRefs.current[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      optionRefs.current[days.length - 1]?.focus()
    }
  }

  const activeStopsLabel = `${activeDay.stops.length} ${
    activeDay.stops.length === 1 ? 'stop' : 'stops'
  }`

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-1.5">
        <button
          id="admin-prev-day-btn"
          type="button"
          onClick={() => handleStep(-1)}
          disabled={activeIndex <= 0}
          aria-label="Previous day"
          className="flex h-[54px] w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#C3DFDA] bg-[#F1F9F7] text-[#155E55] transition-colors hover:bg-[#E1F3EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7A6E] active:scale-95 disabled:pointer-events-none disabled:opacity-35"
        >
          <ChevronLeft className="h-4.5 w-4.5" />
        </button>

        <button
          ref={triggerRef}
          id="admin-day-dropdown-btn"
          type="button"
          aria-label={`Selected day: Day ${activeDay.dayNumber}, ${activeDay.shortDate}, ${activeDay.region}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls="admin-day-dropdown-list"
          onClick={() => setOpen((prev) => !prev)}
          onKeyDown={handleTriggerKeyDown}
          className="flex min-h-[54px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 rounded-xl bg-[#1E7A6E] px-3 py-2 text-left text-white shadow-sm ring-1 ring-[#1E7A6E]/15 transition-colors hover:bg-[#176158] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7A6E] focus-visible:ring-offset-2 active:scale-[0.99]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg bg-white/18 leading-none text-white"
              aria-hidden="true"
            >
              <span className="text-[8px] font-bold tracking-wider text-white/80 uppercase">
                DAY
              </span>
              <span className="mt-0.5 text-sm font-extrabold">
                {activeDay.dayNumber}
              </span>
            </span>

            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="font-mono-code text-xs font-bold leading-snug text-white sm:text-sm">
                  {activeDay.shortDate}
                </span>
                <span className="rounded-md bg-white/18 px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-white">
                  {activeStopsLabel}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-white/95 sm:text-sm">
                {activeDay.region}
              </span>
            </span>
          </span>

          <ChevronDown
            className={`h-5 w-5 shrink-0 text-white/90 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          id="admin-next-day-btn"
          type="button"
          onClick={() => handleStep(1)}
          disabled={activeIndex >= days.length - 1}
          aria-label="Next day"
          className="flex h-[54px] w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#C3DFDA] bg-[#F1F9F7] text-[#155E55] transition-colors hover:bg-[#E1F3EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7A6E] active:scale-95 disabled:pointer-events-none disabled:opacity-35"
        >
          <ChevronRight className="h-4.5 w-4.5" />
        </button>
      </div>

      {open && (
        <div
          id="admin-day-dropdown-list"
          role="listbox"
          aria-label="Itinerary days"
          className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-[#BFE0DA] bg-white shadow-2xl ring-1 ring-[#1E7A6E]/12"
        >
          {/* Deep Hokkaido Pine Teal accent bar */}
          <div
            className="h-1 w-full bg-gradient-to-r from-[#1E7A6E] via-[#2A9486] to-[#47ABA0]"
            aria-hidden="true"
          />

          <div className="max-h-[min(60dvh,420px)] space-y-1 overflow-y-auto p-1.5">
            {days.map((day, idx) => {
              const isSelected = activeDay.id === day.id
              const stopCountLabel = `${day.stops.length} ${
                day.stops.length === 1 ? 'stop' : 'stops'
              }`
              return (
                <button
                  key={day.id}
                  ref={(el) => {
                    optionRefs.current[idx] = el
                  }}
                  id={`admin-day-option-${day.id}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleChoose(day.id)}
                  onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                  className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E7A6E] ${
                    isSelected
                      ? 'bg-[#1E7A6E] text-white shadow-xs'
                      : 'text-[#1E293B] hover:bg-[#EDF7F5] active:bg-[#DDF0EC]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono-code text-xs font-extrabold ${
                        isSelected
                          ? 'bg-white/18 text-white'
                          : 'bg-[#EAF5F3] text-[#155E55]'
                      }`}
                    >
                      D{day.dayNumber}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-baseline gap-1.5">
                        <span className="text-sm font-bold">
                          Day {day.dayNumber}
                        </span>
                        <span
                          className={`font-mono-code text-[11px] font-medium ${
                            isSelected ? 'text-white/85' : 'text-[#64748B]'
                          }`}
                        >
                          {day.shortDate}
                        </span>
                      </span>
                      <span
                        className={`block truncate text-xs ${
                          isSelected ? 'text-white/90' : 'text-[#475569]'
                        }`}
                      >
                        {day.region}
                      </span>
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono-code text-[11px] font-semibold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {stopCountLabel}
                    </span>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-white" />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
