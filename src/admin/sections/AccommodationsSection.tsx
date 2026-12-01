import { BedDouble, Plus, Trash2 } from 'lucide-react'
import { BOOKING_META } from '../../data/categories'
import type {
  AccommodationInfo,
  BookingStatus,
  ItineraryBundle,
} from '../../types/itinerary'
import { CARD_CLS, INPUT_CLS, LABEL_CLS, SELECT_CLS } from '../ui'

interface AccommodationsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

const BOOKING_STATUSES: BookingStatus[] = [
  'booked',
  'recommended',
  'walk-in',
  'free',
]

export function AccommodationsSection({
  bundle,
  onChange,
}: AccommodationsSectionProps) {
  const { accommodations, days } = bundle
  const allStops = days.flatMap((d) =>
    d.stops.map((s) => ({
      id: s.id,
      label: `Day ${d.dayNumber} · ${s.title}`,
    })),
  )

  const updateHotel = (
    id: string,
    updater: (h: AccommodationInfo) => AccommodationInfo,
  ) => {
    onChange((prev) => ({
      ...prev,
      accommodations: prev.accommodations.map((h) =>
        h.id === id ? updater(h) : h,
      ),
    }))
  }

  const addHotel = () => {
    const item: AccommodationInfo = {
      id: `acc-${Date.now()}`,
      name: 'New Hotel / Ryokan',
      japaneseName: '',
      city: 'Sapporo',
      nights: '1 Night',
      dates: '',
      checkIn: '15:00',
      checkOut: '11:00',
      address: '',
      familyPerk: '',
      status: 'recommended',
      stopId: '',
    }
    onChange((prev) => ({
      ...prev,
      accommodations: [...prev.accommodations, item],
    }))
  }

  const removeHotel = (id: string) => {
    onChange((prev) => ({
      ...prev,
      accommodations: prev.accommodations.filter((h) => h.id !== id),
    }))
  }

  return (
    <section className={CARD_CLS}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
        <div className="flex items-center gap-2">
          <BedDouble className="h-4.5 w-4.5 text-[#1E7A6E]" />
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              Accommodations Directory ({accommodations.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Manage hotels and onsen ryokans, stay dates, check-in/out times,
              and linked map pins.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={addHotel}
          className="inline-flex items-center gap-1 rounded-xl bg-[#1E7A6E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#176158]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Hotel</span>
        </button>
      </div>

      <div className="mt-4 space-y-4">
        {accommodations.map((hotel) => (
          <div
            key={hotel.id}
            className="rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono-code text-xs font-bold text-[#1E7A6E]">
                  {hotel.dates || 'Dates TBD'} · {hotel.nights}
                </span>
                <span className="text-xs font-bold text-[#111827]">
                  {hotel.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => removeHotel(hotel.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Hotel / Ryokan Name</label>
                <input
                  type="text"
                  value={hotel.name}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      name: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Japanese Name</label>
                <input
                  type="text"
                  value={hotel.japaneseName}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      japaneseName: e.target.value,
                    }))
                  }
                  className={`${INPUT_CLS} font-jp`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>City</label>
                <input
                  type="text"
                  value={hotel.city}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      city: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Stay Dates</label>
                <input
                  type="text"
                  value={hotel.dates}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      dates: e.target.value,
                    }))
                  }
                  placeholder="Feb 6 – Feb 9"
                  className={`${INPUT_CLS} font-mono-code`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Nights</label>
                <input
                  type="text"
                  value={hotel.nights}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      nights: e.target.value,
                    }))
                  }
                  placeholder="3 Nights"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Booking Status</label>
                <select
                  value={hotel.status}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      status: e.target.value as BookingStatus,
                    }))
                  }
                  className={SELECT_CLS}
                >
                  {BOOKING_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {BOOKING_META[status].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={LABEL_CLS}>Check-in Time</label>
                <input
                  type="text"
                  value={hotel.checkIn}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      checkIn: e.target.value,
                    }))
                  }
                  className={`${INPUT_CLS} font-mono-code`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Check-out Time</label>
                <input
                  type="text"
                  value={hotel.checkOut}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      checkOut: e.target.value,
                    }))
                  }
                  className={`${INPUT_CLS} font-mono-code`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>
                  Linked Map Stop ("Show on Map")
                </label>
                <select
                  value={hotel.stopId}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      stopId: e.target.value,
                    }))
                  }
                  className={SELECT_CLS}
                >
                  <option value="">— Not linked to a map stop —</option>
                  {allStops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Address</label>
                <input
                  type="text"
                  value={hotel.address}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      address: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Family Highlight</label>
                <input
                  type="text"
                  value={hotel.familyPerk}
                  onChange={(e) =>
                    updateHotel(hotel.id, (h) => ({
                      ...h,
                      familyPerk: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
