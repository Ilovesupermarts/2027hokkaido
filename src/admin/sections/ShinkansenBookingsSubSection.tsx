import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Calendar,
  ChevronDown,
  ChevronUp,
  Hash,
  Image as ImageIcon,
  Plus,
  Ticket,
  TrainFront,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ItineraryBundle, ShinkansenBooking } from '../../types/itinerary'
import {
  DEFAULT_BOOKING_CURRENCY,
  formatBookingCost,
  normalizeBookingCurrency,
} from '../../utils/bookingCost'
import { formatIsoDate, parseDisplayDateToIso } from '../../utils/dates'
import { getBookingScreenshots } from '../../utils/stopImages'
import { BookingCostField } from '../components/BookingCostField'
import { BookingScreenshotUploader } from '../components/BookingScreenshotUploader'
import { FormattedDatePicker } from '../components/FormattedDatePicker'
import {
  LocationAutocomplete,
  type LocationSuggestion,
} from '../components/LocationAutocomplete'
import { CARD_CLS, INPUT_CLS, LABEL_CLS, TEXTAREA_CLS } from '../ui'

interface ShinkansenBookingsSubSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  onOpenPublish?: () => void
}

const POPULAR_TRAINS = [
  'Hayabusa',
  'Hokuto',
  'Komachi',
  'Kamui',
  'Lilac',
] as const

const POPULAR_STATIONS = [
  'Tokyo Station',
  'Ueno Station',
  'Shin-Hakodate-Hokuto',
  'Hakodate',
  'Sapporo',
  'Shin-Aomori',
] as const

const TICKET_TYPES = [
  'Ordinary Reserved',
  'Green Car',
  'Gran Class',
  'Linked to Suica / IC Card',
  'Oversized Baggage Seat',
] as const

function pickDefaultTrainDate(bundle: ItineraryBundle): string {
  const dayIsos = bundle.days
    .map((d) => parseDisplayDateToIso(d.date))
    .filter(Boolean)
  if (dayIsos.length >= 2) return dayIsos[1]
  if (dayIsos.length >= 1) return dayIsos[0]
  return new Date().toISOString().slice(0, 10)
}

function createEmptyShinkansenBooking(
  bundle: ItineraryBundle,
): ShinkansenBooking {
  return {
    id: `shinkansen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    trainName: '',
    travelDate: pickDefaultTrainDate(bundle),
    departureTime: '08:18',
    arrivalTime: '12:17',
    fromStation: '',
    toStation: '',
    carNumber: '',
    seatNumbers: '',
    confirmationNumber: '',
    ticketType: '',
    cost: '',
    costCurrency: DEFAULT_BOOKING_CURRENCY,
    notes: '',
    screenshots: [],
  }
}

function toggleBulletToken(current: string | undefined, token: string): string {
  const parts = (current ?? '')
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean)
  const existsIdx = parts.findIndex(
    (p) => p.toLowerCase() === token.toLowerCase(),
  )
  if (existsIdx >= 0) {
    parts.splice(existsIdx, 1)
  } else {
    parts.push(token)
  }
  return parts.join(' · ')
}

function hasBulletToken(current: string | undefined, token: string): boolean {
  return (current ?? '')
    .split('·')
    .map((s) => s.trim().toLowerCase())
    .includes(token.toLowerCase())
}

export function ShinkansenBookingsSubSection({
  bundle,
  onChange,
  onOpenPublish,
}: ShinkansenBookingsSubSectionProps) {
  const bookings = useMemo(
    () => bundle.shinkansenBookings ?? [],
    [bundle.shinkansenBookings],
  )
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const init = new Set<string>()
    bookings.forEach((b) => init.add(b.id))
    return init
  })
  const pendingFocusIdRef = useRef<string | null>(null)

  useEffect(() => {
    const focusId = pendingFocusIdRef.current
    if (!focusId) return
    const input = document.getElementById(
      `shinkansen-train-${focusId}`,
    ) as HTMLInputElement | null
    if (input) {
      input.focus()
      input.scrollIntoView({ behavior: 'smooth', block: 'center' })
      pendingFocusIdRef.current = null
    }
  }, [bookings.length])

  const updateBookings = (
    updater: (prev: ShinkansenBooking[]) => ShinkansenBooking[],
  ) => {
    onChange((prev) => ({
      ...prev,
      shinkansenBookings: updater(prev.shinkansenBookings ?? []),
    }))
  }

  const handleAddBooking = () => {
    const created = createEmptyShinkansenBooking(bundle)
    pendingFocusIdRef.current = created.id
    updateBookings((prev) => [...prev, created])
    setExpandedIds((prev) => {
      const next = new Set(prev)
      next.add(created.id)
      return next
    })
  }

  const handleUpdate = (
    bookingId: string,
    patch: Partial<ShinkansenBooking>,
  ) => {
    updateBookings((prev) =>
      prev.map((item) =>
        item.id === bookingId ? { ...item, ...patch } : item,
      ),
    )
  }

  const handleDelete = (booking: ShinkansenBooking) => {
    const label =
      booking.trainName.trim() ||
      (booking.fromStation && booking.toStation
        ? `${booking.fromStation} → ${booking.toStation}`
        : 'this Shinkansen booking')
    if (!window.confirm(`Remove "${label}"?`)) return
    updateBookings((prev) => prev.filter((item) => item.id !== booking.id))
    setExpandedIds((prev) => {
      if (!prev.has(booking.id)) return prev
      const next = new Set(prev)
      next.delete(booking.id)
      return next
    })
  }

  const toggleExpand = (bookingId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(bookingId)) next.delete(bookingId)
      else next.add(bookingId)
      return next
    })
  }

  return (
    <div className="space-y-4">
      {/* Sub-section Header Card */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#111827] sm:text-base">
              Shinkansen ({bookings.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Add train name &amp; number, departure &amp; arrival stations, car
              &amp; seat numbers, ticket pickup code, and upload your booking or
              QR code screenshot.
            </p>
          </div>

          <button
            id="admin-add-shinkansen-btn"
            type="button"
            onClick={handleAddBooking}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Booking</span>
          </button>
        </div>
      </section>

      {/* Empty State or Shinkansen Cards */}
      {bookings.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1B365D]/10 text-[#1B365D]">
            <TrainFront className="h-5.5 w-5.5" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#111827]">
            No Shinkansen bookings yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#64748B]">
            Tap <strong>Add Booking</strong> to save your train number,
            stations, departure/arrival times, car &amp; seat numbers, and
            ticket confirmation screenshot.
          </p>
          <button
            type="button"
            onClick={handleAddBooking}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#176158]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Booking</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {bookings.map((train, index) => {
            const isExpanded = expandedIds.has(train.id)
            const dateFmt = train.travelDate
              ? formatIsoDate(train.travelDate)
              : null
            const shots = getBookingScreenshots(
              train.screenshots,
              train.trainName || `Shinkansen ${index + 1}`,
            )
            const routeSummary =
              train.fromStation.trim() || train.toStation.trim()
                ? `${train.fromStation.trim() || '?'} → ${train.toStation.trim() || '?'}`
                : ''
            const heading =
              train.trainName.trim() ||
              routeSummary ||
              `Shinkansen Booking #${index + 1}`
            const formattedCost = formatBookingCost(train)
            const seatBadge = [
              train.carNumber?.trim(),
              train.seatNumbers?.trim()
                ? `Seats ${train.seatNumbers.trim()}`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')

            const resolveBiasCity = (isoDate: string): string => {
              if (isoDate) {
                const matchedDay = bundle.days.find(
                  (d) => parseDisplayDateToIso(d.date) === isoDate,
                )
                if (matchedDay?.region?.trim()) return matchedDay.region.trim()
              }
              return bundle.days[0]?.region?.trim() || 'Hokkaido'
            }

            const handleSelectFromStation = (place: LocationSuggestion) => {
              handleUpdate(train.id, {
                fromStation: place.name || place.fullLabel,
                fromLat: place.lat,
                fromLng: place.lng,
                fromGooglePlaceId: place.googlePlaceId,
              })
            }

            const handleSelectToStation = (place: LocationSuggestion) => {
              handleUpdate(train.id, {
                toStation: place.name || place.fullLabel,
                toLat: place.lat,
                toLng: place.lng,
                toGooglePlaceId: place.googlePlaceId,
              })
            }

            return (
              <article
                key={train.id}
                className="rounded-2xl border border-[#E5E9F0] bg-white shadow-2xs"
              >
                {/* Card Header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 bg-[#FAFBFD] px-4 py-3 sm:px-5 ${
                    isExpanded
                      ? 'rounded-t-2xl border-b border-[#F1F5F9]'
                      : 'rounded-2xl'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(train.id)}
                    aria-expanded={isExpanded}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1B365D]/12 text-[#1B365D]">
                      <TrainFront className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-[#111827]">
                          {heading}
                        </h3>
                        {formattedCost && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                            <Banknote className="h-2.5 w-2.5 shrink-0" />
                            <span>{formattedCost}</span>
                          </span>
                        )}
                        {seatBadge && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#334155]">
                            <Ticket className="h-2.5 w-2.5" />
                            <span>{seatBadge}</span>
                          </span>
                        )}
                        {train.confirmationNumber.trim() && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#E6F4F1] px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-[#0F766E]">
                            <Hash className="h-2.5 w-2.5" />
                            <span>{train.confirmationNumber.trim()}</span>
                          </span>
                        )}
                        {shots.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#1B365D]/10 px-2 py-0.5 text-[10.5px] font-semibold text-[#1B365D]">
                            <ImageIcon className="h-2.5 w-2.5" />
                            <span>
                              {shots.length} screenshot
                              {shots.length === 1 ? '' : 's'}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                        {dateFmt && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 shrink-0" />
                            <span>{dateFmt.date}</span>
                          </span>
                        )}
                        {(train.departureTime || train.arrivalTime) && (
                          <>
                            <span>·</span>
                            <span className="font-mono-code font-semibold text-[#334155]">
                              {train.departureTime || '--:--'} →{' '}
                              {train.arrivalTime || '--:--'}
                            </span>
                          </>
                        )}
                        {routeSummary && train.trainName.trim() && (
                          <>
                            <span>·</span>
                            <span className="truncate">{routeSummary}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleExpand(train.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5E9F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] hover:bg-slate-50"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Collapse</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(train)}
                      aria-label={`Delete ${heading}`}
                      title="Remove booking"
                      className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Form Fields */}
                {isExpanded && (
                  <div className="space-y-4 p-4 sm:p-5">
                    {/* 1. Train Name & Reservation Code */}
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`shinkansen-train-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Train Name &amp; Number
                          </label>
                          <input
                            id={`shinkansen-train-${train.id}`}
                            type="text"
                            value={train.trainName}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                trainName: e.target.value,
                              })
                            }
                            placeholder="e.g. Hayabusa 11"
                            className={INPUT_CLS}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`shinkansen-ref-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Reservation / Pickup Code
                          </label>
                          <input
                            id={`shinkansen-ref-${train.id}`}
                            type="text"
                            value={train.confirmationNumber}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                confirmationNumber: e.target.value,
                              })
                            }
                            placeholder="e.g. EK-492018 or SmartEX ref #"
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-[#64748B]">
                          Quick fill train:
                        </span>
                        {POPULAR_TRAINS.map((prefix) => (
                          <button
                            key={prefix}
                            type="button"
                            onClick={() =>
                              handleUpdate(train.id, {
                                trainName: `${prefix} `,
                              })
                            }
                            className="cursor-pointer rounded-full border border-[#DCE2EC] bg-[#FAFBFD] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] transition-colors hover:border-[#1B365D]/40 hover:bg-white hover:text-[#1B365D]"
                          >
                            {prefix}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 2. Route & Schedule Box */}
                    <div className="space-y-3 rounded-xl border border-[#DCE2EC] bg-[#F8FAFC] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[#1B365D] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
                            Route &amp; Schedule
                          </span>
                          <span className="text-[11px] font-medium text-[#475569]">
                            Stations, date, and train timings
                          </span>
                        </div>
                        {(train.fromStation.trim() ||
                          train.toStation.trim()) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdate(train.id, {
                                fromStation: train.toStation,
                                fromLat: train.toLat,
                                fromLng: train.toLng,
                                fromGooglePlaceId: train.toGooglePlaceId,
                                toStation: train.fromStation,
                                toLat: train.fromLat,
                                toLng: train.fromLng,
                                toGooglePlaceId: train.fromGooglePlaceId,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#1B365D] hover:bg-slate-50"
                          >
                            <ArrowLeftRight className="h-3 w-3" />
                            <span>Swap stations</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-[1fr_auto_1fr]">
                        <div>
                          <label
                            htmlFor={`shinkansen-from-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Departure Station
                          </label>
                          <LocationAutocomplete
                            id={`shinkansen-from-${train.id}`}
                            value={train.fromStation}
                            hasCoordinates={
                              train.fromLat !== undefined &&
                              train.fromLng !== undefined
                            }
                            biasCity={resolveBiasCity(train.travelDate)}
                            onChangeText={(text) =>
                              handleUpdate(train.id, {
                                fromStation: text,
                                fromLat: undefined,
                                fromLng: undefined,
                                fromGooglePlaceId: undefined,
                              })
                            }
                            onSelectLocation={handleSelectFromStation}
                            placeholder="Search departure station, paste Google Maps link, or lat, lng..."
                          />
                        </div>

                        <div className="hidden pb-2 text-[#64748B] sm:block">
                          <ArrowRight className="h-4 w-4" />
                        </div>

                        <div>
                          <label
                            htmlFor={`shinkansen-to-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Arrival Station
                          </label>
                          <LocationAutocomplete
                            id={`shinkansen-to-${train.id}`}
                            value={train.toStation}
                            hasCoordinates={
                              train.toLat !== undefined &&
                              train.toLng !== undefined
                            }
                            biasCity={resolveBiasCity(train.travelDate)}
                            onChangeText={(text) =>
                              handleUpdate(train.id, {
                                toStation: text,
                                toLat: undefined,
                                toLng: undefined,
                                toGooglePlaceId: undefined,
                              })
                            }
                            onSelectLocation={handleSelectToStation}
                            placeholder="Search arrival station, paste Google Maps link, or lat, lng..."
                          />
                        </div>
                      </div>

                      {/* Quick Station Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-[#64748B]">
                          Quick fill station:
                        </span>
                        {POPULAR_STATIONS.map((station) => (
                          <button
                            key={station}
                            type="button"
                            onClick={() => {
                              if (!train.fromStation.trim()) {
                                handleUpdate(train.id, {
                                  fromStation: station,
                                  fromLat: undefined,
                                  fromLng: undefined,
                                  fromGooglePlaceId: undefined,
                                })
                              } else {
                                handleUpdate(train.id, {
                                  toStation: station,
                                  toLat: undefined,
                                  toLng: undefined,
                                  toGooglePlaceId: undefined,
                                })
                              }
                            }}
                            className="cursor-pointer rounded-full border border-[#DCE2EC] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] transition-colors hover:border-[#1B365D]/40 hover:text-[#1B365D]"
                          >
                            {station}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_130px_130px]">
                        <div>
                          <label
                            htmlFor={`shinkansen-date-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Travel Date
                          </label>
                          <FormattedDatePicker
                            id={`shinkansen-date-${train.id}`}
                            isoValue={train.travelDate}
                            onChange={(iso) =>
                              handleUpdate(train.id, { travelDate: iso })
                            }
                            placeholder="Select travel date"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`shinkansen-dep-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Departure Time
                          </label>
                          <input
                            id={`shinkansen-dep-${train.id}`}
                            type="time"
                            value={train.departureTime}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                departureTime: e.target.value,
                              })
                            }
                            className={INPUT_CLS}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`shinkansen-arr-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Arrival Time
                          </label>
                          <input
                            id={`shinkansen-arr-${train.id}`}
                            type="time"
                            value={train.arrivalTime}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                arrivalTime: e.target.value,
                              })
                            }
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3. Car, Seats & Ticket Info */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr_1fr]">
                        <div>
                          <label
                            htmlFor={`shinkansen-car-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Car Number
                          </label>
                          <input
                            id={`shinkansen-car-${train.id}`}
                            type="text"
                            value={train.carNumber ?? ''}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                carNumber: e.target.value,
                              })
                            }
                            placeholder="e.g. Car 6"
                            className={INPUT_CLS}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`shinkansen-seats-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Seat Numbers
                          </label>
                          <input
                            id={`shinkansen-seats-${train.id}`}
                            type="text"
                            value={train.seatNumbers ?? ''}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                seatNumbers: e.target.value,
                              })
                            }
                            placeholder="e.g. 12A, 12B, 12C, 12D"
                            className={INPUT_CLS}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`shinkansen-ticket-${train.id}`}
                            className={LABEL_CLS}
                          >
                            Ticket / Boarding Info
                          </label>
                          <input
                            id={`shinkansen-ticket-${train.id}`}
                            type="text"
                            value={train.ticketType ?? ''}
                            onChange={(e) =>
                              handleUpdate(train.id, {
                                ticketType: e.target.value,
                              })
                            }
                            placeholder="e.g. Ordinary Reserved · Linked to Suica"
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {TICKET_TYPES.map((tag) => {
                          const active = hasBulletToken(train.ticketType, tag)
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                handleUpdate(train.id, {
                                  ticketType: toggleBulletToken(
                                    train.ticketType,
                                    tag,
                                  ),
                                })
                              }
                              className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                                active
                                  ? 'border-[#1B365D] bg-[#1B365D] text-white'
                                  : 'border-[#DCE2EC] bg-[#FAFBFD] text-[#475569] hover:border-slate-300 hover:bg-white'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {tag}
                            </button>
                          )
                        })}
                      </div>

                      <div className="sm:max-w-xs">
                        <BookingCostField
                          id={`shinkansen-cost-${train.id}`}
                          label="Cost (Optional)"
                          cost={train.cost ?? ''}
                          currency={normalizeBookingCurrency(
                            train.costCurrency,
                          )}
                          onChangeCost={(nextCost) =>
                            handleUpdate(train.id, {
                              cost: nextCost,
                              costCurrency: normalizeBookingCurrency(
                                train.costCurrency,
                              ),
                            })
                          }
                          onChangeCurrency={(nextCurrency) =>
                            handleUpdate(train.id, {
                              costCurrency: nextCurrency,
                            })
                          }
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`shinkansen-notes-${train.id}`}
                          className={LABEL_CLS}
                        >
                          Platform &amp; Boarding Notes (Optional)
                        </label>
                        <textarea
                          id={`shinkansen-notes-${train.id}`}
                          rows={2}
                          value={train.notes ?? ''}
                          onChange={(e) =>
                            handleUpdate(train.id, { notes: e.target.value })
                          }
                          placeholder="e.g. Track 22 at Tokyo Station. Pick up ekiben & drinks before boarding."
                          className={TEXTAREA_CLS}
                        />
                      </div>
                    </div>

                    {/* 4. Booking Screenshots Uploader */}
                    <BookingScreenshotUploader
                      screenshots={train.screenshots ?? []}
                      bookingLabel={heading}
                      onChange={(nextShots) =>
                        handleUpdate(train.id, {
                          screenshots:
                            nextShots.length > 0 ? nextShots : undefined,
                        })
                      }
                      onOpenPublishSettings={onOpenPublish}
                    />
                  </div>
                )}
              </article>
            )
          })}

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={handleAddBooking}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[#1E7A6E] bg-white px-4 py-2 text-xs font-bold text-[#1E7A6E] transition-colors hover:bg-[#1E7A6E]/5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Another Shinkansen Booking</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
