import { Check, ChevronDown, Pencil, Tag, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  CUSTOM_PURPOSE_STYLE,
  getStopPurpose,
  isCustomStopPurpose,
  normalizeStopPurposeValue,
  STOP_PURPOSE_GROUPS,
  STOP_PURPOSES,
} from '../../data/purposes'
import { INPUT_CLS, LABEL_CLS } from '../ui'

interface PurposeDropdownProps {
  id?: string
  value: string
  onChange: (nextPurposeId: string) => void
}

const MAX_CUSTOM_PURPOSE_LENGTH = 60

export function PurposeDropdown({ id, value, onChange }: PurposeDropdownProps) {
  const [open, setOpen] = useState(false)
  const [customModalOpen, setCustomModalOpen] = useState(false)
  const [customDraft, setCustomDraft] = useState('')
  const [customError, setCustomError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const customInputRef = useRef<HTMLInputElement>(null)

  const selected = useMemo(() => getStopPurpose(value), [value])
  const isCustom = useMemo(() => isCustomStopPurpose(value), [value])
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
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open])

  useEffect(() => {
    if (!customModalOpen) return
    const timer = window.setTimeout(() => {
      const input = customInputRef.current
      if (!input) return
      input.focus()
      if (input.value) input.select()
    }, 0)

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        setCustomModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [customModalOpen])

  const selectOption = (nextId: string) => {
    onChange(nextId)
    setOpen(false)
  }

  const openCustomModal = () => {
    setOpen(false)
    setCustomDraft(isCustom ? value.trim() : '')
    setCustomError('')
    setCustomModalOpen(true)
  }

  const closeCustomModal = () => {
    setCustomModalOpen(false)
    setCustomError('')
  }

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const normalized = normalizeStopPurposeValue(customDraft)
    if (!normalized) {
      setCustomError('Please enter a custom purpose.')
      customInputRef.current?.focus()
      return
    }
    onChange(normalized)
    setCustomModalOpen(false)
    setCustomError('')
  }

  const customModal =
    customModalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#0F172A]/60 p-3 backdrop-blur-xs sm:p-4"
            onMouseDown={(e) => {
              e.stopPropagation()
              if (e.target === e.currentTarget) closeCustomModal()
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="custom-purpose-modal-title"
              className="my-auto w-full max-w-md rounded-2xl border border-[#E5E9F0] bg-white p-4 shadow-2xl sm:p-5"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: CUSTOM_PURPOSE_STYLE.bgColor,
                      color: CUSTOM_PURPOSE_STYLE.textColor,
                    }}
                    aria-hidden="true"
                  >
                    <Pencil className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3
                      id="custom-purpose-modal-title"
                      className="text-base font-bold text-[#111827]"
                    >
                      Custom Purpose
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Enter your own purpose label for this place.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeCustomModal}
                  className="-mt-1 -mr-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#111827]"
                  aria-label="Close custom purpose dialog"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCustomSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="custom-purpose-input"
                    className={LABEL_CLS}
                  >
                    Purpose Name
                  </label>
                  <input
                    ref={customInputRef}
                    id="custom-purpose-input"
                    type="text"
                    value={customDraft}
                    maxLength={MAX_CUSTOM_PURPOSE_LENGTH}
                    onChange={(e) => {
                      setCustomDraft(e.target.value)
                      if (customError) setCustomError('')
                    }}
                    placeholder="e.g. Boat Cruise, Craft Workshop, Laundry"
                    className="min-h-[44px] w-full rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3.5 py-2.5 text-base text-[#111827] placeholder:text-[#94A3B8] transition-colors focus:border-[#1B365D] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15 sm:text-sm"
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                    {customError ? (
                      <span className="font-medium text-rose-600">
                        {customError}
                      </span>
                    ) : (
                      <span className="text-[#64748B]">
                        Shown as the badge on itinerary and map cards.
                      </span>
                    )}
                    <span className="shrink-0 font-mono-code text-[#94A3B8]">
                      {customDraft.trim().length}/{MAX_CUSTOM_PURPOSE_LENGTH}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-[#F1F5F9] pt-3.5">
                  <button
                    type="button"
                    onClick={closeCustomModal}
                    className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-[#DCE2EC] bg-white px-4 py-2 text-sm font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC] sm:flex-none"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!customDraft.trim()}
                    className="min-h-[44px] flex-1 cursor-pointer rounded-xl bg-[#1B365D] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#14294A] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
                  >
                    Save Purpose
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={`${INPUT_CLS} flex min-h-[44px] cursor-pointer items-center justify-between gap-2 ${
            selected ? 'pr-16' : 'pr-10'
          } text-left`}
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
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
              {isCustom && (
                <span
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: CUSTOM_PURPOSE_STYLE.bgColor,
                    color: CUSTOM_PURPOSE_STYLE.textColor,
                  }}
                >
                  Custom
                </span>
              )}
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-2 text-[#94A3B8]">
              <Tag className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate text-sm">
                Select a purpose (e.g. Lunch, Flowers &amp; Gardens)...
              </span>
            </span>
          )}
          <ChevronDown
            className={`pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#64748B] transition-transform ${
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
            className="absolute top-1/2 right-8 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] hover:bg-slate-100 hover:text-[#334155]"
            aria-label="Clear purpose"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {isCustom && (
        <div className="mt-1 flex items-center justify-end">
          <button
            type="button"
            onClick={openCustomModal}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5B4B8A] transition-colors hover:bg-[#5B4B8A]/10 sm:min-h-[36px]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit custom purpose
          </button>
        </div>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Stop purpose options"
          className="absolute right-0 left-0 z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1.5 shadow-2xl"
        >
          <button
            type="button"
            role="option"
            aria-selected={!selected}
            onClick={() => selectOption('')}
            className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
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
                        className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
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

          <div className="mt-1.5 border-t border-[#E5E9F0] pt-1.5">
            <div className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
              Other
            </div>
            <button
              type="button"
              role="option"
              aria-selected={isCustom}
              onClick={openCustomModal}
              className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                isCustom
                  ? 'bg-[#5B4B8A]/10 text-[#5B4B8A]'
                  : 'text-[#111827] hover:bg-[#F8FAFC]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                  style={{
                    backgroundColor: CUSTOM_PURPOSE_STYLE.bgColor,
                    color: CUSTOM_PURPOSE_STYLE.textColor,
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold">
                    Others
                  </span>
                  <span className="block truncate text-[11px] font-normal text-[#64748B]">
                    {isCustom && selected
                      ? `Custom: ${selected.label} (tap to edit)`
                      : 'Enter a custom purpose...'}
                  </span>
                </span>
              </span>
              {isCustom && (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#5B4B8A]" />
              )}
            </button>
          </div>
        </div>
      )}

      {customModal}
    </div>
  )
}
