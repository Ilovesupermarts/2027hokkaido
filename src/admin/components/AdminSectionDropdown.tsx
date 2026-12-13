import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType } from 'react'

export interface AdminSectionNavItem<T extends string = string> {
  id: T
  label: string
  badge?: string
  icon: ComponentType<{ className?: string }>
}

interface AdminSectionDropdownProps<T extends string> {
  items: AdminSectionNavItem<T>[]
  activeId: T
  onSelect: (id: T) => void
}

/**
 * Custom themed dropdown menu for switching Admin Studio sections on compact viewports.
 * Styled in Admin Studio's primary Deep Hokkaido Navy (#1B365D) to stay visually distinct
 * from the Pine Teal (#1E7A6E) Itinerary Days dropdown.
 */
export function AdminSectionDropdown<T extends string>({
  items,
  activeId,
  onSelect,
}: AdminSectionDropdownProps<T>) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  )
  const activeItem = items[activeIndex] ?? items[0]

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
    if (!open) return
    const activeEl = optionRefs.current[activeIndex]
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  if (!activeItem) return null

  const ActiveIcon = activeItem.icon

  const handleChoose = (id: T) => {
    onSelect(id)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      const nextIndex =
        e.key === 'ArrowDown'
          ? (activeIndex + 1) % items.length
          : (activeIndex - 1 + items.length) % items.length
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
      optionRefs.current[(idx + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      optionRefs.current[(idx - 1 + items.length) % items.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      optionRefs.current[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      optionRefs.current[items.length - 1]?.focus()
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id="admin-section-dropdown-btn"
        type="button"
        aria-label={`Admin section: ${activeItem.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="admin-section-dropdown-list"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[#1B365D] px-3.5 py-2.5 text-left text-white shadow-sm ring-1 ring-[#1B365D]/15 transition-colors hover:bg-[#142947] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B365D] focus-visible:ring-offset-2 active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/16 text-white">
            <ActiveIcon className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[10px] font-bold tracking-wider text-white/70 uppercase">
              Section
            </span>
            <span className="block truncate text-sm font-bold leading-snug text-white">
              {activeItem.label}
            </span>
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          {activeItem.badge && (
            <span className="rounded-lg bg-white/18 px-2 py-0.5 font-mono-code text-[11px] font-semibold text-white">
              {activeItem.badge}
            </span>
          )}
          <ChevronDown
            className={`h-5 w-5 text-white/90 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          id="admin-section-dropdown-list"
          role="listbox"
          aria-label="Admin editor sections"
          className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl ring-1 ring-[#1B365D]/10"
        >
          {/* Deep Hokkaido Navy accent bar */}
          <div
            className="h-1 w-full bg-gradient-to-r from-[#1B365D] via-[#2B4F81] to-[#3B6E8C]"
            aria-hidden="true"
          />

          <div className="max-h-[min(68dvh,460px)] space-y-1 overflow-y-auto p-1.5">
            {items.map((item, idx) => {
              const Icon = item.icon
              const isSelected = item.id === activeId
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    optionRefs.current[idx] = el
                  }}
                  id={`admin-section-option-${item.id}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleChoose(item.id)}
                  onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                  className={`flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B365D] ${
                    isSelected
                      ? 'bg-[#1B365D] text-white shadow-xs'
                      : 'text-[#1E293B] hover:bg-[#EEF3F9] active:bg-[#E2EBF5]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isSelected
                          ? 'bg-white/18 text-white'
                          : 'bg-[#EEF3F9] text-[#1B365D]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-sm font-bold">
                      {item.label}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-2">
                    {item.badge && (
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono-code text-[11px] font-semibold ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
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
