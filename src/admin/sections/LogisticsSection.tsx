import { Plane, Plus, Sparkles, TrainFront, Trash2 } from 'lucide-react'
import { lookupFlightSchedule } from '../../data/flightDirectory'
import type {
  FlightInfo,
  ItineraryBundle,
  TransitGuideItem,
} from '../../types/itinerary'
import {
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SELECT_CLS,
  TEXTAREA_CLS,
} from '../ui'

interface LogisticsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

export function LogisticsSection({ bundle, onChange }: LogisticsSectionProps) {
  const { flights, transitGuide } = bundle

  const updateFlight = (
    id: string,
    updater: (flight: FlightInfo) => FlightInfo,
  ) => {
    onChange((prev) => ({
      ...prev,
      flights: prev.flights.map((f) => (f.id === id ? updater(f) : f)),
    }))
  }

  const handleAutoFillFlight = async (flight: FlightInfo) => {
    const res = await lookupFlightSchedule(flight.flightCode)
    if (!res.record) return
    const rec = res.record
    updateFlight(flight.id, (f) => ({
      ...f,
      flightCode: `${rec.flightNumber} (${rec.airline})`,
      airports: `${rec.origin} → ${rec.destination}`,
      route: `${rec.origin} → ${rec.destination} (${rec.airline})`,
      departureTime: rec.departureTime,
      arrivalTime: rec.arrivalTime,
      duration: rec.duration,
    }))
  }

  const addFlight = () => {
    const item: FlightInfo = {
      id: `flight-${Date.now()}`,
      direction: 'Outbound',
      date: '',
      route: '',
      airports: '',
      flightCode: '',
      departureTime: '',
      arrivalTime: '',
      duration: '',
      notes: '',
    }
    onChange((prev) => ({ ...prev, flights: [...prev.flights, item] }))
  }

  const removeFlight = (id: string) => {
    onChange((prev) => ({
      ...prev,
      flights: prev.flights.filter((f) => f.id !== id),
    }))
  }

  const updateGuide = (
    id: string,
    updater: (item: TransitGuideItem) => TransitGuideItem,
  ) => {
    onChange((prev) => ({
      ...prev,
      transitGuide: prev.transitGuide.map((g) => (g.id === id ? updater(g) : g)),
    }))
  }

  const addGuide = () => {
    const item: TransitGuideItem = {
      id: `tg-${Date.now()}`,
      title: 'New Transit Strategy',
      badge: 'Tip',
      description: '',
      tips: ['Add practical family tip here.'],
    }
    onChange((prev) => ({
      ...prev,
      transitGuide: [...prev.transitGuide, item],
    }))
  }

  const removeGuide = (id: string) => {
    onChange((prev) => ({
      ...prev,
      transitGuide: prev.transitGuide.filter((g) => g.id !== id),
    }))
  }

  return (
    <div className="space-y-6">
      {/* Flights & Shinkansen */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div className="flex items-center gap-2">
            <Plane className="h-4.5 w-4.5 text-[#1B365D]" />
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Flights & Shinkansen Return
              </h2>
              <p className="text-xs text-[#64748B]">
                Edit outbound flights, return trains, codes, schedules, and
                transfer notes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addFlight}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Flight / Train</span>
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {flights.map((flight) => (
            <div
              key={flight.id}
              className="rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="rounded-md bg-[#1B365D] px-2 py-0.5 font-mono-code text-[10px] font-semibold text-white uppercase">
                  {flight.direction} · {flight.airports || 'Route'}
                </span>
                <button
                  type="button"
                  onClick={() => removeFlight(flight.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={LABEL_CLS}>Direction</label>
                  <select
                    value={flight.direction}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        direction: e.target.value as FlightInfo['direction'],
                      }))
                    }
                    className={SELECT_CLS}
                  >
                    <option value="Outbound">Outbound</option>
                    <option value="Return">Return</option>
                  </select>
                </div>

                <div>
                  <label className={LABEL_CLS}>Date</label>
                  <input
                    type="text"
                    value={flight.date}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        date: e.target.value,
                      }))
                    }
                    placeholder="Sat, Feb 6, 2027"
                    className={`${INPUT_CLS} font-mono-code`}
                  />
                </div>

                <div>
                  <label className={LABEL_CLS}>Airports / Stations</label>
                  <input
                    type="text"
                    value={flight.airports}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        airports: e.target.value,
                      }))
                    }
                    placeholder="HND → CTS"
                    className={`${INPUT_CLS} font-mono-code font-semibold`}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-1">
                    <label className="text-[11px] font-semibold tracking-wide text-[#475569] uppercase">
                      Flight / Train Code
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleAutoFillFlight(flight)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#1B365D] hover:underline"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Auto-fill</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={flight.flightCode}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        flightCode: e.target.value,
                      }))
                    }
                    placeholder="e.g. CX714, SQ632"
                    className={`${INPUT_CLS} font-mono-code`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={LABEL_CLS}>Full Route Description</label>
                  <input
                    type="text"
                    value={flight.route}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        route: e.target.value,
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label className={LABEL_CLS}>Departure → Arrival</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={flight.departureTime}
                      onChange={(e) =>
                        updateFlight(flight.id, (f) => ({
                          ...f,
                          departureTime: e.target.value,
                        }))
                      }
                      placeholder="11:00"
                      className={`${INPUT_CLS} font-mono-code`}
                    />
                    <input
                      type="text"
                      value={flight.arrivalTime}
                      onChange={(e) =>
                        updateFlight(flight.id, (f) => ({
                          ...f,
                          arrivalTime: e.target.value,
                        }))
                      }
                      placeholder="12:35"
                      className={`${INPUT_CLS} font-mono-code`}
                    />
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLS}>Duration</label>
                  <input
                    type="text"
                    value={flight.duration}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        duration: e.target.value,
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className={LABEL_CLS}>Notes & Transfer Advice</label>
                  <textarea
                    rows={2}
                    value={flight.notes}
                    onChange={(e) =>
                      updateFlight(flight.id, (f) => ({
                        ...f,
                        notes: e.target.value,
                      }))
                    }
                    className={TEXTAREA_CLS}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Rail, Transit & Luggage Playbook */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div className="flex items-center gap-2">
            <TrainFront className="h-4.5 w-4.5 text-[#1B365D]" />
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Rail, Transit & Luggage Playbook
              </h2>
              <p className="text-xs text-[#64748B]">
                JR Pass notes, IC cards, luggage forwarding, and winter transit
                tips.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addGuide}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Guide Card</span>
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {transitGuide.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-4"
            >
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <label className={LABEL_CLS}>Title</label>
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      updateGuide(item.id, (g) => ({
                        ...g,
                        title: e.target.value,
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={LABEL_CLS}>Badge Label</label>
                  <input
                    type="text"
                    value={item.badge}
                    onChange={(e) =>
                      updateGuide(item.id, (g) => ({
                        ...g,
                        badge: e.target.value,
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>

                <div className="flex items-end justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeGuide(item.id)}
                    className="rounded-lg p-2 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                    aria-label={`Remove ${item.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="sm:col-span-12">
                  <label className={LABEL_CLS}>Description</label>
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(e) =>
                      updateGuide(item.id, (g) => ({
                        ...g,
                        description: e.target.value,
                      }))
                    }
                    className={TEXTAREA_CLS}
                  />
                </div>

                <div className="sm:col-span-12">
                  <label className={LABEL_CLS}>
                    Bullet Tips (one tip per line)
                  </label>
                  <textarea
                    rows={3}
                    value={item.tips.join('\n')}
                    onChange={(e) =>
                      updateGuide(item.id, (g) => ({
                        ...g,
                        tips: e.target.value
                          .split('\n')
                          .map((line) => line.trim())
                          .filter((line) => line.length > 0),
                      }))
                    }
                    className={TEXTAREA_CLS}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
