import type { BookingCurrency } from '../types/itinerary'

export interface BookingCurrencyOption {
  code: BookingCurrency
  symbol: string
  name: string
  placeholder: string
}

export const DEFAULT_BOOKING_CURRENCY: BookingCurrency = 'SGD'

export const BOOKING_CURRENCIES: readonly BookingCurrencyOption[] = [
  {
    code: 'SGD',
    symbol: 'S$',
    name: 'Singapore Dollar',
    placeholder: 'e.g. 420.00',
  },
  {
    code: 'JPY',
    symbol: '¥',
    name: 'Japanese Yen',
    placeholder: 'e.g. 68,500',
  },
] as const

export interface ResolvedBookingCost {
  amount: string
  currency: BookingCurrency
}

export function normalizeBookingCurrency(
  value: string | undefined,
): BookingCurrency {
  if (!value) return DEFAULT_BOOKING_CURRENCY
  const normalized = value.trim().toUpperCase()
  if (normalized === 'JPY' || normalized === '¥' || normalized === '￥') {
    return 'JPY'
  }
  return 'SGD'
}

export function getCurrencySymbol(currency: BookingCurrency): string {
  return currency === 'JPY' ? '¥' : 'S$'
}

/**
 * Strips any accidentally pasted currency symbol or ISO prefix so we don't
 * display "S$S$420" or "¥¥68,500".
 */
function stripCurrencyPrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:S\$|SGD|SG\$|¥|￥|JPY|\$)\s*/i, '')
    .trim()
}

/**
 * Parses a legacy free-text price field (such as `CarRentalBooking.price`)
 * into `{ amount, currency }`, inferring currency from leading symbols.
 */
function parseLegacyPrice(raw: string): ResolvedBookingCost | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/^(?:¥|￥|JPY)/i.test(trimmed)) {
    return {
      amount: stripCurrencyPrefix(trimmed) || trimmed,
      currency: 'JPY',
    }
  }
  if (/^(?:S\$|SGD|SG\$)/i.test(trimmed)) {
    return {
      amount: stripCurrencyPrefix(trimmed) || trimmed,
      currency: 'SGD',
    }
  }
  return {
    amount: trimmed,
    currency: DEFAULT_BOOKING_CURRENCY,
  }
}

/**
 * Resolves the effective cost and currency for any booking entry
 * (Accommodation, Car Rental, or Shinkansen), including fallback to legacy
 * `CarRentalBooking.price`.
 */
export function resolveBookingCost(entry: {
  cost?: string
  costCurrency?: BookingCurrency
  price?: string
}): ResolvedBookingCost | null {
  const rawCost = entry.cost?.trim()
  if (rawCost) {
    return {
      amount: rawCost,
      currency: normalizeBookingCurrency(entry.costCurrency),
    }
  }
  if (entry.price?.trim()) {
    return parseLegacyPrice(entry.price)
  }
  return null
}

/**
 * Parses a clean numeric cost amount (e.g. "68,500" or "420.50") into a finite
 * non-negative number, or returns `null` if the string contains extra text.
 */
export function parseNumericBookingCost(raw: string): number | null {
  const cleaned = stripCurrencyPrefix(raw).replace(/,/g, '').replace(/\s+/g, '')
  if (!cleaned || !/^\d+(?:\.\d+)?$/.test(cleaned)) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function formatNumericAmount(num: number, currency: BookingCurrency): string {
  const hasFraction = Math.abs(num - Math.trunc(num)) > 1e-9
  if (currency === 'JPY') {
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: hasFraction ? 2 : 0,
    })
  }
  return num.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })
}

/**
 * Formats a booking's cost for display (e.g. "S$420.50", "¥68,500").
 * Returns `null` if no cost has been entered.
 */
export function formatBookingCost(entry: {
  cost?: string
  costCurrency?: BookingCurrency
  price?: string
}): string | null {
  const resolved = resolveBookingCost(entry)
  if (!resolved) return null
  const symbol = getCurrencySymbol(resolved.currency)
  const numeric = parseNumericBookingCost(resolved.amount)
  if (numeric !== null) {
    return `${symbol}${formatNumericAmount(numeric, resolved.currency)}`
  }
  const cleanText = stripCurrencyPrefix(resolved.amount)
  return `${symbol}${cleanText || resolved.amount}`
}

/**
 * Sums numeric costs across a list of bookings, grouped by currency in
 * display order (`SGD` first, then `JPY`).
 */
export function summarizeBookingCosts(
  entries: readonly {
    cost?: string
    costCurrency?: BookingCurrency
    price?: string
  }[],
): { currency: BookingCurrency; total: number; formatted: string }[] {
  const totals: Record<BookingCurrency, { sum: number; count: number }> = {
    SGD: { sum: 0, count: 0 },
    JPY: { sum: 0, count: 0 },
  }

  for (const entry of entries) {
    const resolved = resolveBookingCost(entry)
    if (!resolved) continue
    const numeric = parseNumericBookingCost(resolved.amount)
    if (numeric === null) continue
    totals[resolved.currency].sum += numeric
    totals[resolved.currency].count += 1
  }

  const out: { currency: BookingCurrency; total: number; formatted: string }[] = []
  for (const option of BOOKING_CURRENCIES) {
    const bucket = totals[option.code]
    if (bucket.count > 0) {
      out.push({
        currency: option.code,
        total: bucket.sum,
        formatted: `${option.symbol}${formatNumericAmount(bucket.sum, option.code)}`,
      })
    }
  }
  return out
}
