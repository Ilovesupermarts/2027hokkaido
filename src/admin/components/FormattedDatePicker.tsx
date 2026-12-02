import { Calendar, ChevronDown } from 'lucide-react'
import { useRef } from 'react'
import { formatIsoDate } from '../../utils/dates'

interface FormattedDatePickerProps {
  id?: string
  isoValue: string // YYYY-MM-DD
  onChange: (nextIso: string) => void
  placeholder?: string
}

/**
 * Displays a date formatted as "18 Jun 2027, Friday" while opening the native
 * calendar picker smoothly on Android, iOS, and desktop browsers.
 */
export function FormattedDatePicker({
  id,
  isoValue,
  onChange,
  placeholder = 'Select date',
}: FormattedDatePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const formatted = isoValue ? formatIsoDate(isoValue) : null
  const displayLabel = formatted?.fullDisplay ?? placeholder

  const handleContainerClick = () => {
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

  return (
    <div
      onClick={handleContainerClick}
      className="group relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3 py-2.5 text-xs transition-colors focus-within:border-[#1B365D] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1B365D]/12 hover:border-slate-300 hover:bg-white"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#1B365D]" />
        <span
          className={`truncate font-semibold ${
            formatted ? 'text-[#111827]' : 'text-[#94A3B8]'
          }`}
        >
          {displayLabel}
        </span>
      </div>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform group-hover:text-[#1B365D]" />

      {/* Native date picker overlaid transparently so mobile tap opens OS date picker directly */}
      <input
        ref={inputRef}
        id={id}
        type="date"
        value={isoValue}
        onChange={(e) => {
          if (e.target.value) {
            onChange(e.target.value)
          }
        }}
        aria-label={displayLabel}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  )
}
