import {
  Banknote,
  Calendar,
  Car,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  Hash,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CarRentalBooking, ItineraryBundle } from '../../types/itinerary'
import {
  DEFAULT_BOOKING_CURRENCY,
  formatBookingCost,
  normalizeBookingCurrency,
  resolveBookingCost,
} from '../../utils/bookingCost'
import {
  addDaysToIso,
  formatIsoDate,
  parseDisplayDateToIso,
} from '../../utils/dates'
import { getBookingScreenshots } from '../../utils/stopImages'
import { BookingCostField } from '../components/BookingCostField'
import { BookingScreenshotUploader } from '../components/BookingScreenshotUploader'
import { FormattedDatePicker } from '../components/FormattedDatePicker'
import {
  LocationAutocomplete,
  type LocationSuggestion,
} from '../components/LocationAutocomplete'
import { CARD_CLS, INPUT_CLS, LABEL_CLS, TEXTAREA_CLS } from '../ui'

interface CarRentalBookingsSubSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  onOpenPublish?: () => void
}

const POPULAR_COMPANIES = [
  'Toyota Rent a Car',
  'Nippon Rent-A-Car',
  'Times Car Rental',
  'Orix Rent-A-Car',
  'Nissan Rent a Car',
] as const

const COMMON_EXTRAS = [
  'ETC Card',
  'HEP Expressway Pass',
  'Child Seat',
  '4WD / Snow Tires',
  'Full Insurance (NOC)',
] as const

function pickDefaultRentalDates(bundle: ItineraryBundle): {
  pickupDate: string
  dropoffDate: string
} {
  const dayIsos = bundle.days
    .map((d) => parseDisplayDateToIso(d.date))
    .filter(Boolean)
  if (dayIsos.length >= 3) {
    return {
      pickupDate: dayIsos[1],
      dropoffDate: dayIsos[dayIsos.length - 1],
    }
  }
  if (dayIsos.length >= 1) {
    const start = dayIsos[0]
    const end =
      dayIsos[dayIsos.length - 1] || addDaysToIso(start, 1) || start
    return { pickupDate: start, dropoffDate: end }
  }
  const today = new Date().toISOString().slice(0, 10)
  return {
    pickupDate: today,
    dropoffDate: addDaysToIso(today, 1) ?? today,
  }
}

function createEmptyCarRental(bundle: ItineraryBundle): CarRentalBooking {
  const { pickupDate, dropoffDate } = pickDefaultRentalDates(bundle)
  return {
    id: `car-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    company: '',
    vehicleType: '',
    confirmationNumber: '',
    pickupDate,
    pickupTime: '12:00',
    pickupLocation: '',
    dropoffDate,
    dropoffTime: '14:00',
    dropoffLocation: '',
    extras: '',
    cost: '',
    costCurrency: DEFAULT_BOOKING_CURRENCY,
    notes: '',
    screenshots: [],
  }
}

function toggleCommaToken(current: string | undefined, token: string): string {
  const parts = (current ?? '')
    .split(',')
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
  return parts.join(', ')
}

function hasCommaToken(current: string | undefined, token: string): boolean {
  return (current ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .includes(token.toLowerCase())
}

export function CarRentalBookingsSubSection({
  bundle,
  onChange,
  onOpenPublish,
}: CarRentalBookingsSubSectionProps) {
  const rentals = useMemo(() => bundle.carRentals ?? [], [bundle.carRentals])
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const init = new Set<string>()
    rentals.forEach((r) => init.add(r.id))
    return init
  })
  const pendingFocusIdRef = useRef<string | null>(null)

  useEffect(() => {
    const focusId = pendingFocusIdRef.current
    if (!focusId) return
    const input = document.getElementById(
      `car-company-${focusId}`,
    ) as HTMLInputElement | null
    if (input) {
      input.focus()
      input.scrollIntoView({ behavior: 'smooth', block: 'center' })
      pendingFocusIdRef.current = null
    }
  }, [rentals.length])

  const updateRentals = (
    updater: (prev: CarRentalBooking[]) => CarRentalBooking[],
  ) => {
    onChange((prev) => ({
      ...prev,
      carRentals: updater(prev.carRentals ?? []),
    }))
  }

  const handleAddBooking = () => {
    const created = createEmptyCarRental(bundle)
    pendingFocusIdRef.current = created.id
    updateRentals((prev) => [...prev, created])
    setExpandedIds((prev) => {
      const next = new Set(prev)
      next.add(created.id)
      return next
    })
  }

  const handleUpdate = (
    bookingId: string,
    patch: Partial<CarRentalBooking>,
  ) => {
    updateRentals((prev) =>
      prev.map((item) =>
        item.id === bookingId ? { ...item, ...patch } : item,
      ),
    )
  }

  const handleDelete = (booking: CarRentalBooking) => {
    const label = booking.company.trim() || 'this car rental booking'
    if (!window.confirm(`Remove "${label}"?`)) return
    updateRentals((prev) => prev.filter((item) => item.id !== booking.id))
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
              Car Rental ({rentals.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Record rental company, vehicle type, pick-up &amp; drop-off
              locations, ETC/child seat add-ons, and upload your booking
              confirmation screenshot.
            </p>
          </div>

          <button
            id="admin-add-car-rental-btn"
            type="button"
            onClick={handleAddBooking}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Booking</span>
          </button>
        </div>
      </section>

      {/* Empty State or Car Rental Cards */}
      {rentals.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1E7A6E]/10 text-[#1E7A6E]">
            <Car className="h-5.5 w-5.5" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#111827]">
            No car rental bookings yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#64748B]">
            Tap <strong>Add Booking</strong> to fill in your rental company,
            pick-up &amp; drop-off dates and branches, and upload a screenshot
            of your confirmation.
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
          {rentals.map((car, index) => {
            const isExpanded = expandedIds.has(car.id)
            const pickupFmt = car.pickupDate
              ? formatIsoDate(car.pickupDate)
              : null
            const dropoffFmt = car.dropoffDate
              ? formatIsoDate(car.dropoffDate)
              : null
            const shots = getBookingScreenshots(
              car.screenshots,
              car.company || `Car Rental ${index + 1}`,
            )
            const heading =
              car.company.trim() || `Car Rental Booking #${index + 1}`
            const formattedCost = formatBookingCost(car)
            const resolvedCost = resolveBookingCost(car)
            const costValue =
              car.cost !== undefined ? car.cost : (resolvedCost?.amount ?? '')
            const costCurrency = car.costCurrency
              ? normalizeBookingCurrency(car.costCurrency)
              : (resolvedCost?.currency ?? DEFAULT_BOOKING_CURRENCY)

            const resolveBiasCity = (isoDate: string): string => {
              if (isoDate) {
                const matchedDay = bundle.days.find(
                  (d) => parseDisplayDateToIso(d.date) === isoDate,
                )
                if (matchedDay?.region?.trim()) return matchedDay.region.trim()
              }
              return bundle.days[0]?.region?.trim() || 'Hokkaido'
            }

            const handleSelectPickupLocation = (place: LocationSuggestion) => {
              handleUpdate(car.id, {
                pickupLocation: place.fullLabel,
                pickupLat: place.lat,
                pickupLng: place.lng,
                pickupGooglePlaceId: place.googlePlaceId,
              })
            }

            const handleSelectDropoffLocation = (place: LocationSuggestion) => {
              handleUpdate(car.id, {
                dropoffLocation: place.fullLabel,
                dropoffLat: place.lat,
                dropoffLng: place.lng,
                dropoffGooglePlaceId: place.googlePlaceId,
              })
            }

            return (
              <article
                key={car.id}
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
                    onClick={() => toggleExpand(car.id)}
                    aria-expanded={isExpanded}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1E7A6E]/12 text-[#1E7A6E]">
                      <Car className="h-4 w-4" />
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
                        {car.vehicleType.trim() && (
                          <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] font-semibold text-[#334155]">
                            {car.vehicleType.trim()}
                          </span>
                        )}
                        {car.confirmationNumber.trim() && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#E6F4F1] px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-[#0F766E]">
                            <Hash className="h-2.5 w-2.5" />
                            <span>{car.confirmationNumber.trim()}</span>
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
                      {(pickupFmt || dropoffFmt) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                          <Calendar className="h-3 w-3 shrink-0" />
                          <span>
                            {pickupFmt ? pickupFmt.shortDate : 'Pick-up'}
                            {car.pickupTime ? ` ${car.pickupTime}` : ''}
                            {' → '}
                            {dropoffFmt ? dropoffFmt.shortDate : 'Drop-off'}
                            {car.dropoffTime ? ` ${car.dropoffTime}` : ''}
                          </span>
                          {car.pickupLocation.trim() && (
                            <>
                              <span>·</span>
                              <span className="truncate">
                                {car.pickupLocation.trim()}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleExpand(car.id)}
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
                      onClick={() => handleDelete(car)}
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
                    {/* 1. Rental Company, Vehicle & Confirmation # */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor={`car-company-${car.id}`}
                            className={LABEL_CLS}
                          >
                            Rental Company
                          </label>
                          <input
                            id={`car-company-${car.id}`}
                            type="text"
                            value={car.company}
                            onChange={(e) =>
                              handleUpdate(car.id, { company: e.target.value })
                            }
                            placeholder="e.g. Toyota Rent a Car"
                            className={INPUT_CLS}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`car-vehicle-${car.id}`}
                            className={LABEL_CLS}
                          >
                            Vehicle Type / Model
                          </label>
                          <input
                            id={`car-vehicle-${car.id}`}
                            type="text"
                            value={car.vehicleType}
                            onChange={(e) =>
                              handleUpdate(car.id, {
                                vehicleType: e.target.value,
                              })
                            }
                            placeholder="e.g. 8-Seater Minivan (Noah / Voxy) · 4WD"
                            className={INPUT_CLS}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`car-ref-${car.id}`}
                            className={LABEL_CLS}
                          >
                            Booking / Confirmation #
                          </label>
                          <input
                            id={`car-ref-${car.id}`}
                            type="text"
                            value={car.confirmationNumber}
                            onChange={(e) =>
                              handleUpdate(car.id, {
                                confirmationNumber: e.target.value,
                              })
                            }
                            placeholder="e.g. TR-2027-884920"
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>

                      {/* Quick-pick Rental Companies */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] font-semibold text-[#64748B]">
                          Quick fill company:
                        </span>
                        {POPULAR_COMPANIES.map((company) => {
                          const selected =
                            car.company.trim().toLowerCase() ===
                            company.toLowerCase()
                          return (
                            <button
                              key={company}
                              type="button"
                              onClick={() =>
                                handleUpdate(car.id, { company })
                              }
                              className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                                selected
                                  ? 'border-[#1E7A6E] bg-[#1E7A6E] text-white'
                                  : 'border-[#DCE2EC] bg-[#FAFBFD] text-[#475569] hover:border-[#1E7A6E]/50 hover:bg-white'
                              }`}
                            >
                              {company}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* 2. Pick-up & Drop-off Boxes */}
                    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                      {/* Pick-up Box */}
                      <div className="space-y-3 rounded-xl border border-[#DCE8EB] bg-[#F4FAFB]/70 p-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[#1E7A6E] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
                            Pick-up
                          </span>
                          <span className="text-[11px] font-medium text-[#475569]">
                            Where &amp; when you collect the car
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_120px]">
                          <div>
                            <label
                              htmlFor={`car-pickup-date-${car.id}`}
                              className={LABEL_CLS}
                            >
                              Pick-up Date
                            </label>
                            <FormattedDatePicker
                              id={`car-pickup-date-${car.id}`}
                              isoValue={car.pickupDate}
                              onChange={(iso) => {
                                const nextDropoff =
                                  !car.dropoffDate || car.dropoffDate < iso
                                    ? iso
                                    : car.dropoffDate
                                handleUpdate(car.id, {
                                  pickupDate: iso,
                                  dropoffDate: nextDropoff,
                                })
                              }}
                              placeholder="Select pick-up date"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`car-pickup-time-${car.id}`}
                              className={LABEL_CLS}
                            >
                              Pick-up Time
                            </label>
                            <input
                              id={`car-pickup-time-${car.id}`}
                              type="time"
                              value={car.pickupTime}
                              onChange={(e) =>
                                handleUpdate(car.id, {
                                  pickupTime: e.target.value,
                                })
                              }
                              className={INPUT_CLS}
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`car-pickup-loc-${car.id}`}
                            className={LABEL_CLS}
                          >
                            Pick-up Branch / Location
                          </label>
                          <LocationAutocomplete
                            id={`car-pickup-loc-${car.id}`}
                            value={car.pickupLocation}
                            hasCoordinates={
                              car.pickupLat !== undefined &&
                              car.pickupLng !== undefined
                            }
                            biasCity={resolveBiasCity(car.pickupDate)}
                            onChangeText={(text) =>
                              handleUpdate(car.id, {
                                pickupLocation: text,
                                pickupLat: undefined,
                                pickupLng: undefined,
                                pickupGooglePlaceId: undefined,
                              })
                            }
                            onSelectLocation={handleSelectPickupLocation}
                            placeholder="Search rental branch, paste Google Maps link, or lat, lng..."
                          />
                        </div>
                      </div>

                      {/* Drop-off Box */}
                      <div className="space-y-3 rounded-xl border border-[#DCE2EC] bg-[#F8FAFC] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-[#1B365D] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
                              Drop-off
                            </span>
                            <span className="text-[11px] font-medium text-[#475569]">
                              Where &amp; when you return the car
                            </span>
                          </div>
                          {car.pickupLocation.trim() &&
                            car.dropoffLocation.trim() !==
                              car.pickupLocation.trim() && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdate(car.id, {
                                    dropoffLocation: car.pickupLocation,
                                    dropoffLat: car.pickupLat,
                                    dropoffLng: car.pickupLng,
                                    dropoffGooglePlaceId:
                                      car.pickupGooglePlaceId,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#1B365D] hover:bg-slate-50"
                              >
                                <CopyCheck className="h-3 w-3" />
                                <span>Same as pick-up</span>
                              </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_120px]">
                          <div>
                            <label
                              htmlFor={`car-dropoff-date-${car.id}`}
                              className={LABEL_CLS}
                            >
                              Drop-off Date
                            </label>
                            <FormattedDatePicker
                              id={`car-dropoff-date-${car.id}`}
                              isoValue={car.dropoffDate}
                              onChange={(iso) =>
                                handleUpdate(car.id, {
                                  dropoffDate:
                                    car.pickupDate && iso < car.pickupDate
                                      ? car.pickupDate
                                      : iso,
                                })
                              }
                              placeholder="Select drop-off date"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`car-dropoff-time-${car.id}`}
                              className={LABEL_CLS}
                            >
                              Drop-off Time
                            </label>
                            <input
                              id={`car-dropoff-time-${car.id}`}
                              type="time"
                              value={car.dropoffTime}
                              onChange={(e) =>
                                handleUpdate(car.id, {
                                  dropoffTime: e.target.value,
                                })
                              }
                              className={INPUT_CLS}
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`car-dropoff-loc-${car.id}`}
                            className={LABEL_CLS}
                          >
                            Drop-off Branch / Location
                          </label>
                          <LocationAutocomplete
                            id={`car-dropoff-loc-${car.id}`}
                            value={car.dropoffLocation}
                            hasCoordinates={
                              car.dropoffLat !== undefined &&
                              car.dropoffLng !== undefined
                            }
                            biasCity={resolveBiasCity(car.dropoffDate)}
                            onChangeText={(text) =>
                              handleUpdate(car.id, {
                                dropoffLocation: text,
                                dropoffLat: undefined,
                                dropoffLng: undefined,
                                dropoffGooglePlaceId: undefined,
                              })
                            }
                            onSelectLocation={handleSelectDropoffLocation}
                            placeholder="Search return branch, paste Google Maps link, or lat, lng..."
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3. Add-ons, Cost & Notes */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_240px]">
                        <div>
                          <label
                            htmlFor={`car-extras-${car.id}`}
                            className={LABEL_CLS}
                          >
                            Extras &amp; Add-ons (Tap to toggle or type)
                          </label>
                          <input
                            id={`car-extras-${car.id}`}
                            type="text"
                            value={car.extras ?? ''}
                            onChange={(e) =>
                              handleUpdate(car.id, { extras: e.target.value })
                            }
                            placeholder="e.g. ETC Card, HEP Expressway Pass, Child Seat"
                            className={INPUT_CLS}
                          />
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {COMMON_EXTRAS.map((extra) => {
                              const active = hasCommaToken(car.extras, extra)
                              return (
                                <button
                                  key={extra}
                                  type="button"
                                  onClick={() =>
                                    handleUpdate(car.id, {
                                      extras: toggleCommaToken(
                                        car.extras,
                                        extra,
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
                                  {extra}
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <BookingCostField
                          id={`car-cost-${car.id}`}
                          label="Cost (Optional)"
                          cost={costValue}
                          currency={costCurrency}
                          onChangeCost={(nextCost) =>
                            handleUpdate(car.id, {
                              cost: nextCost,
                              costCurrency,
                              price: undefined,
                            })
                          }
                          onChangeCurrency={(nextCurrency) =>
                            handleUpdate(car.id, {
                              cost: costValue,
                              costCurrency: nextCurrency,
                              price: undefined,
                            })
                          }
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`car-notes-${car.id}`}
                          className={LABEL_CLS}
                        >
                          Notes / Counter Reminders (Optional)
                        </label>
                        <textarea
                          id={`car-notes-${car.id}`}
                          rows={2}
                          value={car.notes ?? ''}
                          onChange={(e) =>
                            handleUpdate(car.id, { notes: e.target.value })
                          }
                          placeholder="e.g. Bring International Driving Permit (IDP) + passport. Free shuttle from airport arrival gate."
                          className={TEXTAREA_CLS}
                        />
                      </div>
                    </div>

                    {/* 4. Booking Screenshots Uploader */}
                    <BookingScreenshotUploader
                      screenshots={car.screenshots ?? []}
                      bookingLabel={heading}
                      onChange={(nextShots) =>
                        handleUpdate(car.id, {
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
              <span>Add Another Car Rental Booking</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
