import {
  ArrowRight,
  Check,
  Clock,
  Loader2,
  Pencil,
  Plane,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  lookupFlightSchedule,
  normalizeFlightNumber,
  suggestFlightsByPrefix,
  type FlightScheduleRecord,
} from '../../data/flightDirectory'
import type { DayFlight } from '../../types/itinerary'
import { INPUT_CLS } from '../ui'

interface DayFlightsEditorProps {
  dayNumber: number
  flights: DayFlight[]
  onChange: (nextFlights: DayFlight[]) => void
}

interface FlightRowProps {
  flight: DayFlight
  onUpdate: (next: DayFlight) => void
  onRemove: () => void
}

function FlightRow({ flight, onUpdate, onRemove }: FlightRowProps) {
  const [focused, setFocused] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [manualEdit, setManualEdit] = useState(false)
  const [statusNote, setStatusNote] = useState<string | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  const suggestions = focused
    ? suggestFlightsByPrefix(flight.flightNumber, 5)
    : []

  useEffect(() => {
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setFocused(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
    }
  }, [])

  const applyRecord = (rec: FlightScheduleRecord, sourceLabel?: string) => {
    onUpdate({
      ...flight,
      flightNumber: rec.flightNumber,
      airline: rec.airline,
      origin: rec.origin,
      destination: rec.destination,
      departureTime: rec.departureTime,
      arrivalTime: rec.arrivalTime,
      duration: rec.duration,
    })
    setFocused(false)
    setManualEdit(false)
    setStatusNote(sourceLabel ?? `Auto-filled · ${rec.airline}`)
  }

  const runLookup = async (rawCode: string) => {
    const trimmed = rawCode.trim()
    if (trimmed.length < 3) {
      setStatusNote(null)
      return
    }
    setLookingUp(true)
    try {
      const res = await lookupFlightSchedule(trimmed)
      if (res.record) {
        onUpdate({
          ...flight,
          flightNumber: res.record.flightNumber,
          airline: res.record.airline,
          origin: res.record.origin,
          destination: res.record.destination,
          departureTime: res.record.departureTime,
          arrivalTime: res.record.arrivalTime,
          duration: res.record.duration,
        })
        setStatusNote(
          res.source === 'airlabs'
            ? `Live schedule · ${res.record.airline}`
            : `Auto-filled · ${res.record.airline}`,
        )
        setManualEdit(false)
      } else if (res.airlineGuess) {
        onUpdate({
          ...flight,
          flightNumber: normalizeFlightNumber(trimmed) || trimmed.toUpperCase(),
          airline: res.airlineGuess,
        })
        setStatusNote(`${res.airlineGuess} — enter route & times`)
        setManualEdit(true)
      } else {
        setStatusNote('Custom flight — enter route & times')
        setManualEdit(true)
      }
    } finally {
      setLookingUp(false)
    }
  }

  const handleFlightNumberChange = (val: string) => {
    const upper = val.toUpperCase()
    onUpdate({ ...flight, flightNumber: upper })
    setFocused(true)

    // Instant auto-populate if exact match exists in schedule directory
    const norm = normalizeFlightNumber(upper)
    if (norm.length >= 3) {
      const exact = suggestFlightsByPrefix(norm, 6).find(
        (s) => s.flightNumber === norm,
      )
      if (exact) {
        applyRecord(exact, `Auto-filled · ${exact.airline}`)
      }
    }
  }

  const hasPopulatedDetails = Boolean(
    flight.origin || flight.destination || flight.departureTime || flight.arrivalTime,
  )

  return (
    <div
      ref={wrapperRef}
      className="rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] p-3"
    >
      {/* Main Row: Flight No. on left + Auto-populated Route & Timing beside it */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        {/* Flight Number Input */}
        <div className="relative w-full sm:w-40 sm:shrink-0">
          <div className="relative">
            <Plane className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#1B365D]" />
            <input
              type="text"
              value={flight.flightNumber}
              onFocus={() => setFocused(true)}
              onChange={(e) => handleFlightNumberChange(e.target.value)}
              onBlur={() => {
                // Delay slightly so dropdown click fires first
                window.setTimeout(() => {
                  if (
                    flight.flightNumber.trim().length >= 3 &&
                    !hasPopulatedDetails
                  ) {
                    void runLookup(flight.flightNumber)
                  }
                }, 160)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  setFocused(false)
                  void runLookup(flight.flightNumber)
                }
              }}
              placeholder="e.g. CX714"
              aria-label="Flight number"
              className={`${INPUT_CLS} bg-white pr-7 pl-8 font-mono-code font-bold tracking-wide uppercase`}
            />
            {lookingUp && (
              <Loader2 className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#1B365D]" />
            )}
          </div>

          {/* Flight Suggestions Dropdown */}
          {focused && suggestions.length > 0 && (
            <div className="absolute right-0 left-0 z-30 mt-1 max-h-52 min-w-[240px] overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1 shadow-xl">
              {suggestions.map((rec) => (
                <button
                  key={rec.flightNumber}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    applyRecord(rec)
                  }}
                  onClick={() => applyRecord(rec)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[#1B365D]/8"
                >
                  <div>
                    <span className="font-mono-code font-bold text-[#1B365D]">
                      {rec.flightNumber}
                    </span>
                    <span className="ml-2 font-semibold text-[#111827]">
                      {rec.origin} → {rec.destination}
                    </span>
                  </div>
                  <span className="font-mono-code text-[11px] text-[#64748B]">
                    {rec.departureTime}–{rec.arrivalTime}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Auto-Populated Route & Timing Pill Right Beside Flight No. */}
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-[#E5E9F0] bg-white px-3 py-2">
          {hasPopulatedDetails ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1.5 font-mono-code text-xs font-extrabold text-[#111827]">
                <span>{flight.origin || '---'}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#C85A32]" />
                <span>{flight.destination || '---'}</span>
              </div>
              {(flight.departureTime || flight.arrivalTime) && (
                <div className="flex items-center gap-1 font-mono-code text-xs font-semibold text-[#1B365D]">
                  <Clock className="h-3 w-3 text-[#64748B]" />
                  <span>
                    {flight.departureTime || '--:--'} –{' '}
                    {flight.arrivalTime || '--:--'}
                  </span>
                </div>
              )}
              {flight.duration && (
                <span className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#475569]">
                  {flight.duration}
                </span>
              )}
              {flight.airline && (
                <span className="truncate text-[11px] text-[#64748B]">
                  {flight.airline}
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs text-[#94A3B8]">
              {statusNote ||
                'Enter flight no. (e.g. CX714, CX548, SQ632, NH61) to auto-fill route & time'}
            </span>
          )}

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setManualEdit((v) => !v)}
              className={`rounded-lg p-1.5 transition-colors ${
                manualEdit
                  ? 'bg-[#1B365D] text-white'
                  : 'text-[#64748B] hover:bg-slate-100 hover:text-[#111827]'
              }`}
              title={manualEdit ? 'Done editing flight details' : 'Edit route & timing'}
              aria-label="Edit flight route and timing"
            >
              {manualEdit ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Pencil className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600"
              title="Remove flight"
              aria-label="Remove flight"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Inline Manual Override Row (shown if user clicks Edit or enters an unlisted flight) */}
      {manualEdit && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#E5E9F0] pt-2.5 sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-[#64748B] uppercase">
              From (IATA)
            </label>
            <input
              type="text"
              value={flight.origin}
              onChange={(e) =>
                onUpdate({ ...flight, origin: e.target.value.toUpperCase() })
              }
              placeholder="SIN"
              className={`${INPUT_CLS} bg-white font-mono-code uppercase`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-[#64748B] uppercase">
              To (IATA)
            </label>
            <input
              type="text"
              value={flight.destination}
              onChange={(e) =>
                onUpdate({
                  ...flight,
                  destination: e.target.value.toUpperCase(),
                })
              }
              placeholder="HKG"
              className={`${INPUT_CLS} bg-white font-mono-code uppercase`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-[#64748B] uppercase">
              Depart
            </label>
            <input
              type="text"
              value={flight.departureTime}
              onChange={(e) =>
                onUpdate({ ...flight, departureTime: e.target.value })
              }
              placeholder="01:25"
              className={`${INPUT_CLS} bg-white font-mono-code`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-[#64748B] uppercase">
              Arrive
            </label>
            <input
              type="text"
              value={flight.arrivalTime}
              onChange={(e) =>
                onUpdate({ ...flight, arrivalTime: e.target.value })
              }
              placeholder="05:20"
              className={`${INPUT_CLS} bg-white font-mono-code`}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="mb-1 block text-[10px] font-semibold text-[#64748B] uppercase">
              Duration
            </label>
            <input
              type="text"
              value={flight.duration ?? ''}
              onChange={(e) =>
                onUpdate({ ...flight, duration: e.target.value })
              }
              placeholder="3h 55m"
              className={`${INPUT_CLS} bg-white font-mono-code`}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export function DayFlightsEditor({
  dayNumber,
  flights,
  onChange,
}: DayFlightsEditorProps) {
  const handleAddFlight = () => {
    const next: DayFlight = {
      id: `df-${Date.now()}`,
      flightNumber: '',
      origin: '',
      destination: '',
      departureTime: '',
      arrivalTime: '',
      duration: '',
    }
    onChange([...flights, next])
  }

  return (
    <div className="mt-4 border-t border-[#F1F5F9] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Plane className="h-4 w-4 text-[#1B365D]" />
          <div>
            <div className="text-xs font-bold text-[#111827]">
              Flights on Day {dayNumber}
              {flights.length > 0 && (
                <span className="ml-1.5 rounded-full bg-[#1B365D]/10 px-2 py-0.5 font-mono-code text-[10px] font-semibold text-[#1B365D]">
                  {flights.length}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#64748B]">
              Enter a flight number to auto-populate route & schedule beside it.
            </p>
          </div>
        </div>

        <button
          id={`add-day-flight-btn-${dayNumber}`}
          type="button"
          onClick={handleAddFlight}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#142947]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Flight</span>
        </button>
      </div>

      {flights.length > 0 && (
        <div className="mt-3 space-y-2.5">
          {flights.map((flight) => (
            <FlightRow
              key={flight.id}
              flight={flight}
              onUpdate={(updated) =>
                onChange(
                  flights.map((f) => (f.id === flight.id ? updated : f)),
                )
              }
              onRemove={() =>
                onChange(flights.filter((f) => f.id !== flight.id))
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
