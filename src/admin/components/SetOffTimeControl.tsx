import { Clock, X } from 'lucide-react'
import { useRef } from 'react'
import {
  formatSetOffTime,
  normalizeSetOffTimeTo24h,
} from '../../utils/dates'

interface SetOffTimeControlProps {
  id?: string
  value?: string
  onChange: (nextTime: string | undefined) => void
  variant?: 'inline' | 'field'
  ariaLabel?: string
}

/**
 * Optional departure ("set off") time picker for Admin Studio transit connectors
 * and stop editing. Displays formatted 12-hour time ("8.30am") while opening the
 * native OS time picker on mobile, tablet, and desktop in a single tap.
 */
export function SetOffTimeControl({
  id,
  value,
  onChange,
  variant = 'inline',
  ariaLabel = 'Set off time',
}: SetOffTimeControlProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const normalized = normalizeSetOffTimeTo24h(value)
  const formatted = formatSetOffTime(normalized || value)
  const hasValue = Boolean(formatted)

  const openPicker = () => {
    const el = inputRef.current
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker()
      } else {
        el.focus()
      }
    } catch {
      el.focus()
    }
  }

  if (variant === 'field') {
    return (
      <div className="flex items-stretch gap-2">
        <div
          onClick={openPicker}
          className={`group relative flex min-h-[44px] flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors focus-within:border-[#1E7A6E] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1E7A6E]/15 ${
            hasValue
              ? 'border-[#1E7A6E]/40 bg-[#EDF7F5]/80 hover:bg-[#EDF7F5]'
              : 'border-[#DCE2EC] bg-[#FAFBFD] hover:border-slate-300 hover:bg-white'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Clock
              className={`h-4 w-4 shrink-0 ${
                hasValue ? 'text-[#1E7A6E]' : 'text-[#64748B]'
              }`}
            />
            {hasValue ? (
              <span className="flex items-baseline gap-1.5 truncate">
                <span className="font-semibold text-[#334155]">Set off</span>
                <span className="font-bold text-[#155E55] underline decoration-2 underline-offset-2">
                  {formatted}
                </span>
              </span>
            ) : (
              <span className="truncate font-medium text-[#64748B]">
                Optional — tap to set departure time (e.g. 8.30am)
              </span>
            )}
          </div>
          <span className="shrink-0 text-[11px] font-semibold text-[#1E7A6E]">
            {hasValue ? 'Change' : 'Set time'}
          </span>

          <input
            ref={inputRef}
            id={id}
            type="time"
            value={normalized}
            onChange={(e) => onChange(e.target.value || undefined)}
            aria-label={ariaLabel}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {hasValue && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            aria-label="Clear set off time"
            title="Clear set off time"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#DCE2EC] bg-white px-2.5 text-[#64748B] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    )
  }

  if (hasValue) {
    return (
      <div className="inline-flex items-stretch overflow-hidden rounded-lg border border-[#1E7A6E]/35 bg-[#EDF7F5] shadow-2xs">
        <div
          onClick={openPicker}
          className="relative inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[11px] transition-colors focus-within:bg-[#DFF2EE] hover:bg-[#DFF2EE] sm:min-h-[34px]"
          title="Tap to change set off time"
        >
          <Clock className="h-3.5 w-3.5 shrink-0 text-[#1E7A6E]" />
          <span className="font-semibold text-[#334155]">Set off</span>
          <span className="text-xs font-bold text-[#155E55] underline decoration-2 underline-offset-2">
            {formatted}
          </span>
          <input
            ref={inputRef}
            id={id}
            type="time"
            value={normalized}
            onChange={(e) => onChange(e.target.value || undefined)}
            aria-label={ariaLabel}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        <button
          type="button"
          onClick={() => onChange(undefined)}
          aria-label="Clear set off time"
          title="Clear set off time"
          className="inline-flex min-h-[38px] min-w-[36px] cursor-pointer items-center justify-center border-l border-[#1E7A6E]/20 px-1.5 text-[#155E55]/75 transition-colors hover:bg-red-50 hover:text-red-600 sm:min-h-[34px] sm:min-w-[32px]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )
  }

  return (
    <div
      onClick={openPicker}
      className="relative inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition-colors focus-within:border-[#1E7A6E] focus-within:bg-[#EDF7F5] focus-within:text-[#155E55] focus-within:ring-2 focus-within:ring-[#1E7A6E]/15 hover:border-[#1E7A6E] hover:bg-[#EDF7F5] hover:text-[#155E55] sm:min-h-[34px]"
      title="Optional: set a departure time from here"
    >
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>Set off time</span>
      <input
        ref={inputRef}
        id={id}
        type="time"
        value={normalized}
        onChange={(e) => onChange(e.target.value || undefined)}
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  )
}
