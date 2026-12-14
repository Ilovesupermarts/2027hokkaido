import { ChevronDown } from 'lucide-react'
import type { BookingCurrency } from '../../types/itinerary'
import {
  BOOKING_CURRENCIES,
  normalizeBookingCurrency,
} from '../../utils/bookingCost'
import { INPUT_CLS, LABEL_CLS } from '../ui'

interface BookingCostFieldProps {
  id: string
  label?: string
  cost: string
  currency: BookingCurrency
  onChangeCost: (nextCost: string) => void
  onChangeCurrency: (nextCurrency: BookingCurrency) => void
}

export function BookingCostField({
  id,
  label = 'Cost (Optional)',
  cost,
  currency,
  onChangeCost,
  onChangeCurrency,
}: BookingCostFieldProps) {
  const safeCurrency = normalizeBookingCurrency(currency)
  const activeOption =
    BOOKING_CURRENCIES.find((c) => c.code === safeCurrency) ??
    BOOKING_CURRENCIES[0]
  const currencySelectId = `${id}-currency`

  return (
    <div>
      <label htmlFor={id} className={LABEL_CLS}>
        {label}
      </label>
      <div className="flex items-stretch gap-2">
        <div className="relative w-[84px] shrink-0">
          <select
            id={currencySelectId}
            aria-label={`${label} currency`}
            value={safeCurrency}
            onChange={(e) =>
              onChangeCurrency(normalizeBookingCurrency(e.target.value))
            }
            className="h-full min-h-[44px] w-full cursor-pointer appearance-none rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] py-2 pr-7 pl-3 font-mono-code text-xs font-bold text-[#1B365D] transition-colors focus:border-[#1B365D] focus:bg-white focus:ring-2 focus:ring-[#1B365D]/12 focus:outline-none sm:min-h-[38px]"
          >
            {BOOKING_CURRENCIES.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.symbol}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#475569]"
            aria-hidden="true"
          />
        </div>

        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={cost}
          onChange={(e) => onChangeCost(e.target.value)}
          placeholder={activeOption.placeholder}
          className={`${INPUT_CLS} min-h-[44px] min-w-0 flex-1 sm:min-h-[38px]`}
        />
      </div>
    </div>
  )
}
