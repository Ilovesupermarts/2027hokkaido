import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Copy,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Waypoints,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BOOKING_META,
  CATEGORY_LIST,
  CATEGORY_META,
  TRANSIT_MODE_LABEL,
} from '../../data/categories'
import type {
  BookingStatus,
  ItineraryBundle,
  ItineraryDay,
  ItineraryStop,
  StopCategory,
  TransitMode,
} from '../../types/itinerary'
import {
  addDaysToIso,
  buildDateRangesFromDays,
  formatDayDisplayDate,
  formatIsoDate,
  parseDisplayDateToIso,
} from '../../utils/dates'
import {
  fetchHistoricalWeatherHint,
  type CitySuggestion,
  type HistoricalWeatherSuggestion,
} from '../../utils/weatherAndCities'
import { CityAutocomplete } from '../components/CityAutocomplete'
import { DayFlightsEditor } from '../components/DayFlightsEditor'
import { FormattedDatePicker } from '../components/FormattedDatePicker'
import { PlaceAutocomplete } from '../components/PlaceAutocomplete'
import { MapCoordinatePickerModal } from '../MapCoordinatePickerModal'
import {
  CARD_CLS,
  DAY_ACCENT_SWATCHES,
  INPUT_CLS,
  LABEL_CLS,
  SELECT_CLS,
  TEXTAREA_CLS,
} from '../ui'

interface DaysStopsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

const BOOKING_STATUSES: BookingStatus[] = [
  'booked',
  'recommended',
  'walk-in',
  'free',
]

const TRANSIT_MODES: TransitMode[] = ['walk', 'train', 'bus', 'drive', 'ropeway']

export function DaysStopsSection({ bundle, onChange }: DaysStopsSectionProps) {
  const { days } = bundle
  const [selectedDayId, setSelectedDayId] = useState<string>(
    () => days[0]?.id ?? '',
  )
  const [expandedStopId, setExpandedStopId] = useState<string | null>(
    () => days[0]?.stops[0]?.id ?? null,
  )
  const [mapPickerTarget, setMapPickerTarget] = useState<{
    dayId: string
    stop: ItineraryStop
  } | null>(null)

  const [weatherState, setWeatherState] = useState<{
    key: string
    suggestion: HistoricalWeatherSuggestion | null
    loading: boolean
  }>({ key: '', suggestion: null, loading: false })
  const selectedCityCoordsRef = useRef<{
    cityName: string
    lat: number
    lng: number
  } | null>(null)

  const activeDay =
    days.find((d) => d.id === selectedDayId) ?? days[0] ?? null
  const activeDayIndex = activeDay
    ? days.findIndex((d) => d.id === activeDay.id)
    : -1

  const activeDayRegion = activeDay?.region.trim() ?? ''
  const activeDayIso = useMemo(
    () => (activeDay ? parseDisplayDateToIso(activeDay.date) : ''),
    [activeDay],
  )

  const savedLodgingPlaces = useMemo(() => {
    const list: { name: string; subtitle: string }[] = []
    for (const acc of bundle.accommodations) {
      if (acc.name.trim()) {
        list.push({
          name: acc.name.trim(),
          subtitle: [acc.city, acc.address].filter(Boolean).join(' · '),
        })
      }
    }
    for (const d of bundle.days) {
      for (const s of d.stops) {
        if (s.category === 'stay' && s.title.trim()) {
          list.push({
            name: s.title.trim(),
            subtitle: [s.neighborhood, d.region].filter(Boolean).join(', '),
          })
        }
      }
    }
    return list
  }, [bundle.accommodations, bundle.days])
  const weatherLookupKey =
    activeDayRegion && activeDayIso
      ? `${activeDayRegion.toLowerCase()}|${activeDayIso}`
      : ''

  const weatherSuggestion =
    weatherLookupKey && weatherState.key === weatherLookupKey
      ? weatherState.suggestion
      : null
  const weatherLoading =
    Boolean(weatherLookupKey) &&
    weatherState.key === weatherLookupKey &&
    weatherState.loading

  // Automatically fetch historical weather suggestion whenever the active day's city or date changes
  useEffect(() => {
    if (!weatherLookupKey) return

    const controller = new AbortController()
    const coords =
      selectedCityCoordsRef.current &&
      selectedCityCoordsRef.current.cityName.toLowerCase() ===
        activeDayRegion.toLowerCase()
        ? {
            lat: selectedCityCoordsRef.current.lat,
            lng: selectedCityCoordsRef.current.lng,
          }
        : undefined

    const timer = window.setTimeout(() => {
      setWeatherState((prev) => ({
        key: weatherLookupKey,
        suggestion: prev.key === weatherLookupKey ? prev.suggestion : null,
        loading: true,
      }))
      void fetchHistoricalWeatherHint(
        activeDayRegion,
        activeDayIso,
        coords,
        controller.signal,
      )
        .then((suggestion) => {
          if (!controller.signal.aborted) {
            setWeatherState({
              key: weatherLookupKey,
              suggestion,
              loading: false,
            })
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setWeatherState((prev) => ({ ...prev, loading: false }))
          }
        })
    }, 320)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [weatherLookupKey, activeDayRegion, activeDayIso])

  const updateDay = (
    dayId: string,
    updater: (day: ItineraryDay) => ItineraryDay,
  ) => {
    onChange((prev) => ({
      ...prev,
      days: prev.days.map((d) => (d.id === dayId ? updater(d) : d)),
    }))
  }

  const handleDayDatePick = (dayId: string, iso: string) => {
    const fmt = formatIsoDate(iso)
    if (!fmt) return
    onChange((prev) => {
      const nextDays = prev.days.map((d) =>
        d.id === dayId
          ? {
              ...d,
              date: fmt.date,
              shortDate: fmt.shortDate,
              weekday: fmt.weekday,
            }
          : d,
      )
      const { dateRange, shortDateRange } = buildDateRangesFromDays(nextDays)
      return {
        ...prev,
        tripMetadata: {
          ...prev.tripMetadata,
          dateRange,
          shortDateRange,
        },
        days: nextDays,
      }
    })
  }

  const handleSelectCity = (day: ItineraryDay, city: CitySuggestion) => {
    selectedCityCoordsRef.current = {
      cityName: city.name,
      lat: city.lat,
      lng: city.lng,
    }
    updateDay(day.id, (d) => ({ ...d, region: city.name }))

    // Fetch historical weather for this city + date and auto-populate weatherHint
    const iso = parseDisplayDateToIso(day.date)
    if (iso) {
      const nextKey = `${city.name.toLowerCase()}|${iso}`
      setWeatherState({ key: nextKey, suggestion: null, loading: true })
      void fetchHistoricalWeatherHint(city.name, iso, {
        lat: city.lat,
        lng: city.lng,
      })
        .then((suggestion) => {
          setWeatherState({ key: nextKey, suggestion, loading: false })
          if (suggestion) {
            updateDay(day.id, (d) => ({
              ...d,
              weatherHint: suggestion.hint,
            }))
          }
        })
        .catch(() => {
          setWeatherState((prev) => ({ ...prev, loading: false }))
        })
    }
  }

  const handleAddDay = () => {
    const lastDay = days[days.length - 1]
    const lastIso = lastDay ? parseDisplayDateToIso(lastDay.date) : ''
    const nextIso = lastIso ? addDaysToIso(lastIso, 1) : null
    const fmt = nextIso ? formatIsoDate(nextIso) : null
    const nextNum = days.length + 1
    const newDayId = `day-${Date.now()}`
    const accentColor =
      DAY_ACCENT_SWATCHES[(nextNum - 1) % DAY_ACCENT_SWATCHES.length]

    const newDay: ItineraryDay = {
      id: newDayId,
      dayNumber: nextNum,
      date: fmt?.date ?? `Day ${nextNum}`,
      shortDate: fmt?.shortDate ?? `Day ${nextNum}`,
      weekday: fmt?.weekday ?? 'Day',
      region: lastDay?.region ?? 'Hokkaido',
      title: `Day ${nextNum} Plan`,
      subtitle: 'Add a short summary of the day’s highlights.',
      accentColor,
      weatherHint: '-3°C · Winter crisp',
      overnightBase: lastDay?.overnightBase ?? '',
      stops: [],
    }

    onChange((prev) => {
      const nextDays = [...prev.days, newDay].map((d, idx) => ({
        ...d,
        dayNumber: idx + 1,
      }))
      const { dateRange, shortDateRange } = buildDateRangesFromDays(nextDays)
      return {
        ...prev,
        tripMetadata: {
          ...prev.tripMetadata,
          dateRange,
          shortDateRange,
        },
        days: nextDays,
      }
    })
    setSelectedDayId(newDayId)
    setExpandedStopId(null)
  }

  const handleMoveDay = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= days.length) return
    onChange((prev) => {
      const copy = [...prev.days]
      const [moved] = copy.splice(idx, 1)
      copy.splice(targetIdx, 0, moved)
      return {
        ...prev,
        days: copy.map((d, i) => ({ ...d, dayNumber: i + 1 })),
      }
    })
  }

  const handleDeleteDay = (day: ItineraryDay) => {
    if (days.length <= 1) return
    const confirmed = window.confirm(
      `Delete Day ${day.dayNumber} (${day.title}) and its ${day.stops.length} stops?`,
    )
    if (!confirmed) return
    const remaining = days.filter((d) => d.id !== day.id)
    onChange((prev) => {
      const nextDays = prev.days
        .filter((d) => d.id !== day.id)
        .map((d, i) => ({ ...d, dayNumber: i + 1 }))
      const { dateRange, shortDateRange } = buildDateRangesFromDays(nextDays)
      return {
        ...prev,
        tripMetadata: {
          ...prev.tripMetadata,
          dateRange,
          shortDateRange,
        },
        days: nextDays,
      }
    })
    setSelectedDayId(remaining[0]?.id ?? '')
    setExpandedStopId(null)
  }

  const updateStop = (
    dayId: string,
    stopId: string,
    updater: (stop: ItineraryStop) => ItineraryStop,
  ) => {
    updateDay(dayId, (day) => ({
      ...day,
      stops: day.stops.map((s) => (s.id === stopId ? updater(s) : s)),
    }))
  }

  const handleAddStop = (day: ItineraryDay) => {
    const lastStop = day.stops[day.stops.length - 1]
    const newStop: ItineraryStop = {
      id: `stop-${Date.now()}`,
      dayId: day.id,
      time: '10:00',
      duration: '1h 00m',
      title: 'New Itinerary Stop',
      japaneseName: '',
      category: 'sightseeing',
      neighborhood: day.region || 'Hokkaido',
      address: '',
      lat: lastStop?.lat ?? 43.0621,
      lng: lastStop?.lng ?? 141.3544,
      summary: '',
      familyTip: '',
      bookingStatus: 'walk-in',
      tags: [],
    }
    updateDay(day.id, (d) => ({
      ...d,
      stops: [...d.stops, newStop],
    }))
    setExpandedStopId(newStop.id)
  }

  const handleDuplicateStop = (dayId: string, stop: ItineraryStop) => {
    const copy: ItineraryStop = {
      ...JSON.parse(JSON.stringify(stop)),
      id: `stop-${Date.now()}`,
      title: `${stop.title} (Copy)`,
    }
    updateDay(dayId, (day) => {
      const idx = day.stops.findIndex((s) => s.id === stop.id)
      const nextStops = [...day.stops]
      nextStops.splice(idx + 1, 0, copy)
      return { ...day, stops: nextStops }
    })
    setExpandedStopId(copy.id)
  }

  const handleMoveStop = (dayId: string, idx: number, delta: -1 | 1) => {
    updateDay(dayId, (day) => {
      const targetIdx = idx + delta
      if (targetIdx < 0 || targetIdx >= day.stops.length) return day
      const copy = [...day.stops]
      const [moved] = copy.splice(idx, 1)
      copy.splice(targetIdx, 0, moved)
      return { ...day, stops: copy }
    })
  }

  const handleMoveStopToDay = (
    fromDayId: string,
    stop: ItineraryStop,
    toDayId: string,
  ) => {
    if (fromDayId === toDayId) return
    onChange((prev) => ({
      ...prev,
      days: prev.days.map((d) => {
        if (d.id === fromDayId) {
          return { ...d, stops: d.stops.filter((s) => s.id !== stop.id) }
        }
        if (d.id === toDayId) {
          return {
            ...d,
            stops: [...d.stops, { ...stop, dayId: toDayId }],
          }
        }
        return d
      }),
    }))
    setSelectedDayId(toDayId)
    setExpandedStopId(stop.id)
  }

  const handleDeleteStop = (dayId: string, stop: ItineraryStop) => {
    const confirmed = window.confirm(`Delete stop "${stop.title}"?`)
    if (!confirmed) return
    updateDay(dayId, (day) => ({
      ...day,
      stops: day.stops.filter((s) => s.id !== stop.id),
    }))
    if (expandedStopId === stop.id) setExpandedStopId(null)
  }

  return (
    <div className="space-y-5">
      {/* Day Selector Strip */}
      <section className="rounded-2xl border border-[#E5E9F0] bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              Itinerary Days ({days.length})
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Select a day to edit its date, details, and ordered map stops.
            </p>
          </div>
          <button
            id="admin-add-day-btn"
            type="button"
            onClick={handleAddDay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Day</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {days.map((day) => {
            const isSelected = activeDay?.id === day.id
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => {
                  setSelectedDayId(day.id)
                  setExpandedStopId(null)
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition-all ${
                  isSelected
                    ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
                    : 'border-[#E5E9F0] bg-[#FAFBFD] text-[#1E293B] hover:border-slate-300 hover:bg-white'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: isSelected ? '#FFFFFF' : day.accentColor,
                  }}
                />
                <div className="leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold">
                      Day {day.dayNumber}
                    </span>
                    <span
                      className={`font-mono-code text-[10px] ${
                        isSelected ? 'text-white/80' : 'text-[#64748B]'
                      }`}
                    >
                      {day.shortDate}
                    </span>
                  </div>
                  <div
                    className={`max-w-[100px] truncate text-[10px] ${
                      isSelected ? 'text-white/85' : 'text-[#64748B]'
                    }`}
                  >
                    {day.region} · {day.stops.length} stops
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {activeDay && (
        <>
          {/* Day Details Card */}
          <section className={CARD_CLS}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-flex rounded-lg px-2.5 py-1 font-mono-code text-xs font-bold text-white"
                  style={{ backgroundColor: activeDay.accentColor }}
                >
                  DAY {activeDay.dayNumber}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#111827]">
                    {activeDay.title || 'Untitled Day'}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {formatDayDisplayDate(activeDay)} · {activeDay.region}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeDayIndex <= 0}
                  onClick={() => handleMoveDay(activeDayIndex, -1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:bg-slate-50 disabled:opacity-40"
                  title="Move day earlier"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Earlier</span>
                </button>
                <button
                  type="button"
                  disabled={activeDayIndex >= days.length - 1}
                  onClick={() => handleMoveDay(activeDayIndex, 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:bg-slate-50 disabled:opacity-40"
                  title="Move day later"
                >
                  <span>Later</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={days.length <= 1}
                  onClick={() => handleDeleteDay(activeDay)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/60 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100/70 disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete Day</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Single Formatted Date Picker ("18 Jun 2027, Friday") */}
              <div className="sm:col-span-2">
                <label
                  htmlFor={`day-date-picker-${activeDay.id}`}
                  className={LABEL_CLS}
                >
                  Pick Date
                </label>
                <FormattedDatePicker
                  id={`day-date-picker-${activeDay.id}`}
                  isoValue={activeDayIso}
                  onChange={(iso) => handleDayDatePick(activeDay.id, iso)}
                />
              </div>

              {/* Airline-style City Autocomplete */}
              <div className="sm:col-span-2">
                <label
                  htmlFor={`day-city-${activeDay.id}`}
                  className={LABEL_CLS}
                >
                  Region / City
                </label>
                <CityAutocomplete
                  id={`day-city-${activeDay.id}`}
                  value={activeDay.region}
                  onChangeText={(text) =>
                    updateDay(activeDay.id, (d) => ({ ...d, region: text }))
                  }
                  onSelectCity={(city) => handleSelectCity(activeDay, city)}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Day Title</label>
                <input
                  type="text"
                  value={activeDay.title}
                  onChange={(e) =>
                    updateDay(activeDay.id, (d) => ({
                      ...d,
                      title: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              {/* Weather Hint with Historical Weather Suggestion */}
              <div className="sm:col-span-2">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold tracking-wide text-[#475569] uppercase">
                    Weather Hint
                  </label>
                  {weatherLoading ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Checking historical weather...</span>
                    </span>
                  ) : weatherSuggestion &&
                    activeDay.weatherHint.trim() !==
                      weatherSuggestion.hint.trim() ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateDay(activeDay.id, (d) => ({
                          ...d,
                          weatherHint: weatherSuggestion.hint,
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-[#1E7A6E]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1E7A6E] transition-colors hover:bg-[#1E7A6E]/20"
                    >
                      <CloudSun className="h-3 w-3" />
                      <span>Use {weatherSuggestion.hint}</span>
                    </button>
                  ) : null}
                </div>

                <input
                  type="text"
                  value={activeDay.weatherHint}
                  onChange={(e) =>
                    updateDay(activeDay.id, (d) => ({
                      ...d,
                      weatherHint: e.target.value,
                    }))
                  }
                  placeholder="e.g. 19°C–26°C · Partly cloudy"
                  className={INPUT_CLS}
                />

                {weatherSuggestion && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <CloudSun className="h-3 w-3 shrink-0 text-[#3B6E8C]" />
                      <span>
                        {weatherSuggestion.sourceLabel}:{' '}
                        <strong className="text-[#334155]">
                          {weatherSuggestion.hint}
                        </strong>
                      </span>
                    </span>
                    {activeDay.weatherHint.trim() !==
                      weatherSuggestion.hint.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDay(activeDay.id, (d) => ({
                            ...d,
                            weatherHint: weatherSuggestion.hint,
                          }))
                        }
                        className="font-semibold text-[#1B365D] hover:underline"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Day Subtitle / Summary</label>
                <input
                  type="text"
                  value={activeDay.subtitle}
                  onChange={(e) =>
                    updateDay(activeDay.id, (d) => ({
                      ...d,
                      subtitle: e.target.value,
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={`day-overnight-${activeDay.id}`}
                  className={LABEL_CLS}
                >
                  Overnight Base
                </label>
                <PlaceAutocomplete
                  id={`day-overnight-${activeDay.id}`}
                  value={activeDay.overnightBase}
                  biasCity={activeDay.region}
                  savedPlaces={savedLodgingPlaces}
                  onChange={(next) =>
                    updateDay(activeDay.id, (d) => ({
                      ...d,
                      overnightBase: next,
                    }))
                  }
                />
              </div>

              <div className="sm:col-span-2">
                <label className={LABEL_CLS}>Day Accent Color</label>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {DAY_ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        updateDay(activeDay.id, (d) => ({
                          ...d,
                          accentColor: hex,
                        }))
                      }
                      className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
                        activeDay.accentColor.toLowerCase() ===
                        hex.toLowerCase()
                          ? 'scale-110 border-[#111827]'
                          : 'border-white shadow-xs'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Select accent ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={activeDay.accentColor}
                    onChange={(e) =>
                      updateDay(activeDay.id, (d) => ({
                        ...d,
                        accentColor: e.target.value,
                      }))
                    }
                    className="h-6 w-7 cursor-pointer rounded border border-[#DCE2EC] bg-white p-0.5"
                    aria-label="Custom accent color"
                  />
                </div>
              </div>
            </div>

            {/* Add Flight Button + Auto-Populated Flight Rows */}
            <DayFlightsEditor
              dayNumber={activeDay.dayNumber}
              flights={activeDay.flights ?? []}
              onChange={(nextFlights) =>
                updateDay(activeDay.id, (d) => ({
                  ...d,
                  flights: nextFlights.length > 0 ? nextFlights : undefined,
                }))
              }
            />
          </section>

          {/* Stops List for Selected Day */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111827]">
                  Day {activeDay.dayNumber} Stops ({activeDay.stops.length})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Click any stop to expand and edit timings, descriptions,
                  transit legs, and map coordinates.
                </p>
              </div>
              <button
                id="admin-add-stop-btn"
                type="button"
                onClick={() => handleAddStop(activeDay)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#176158]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Stop to Day {activeDay.dayNumber}</span>
              </button>
            </div>

            {activeDay.stops.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                <p className="text-sm font-semibold text-[#334155]">
                  No stops on Day {activeDay.dayNumber} yet
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Add a sightseeing attraction, meal, hotel check-in, or transit
                  leg to populate the timeline and map.
                </p>
                <button
                  type="button"
                  onClick={() => handleAddStop(activeDay)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142947]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add First Stop</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeDay.stops.map((stop, idx) => {
                  const isExpanded = expandedStopId === stop.id
                  const catMeta = CATEGORY_META[stop.category]
                  const bookingMeta = BOOKING_META[stop.bookingStatus]

                  return (
                    <div
                      key={stop.id}
                      className={`overflow-hidden rounded-2xl border bg-white transition-all ${
                        isExpanded
                          ? 'border-[#1B365D]/40 shadow-sm'
                          : 'border-[#E5E9F0] shadow-2xs hover:border-slate-300'
                      }`}
                    >
                      {/* Compact Stop Row Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStopId(isExpanded ? null : stop.id)
                          }
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white"
                            style={{ backgroundColor: catMeta.color }}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {stop.showTime && stop.time && (
                                <span className="font-mono-code text-xs font-semibold text-[#1B365D]">
                                  {stop.time}
                                </span>
                              )}
                              <span className="truncate text-sm font-bold text-[#111827]">
                                {stop.title || 'Untitled Stop'}
                              </span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${catMeta.bgSoft} ${catMeta.textColor} ${catMeta.borderColor}`}
                              >
                                {catMeta.shortLabel}
                              </span>
                              <span
                                className={`hidden rounded-md border px-1.5 py-0.5 text-[10px] font-semibold sm:inline-block ${bookingMeta.className}`}
                              >
                                {bookingMeta.label}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                              {stop.japaneseName && (
                                <span className="font-jp mr-1.5">
                                  {stop.japaneseName}
                                </span>
                              )}
                              {stop.neighborhood && (
                                <span>· {stop.neighborhood}</span>
                              )}
                              <span className="ml-1.5 font-mono-code text-[10px] text-[#94A3B8]">
                                ({stop.lat.toFixed(4)}, {stop.lng.toFixed(4)})
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveStop(activeDay.id, idx, -1)}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827] disabled:opacity-30"
                            title="Move stop up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeDay.stops.length - 1}
                            onClick={() => handleMoveStop(activeDay.id, idx, 1)}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827] disabled:opacity-30"
                            title="Move stop down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDuplicateStop(activeDay.id, stop)
                            }
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
                            title="Duplicate stop"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStop(activeDay.id, stop)}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                            title="Delete stop"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedStopId(isExpanded ? null : stop.id)
                            }
                            className="ml-1 inline-flex items-center gap-1 rounded-lg border border-[#E5E9F0] bg-[#FAFBFD] px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:bg-slate-100"
                          >
                            <span>{isExpanded ? 'Hide' : 'Edit'}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Stop Editor */}
                      {isExpanded && (
                        <div className="space-y-4 border-t border-[#E5E9F0] bg-[#FAFBFD]/60 p-4 sm:p-5">
                          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`stop-time-${stop.id}`}
                                  className={`block text-[11px] font-semibold tracking-wide uppercase ${
                                    stop.showTime
                                      ? 'text-[#475569]'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  Start Time
                                </label>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#475569]">
                                  <input
                                    id={`stop-show-time-${stop.id}`}
                                    type="checkbox"
                                    checked={Boolean(stop.showTime)}
                                    onChange={(e) =>
                                      updateStop(activeDay.id, stop.id, (s) => ({
                                        ...s,
                                        showTime: e.target.checked || undefined,
                                      }))
                                    }
                                    className="h-3.5 w-3.5 accent-[#1B365D]"
                                  />
                                  <span>Show</span>
                                </label>
                              </div>
                              <input
                                id={`stop-time-${stop.id}`}
                                type="text"
                                disabled={!stop.showTime}
                                value={stop.time}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    time: e.target.value,
                                  }))
                                }
                                placeholder="09:30"
                                className={`${INPUT_CLS} font-mono-code disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200/75 disabled:text-slate-400`}
                              />
                            </div>

                            <div>
                              <label
                                htmlFor={`stop-duration-${stop.id}`}
                                className={`${LABEL_CLS} ${
                                  !stop.showTime ? 'text-slate-400' : ''
                                }`}
                              >
                                Duration
                              </label>
                              <input
                                id={`stop-duration-${stop.id}`}
                                type="text"
                                disabled={!stop.showTime}
                                value={stop.duration}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    duration: e.target.value,
                                  }))
                                }
                                placeholder="1h 30m"
                                className={`${INPUT_CLS} disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200/75 disabled:text-slate-400`}
                              />
                            </div>

                            <div>
                              <label className={LABEL_CLS}>Category</label>
                              <select
                                value={stop.category}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    category: e.target.value as StopCategory,
                                  }))
                                }
                                className={SELECT_CLS}
                              >
                                {CATEGORY_LIST.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className={LABEL_CLS}>
                                Booking Status
                              </label>
                              <select
                                value={stop.bookingStatus}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    bookingStatus: e.target
                                      .value as BookingStatus,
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

                            <div className="sm:col-span-2">
                              <label className={LABEL_CLS}>Stop Title</label>
                              <input
                                type="text"
                                value={stop.title}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    title: e.target.value,
                                  }))
                                }
                                className={INPUT_CLS}
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className={LABEL_CLS}>
                                Japanese Name (for taxis & signs)
                              </label>
                              <input
                                type="text"
                                value={stop.japaneseName}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    japaneseName: e.target.value,
                                  }))
                                }
                                className={`${INPUT_CLS} font-jp`}
                              />
                            </div>

                            <div>
                              <label className={LABEL_CLS}>Neighborhood</label>
                              <input
                                type="text"
                                value={stop.neighborhood}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    neighborhood: e.target.value,
                                  }))
                                }
                                className={INPUT_CLS}
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className={LABEL_CLS}>Full Address</label>
                              <input
                                type="text"
                                value={stop.address}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    address: e.target.value,
                                  }))
                                }
                                className={INPUT_CLS}
                              />
                            </div>

                            <div>
                              <label className={LABEL_CLS}>Latitude</label>
                              <input
                                type="number"
                                step="0.0001"
                                value={stop.lat}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    lat: Number(e.target.value) || 0,
                                  }))
                                }
                                className={`${INPUT_CLS} font-mono-code`}
                              />
                            </div>

                            <div>
                              <label className={LABEL_CLS}>Longitude</label>
                              <input
                                type="number"
                                step="0.0001"
                                value={stop.lng}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    lng: Number(e.target.value) || 0,
                                  }))
                                }
                                className={`${INPUT_CLS} font-mono-code`}
                              />
                            </div>

                            <div className="flex items-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setMapPickerTarget({
                                    dayId: activeDay.id,
                                    stop,
                                  })
                                }
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#1B365D]/25 bg-white px-3 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#1B365D] hover:text-white"
                              >
                                <MapPin className="h-3.5 w-3.5" />
                                <span>Pick on Map</span>
                              </button>
                            </div>

                            <div>
                              <label className={LABEL_CLS}>
                                Estimated Cost (JPY)
                              </label>
                              <input
                                type="text"
                                value={stop.estimatedCostJpy ?? ''}
                                onChange={(e) =>
                                  updateStop(activeDay.id, stop.id, (s) => ({
                                    ...s,
                                    estimatedCostJpy:
                                      e.target.value || undefined,
                                  }))
                                }
                                placeholder="e.g. ¥1,500 / person"
                                className={INPUT_CLS}
                              />
                            </div>
                          </div>

                          <div>
                            <label className={LABEL_CLS}>Description</label>
                            <textarea
                              rows={3}
                              value={stop.summary}
                              onChange={(e) =>
                                updateStop(activeDay.id, stop.id, (s) => ({
                                  ...s,
                                  summary: e.target.value,
                                }))
                              }
                              className={TEXTAREA_CLS}
                            />
                          </div>

                          {/* Highlights & Move to Day */}
                          <div className="flex flex-wrap items-end justify-between gap-3.5">
                            <div className="flex flex-wrap items-center gap-3 pb-1">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(stop.mustSee)}
                                  onChange={(e) =>
                                    updateStop(activeDay.id, stop.id, (s) => ({
                                      ...s,
                                      mustSee: e.target.checked || undefined,
                                    }))
                                  }
                                  className="h-3.5 w-3.5 accent-[#C85A32]"
                                />
                                <Star className="h-3.5 w-3.5 text-[#C85A32]" />
                                <span>Must-See</span>
                              </label>

                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#334155]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(stop.kidFavorite)}
                                  onChange={(e) =>
                                    updateStop(activeDay.id, stop.id, (s) => ({
                                      ...s,
                                      kidFavorite:
                                        e.target.checked || undefined,
                                    }))
                                  }
                                  className="h-3.5 w-3.5 accent-[#B47616]"
                                />
                                <Sparkles className="h-3.5 w-3.5 text-[#B47616]" />
                                <span>Kid Favorite</span>
                              </label>
                            </div>

                            <div className="w-full sm:w-56">
                              <label className={LABEL_CLS}>Move to Day</label>
                              <select
                                value={activeDay.id}
                                onChange={(e) =>
                                  handleMoveStopToDay(
                                    activeDay.id,
                                    stop,
                                    e.target.value,
                                  )
                                }
                                className={SELECT_CLS}
                              >
                                {days.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    Day {d.dayNumber} ({d.shortDate})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Transit to Next Stop */}
                          <div className="rounded-xl border border-[#E5E9F0] bg-white p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1B365D]">
                                <Waypoints className="h-3.5 w-3.5" />
                                <span>Transit Leg to Next Stop</span>
                              </div>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#475569]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(stop.transitToNext)}
                                  onChange={(e) =>
                                    updateStop(activeDay.id, stop.id, (s) => ({
                                      ...s,
                                      transitToNext: e.target.checked
                                        ? {
                                            mode: 'walk',
                                            duration: '10 min',
                                            label: 'Walk to next stop',
                                          }
                                        : undefined,
                                    }))
                                  }
                                  className="h-3.5 w-3.5 accent-[#1B365D]"
                                />
                                <span>Include transit connector</span>
                              </label>
                            </div>

                            {stop.transitToNext && (
                              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                                <div className="sm:col-span-3">
                                  <label className={LABEL_CLS}>Mode</label>
                                  <select
                                    value={stop.transitToNext.mode}
                                    onChange={(e) =>
                                      updateStop(
                                        activeDay.id,
                                        stop.id,
                                        (s) => ({
                                          ...s,
                                          transitToNext: s.transitToNext
                                            ? {
                                                ...s.transitToNext,
                                                mode: e.target
                                                  .value as TransitMode,
                                              }
                                            : undefined,
                                        }),
                                      )
                                    }
                                    className={SELECT_CLS}
                                  >
                                    {TRANSIT_MODES.map((m) => (
                                      <option key={m} value={m}>
                                        {TRANSIT_MODE_LABEL[m]}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="sm:col-span-3">
                                  <label className={LABEL_CLS}>Duration</label>
                                  <input
                                    type="text"
                                    value={stop.transitToNext.duration}
                                    onChange={(e) =>
                                      updateStop(
                                        activeDay.id,
                                        stop.id,
                                        (s) => ({
                                          ...s,
                                          transitToNext: s.transitToNext
                                            ? {
                                                ...s.transitToNext,
                                                duration: e.target.value,
                                              }
                                            : undefined,
                                        }),
                                      )
                                    }
                                    placeholder="25 min"
                                    className={INPUT_CLS}
                                  />
                                </div>

                                <div className="sm:col-span-6">
                                  <label className={LABEL_CLS}>
                                    Route Label
                                  </label>
                                  <input
                                    type="text"
                                    value={stop.transitToNext.label}
                                    onChange={(e) =>
                                      updateStop(
                                        activeDay.id,
                                        stop.id,
                                        (s) => ({
                                          ...s,
                                          transitToNext: s.transitToNext
                                            ? {
                                                ...s.transitToNext,
                                                label: e.target.value,
                                              }
                                            : undefined,
                                        }),
                                      )
                                    }
                                    className={INPUT_CLS}
                                  />
                                </div>

                                <div className="sm:col-span-12">
                                  <label className={LABEL_CLS}>
                                    Transit Notes (optional)
                                  </label>
                                  <input
                                    type="text"
                                    value={stop.transitToNext.notes ?? ''}
                                    onChange={(e) =>
                                      updateStop(
                                        activeDay.id,
                                        stop.id,
                                        (s) => ({
                                          ...s,
                                          transitToNext: s.transitToNext
                                            ? {
                                                ...s.transitToNext,
                                                notes:
                                                  e.target.value || undefined,
                                              }
                                            : undefined,
                                        }),
                                      )
                                    }
                                    placeholder="Platform tip, reserved car note, etc."
                                    className={INPUT_CLS}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </>
      )}

      {mapPickerTarget && (
        <MapCoordinatePickerModal
          title={mapPickerTarget.stop.title}
          initialLat={mapPickerTarget.stop.lat}
          initialLng={mapPickerTarget.stop.lng}
          onConfirm={(lat, lng) => {
            updateStop(mapPickerTarget.dayId, mapPickerTarget.stop.id, (s) => ({
              ...s,
              lat,
              lng,
            }))
            setMapPickerTarget(null)
          }}
          onClose={() => setMapPickerTarget(null)}
        />
      )}
    </div>
  )
}
