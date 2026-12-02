import { Check, ChevronDown, Tag, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getStopPurpose,
  STOP_PURPOSE_GROUPS,
  STOP_PURPOSES,
} from '../../data/purposes'
import { INPUT_CLS } from '../ui'

interface PurposeDropdownProps {
  id?: string
  value: string
  onChange: (nextPurposeId: string) => void
}

export function PurposeDropdown({ id, value, onChange }: PurposeDropdownProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selected = useMemo(() => getStopPurpose(value), [value])
  const SelectedIcon = selected?.icon ?? Tag

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const selectOption = (nextId: string) => {
    onChange(nextId)
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={`${INPUT_CLS} flex items-center justify-between gap-2 ${
            selected ? 'pr-14' : 'pr-9'
          } text-left`}
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                style={{
                  backgroundColor: selected.bgColor,
                  color: selected.textColor,
                }}
              >
                <SelectedIcon className="h-3.5 w-3.5" />
              </span>
              <span className="truncate text-sm font-medium text-[#111827]">
                {selected.label}
              </span>
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-2 text-[#94A3B8]">
              <Tag className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate text-sm">
                Select a purpose (e.g. Lunch, Sightseeing)...
              </span>
            </span>
          )}
          <ChevronDown
            className={`pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-[#64748B] transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {selected && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
            className="absolute top-1/2 right-8 -translate-y-1/2 rounded-md p-0.5 text-[#94A3B8] hover:bg-slate-100 hover:text-[#334155]"
            aria-label="Clear purpose"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          aria-label="Stop purpose options"
          className="absolute right-0 left-0 z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1.5 shadow-2xl"
        >
          <button
            type="button"
            role="option"
            aria-selected={!selected}
            onClick={() => selectOption('')}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
              !selected
                ? 'bg-slate-100 font-semibold text-[#111827]'
                : 'text-[#64748B] hover:bg-[#F8FAFC]'
            }`}
          >
            <span>None (No purpose tag)</span>
            {!selected && <Check className="h-3.5 w-3.5 text-[#1B365D]" />}
          </button>

          {STOP_PURPOSE_GROUPS.map((group) => {
            const items = STOP_PURPOSES.filter((p) => p.group === group)
            return (
              <div key={group} className="mt-1.5 first:mt-0.5">
                <div className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon
                    const isSelected = selected?.id === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => selectOption(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-[#1B365D]/8 text-[#1B365D]'
                            : 'text-[#111827] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                            style={{
                              backgroundColor: item.bgColor,
                              color: item.textColor,
                            }}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="truncate text-xs font-semibold">
                            {item.label}
                          </span>
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#1B365D]" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
