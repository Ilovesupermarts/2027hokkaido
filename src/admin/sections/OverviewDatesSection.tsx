import {
  ArrowRight,
  CalendarClock,
  CalendarRange,
  PhoneCall,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ItineraryBundle } from '../../types/itinerary'
import {
  addDaysToIso,
  buildDateRangesFromDays,
  formatIsoDate,
  parseDisplayDateToIso,
  shiftAllDayDates,
} from '../../utils/dates'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface OverviewDatesSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
}

export function OverviewDatesSection({
  bundle,
  onChange,
}: OverviewDatesSectionProps) {
  const { tripMetadata, days } = bundle

  const currentStartIso = useMemo(() => {
    const firstDate = days[0]?.date ?? ''
    return parseDisplayDateToIso(firstDate) || '2027-02-06'
  }, [days])

  const [draftStartIso, setDraftStartIso] = useState<string | null>(null)
  const [prevStartIso, setPrevStartIso] = useState<string>(currentStartIso)
  if (prevStartIso !== currentStartIso) {
    setPrevStartIso(currentStartIso)
    setDraftStartIso(null)
  }
  const newStartIso = draftStartIso ?? currentStartIso
  const [syncFlights, setSyncFlights] = useState(true)
  const [shiftBanner, setShiftBanner] = useState<string | null>(null)

  const previewRange = useMemo(() => {
    if (!newStartIso || days.length === 0) return null
    const shifted = shiftAllDayDates(days, newStartIso)
    return {
      ...buildDateRangesFromDays(shifted),
      firstDay: shifted[0],
      lastDay: shifted[shifted.length - 1],
    }
  }, [days, newStartIso])

  const handleShiftAllDates = () => {
    if (!newStartIso || days.length === 0) return
    onChange((prev) => {
      const nextDays = shiftAllDayDates(prev.days, newStartIso)
      const { dateRange, shortDateRange } = buildDateRangesFromDays(nextDays)

      const firstFmt = formatIsoDate(newStartIso)
      const lastIso = addDaysToIso(newStartIso, Math.max(0, nextDays.length - 1))
      const lastFmt = lastIso ? formatIsoDate(lastIso) : null

      const nextFlights = syncFlights
        ? prev.flights.map((flight) => {
            if (flight.direction === 'Outbound' && firstFmt) {
              return { ...flight, date: firstFmt.flightDate }
            }
            if (flight.direction === 'Return' && lastFmt) {
              return { ...flight, date: lastFmt.flightDate }
            }
            return flight
          })
        : prev.flights

      return {
        ...prev,
        tripMetadata: {
          ...prev.tripMetadata,
          dateRange,
          shortDateRange,
        },
        days: nextDays,
        flights: nextFlights,
      }
    })
    setShiftBanner(
      `Shifted all ${days.length} days starting from ${formatIsoDate(newStartIso)?.date ?? newStartIso}. Click "Update Main Site" to apply.`,
    )
  }

  const updateMeta = <K extends keyof ItineraryBundle['tripMetadata']>(
    field: K,
    value: ItineraryBundle['tripMetadata'][K],
  ) => {
    onChange((prev) => ({
      ...prev,
      tripMetadata: {
        ...prev.tripMetadata,
        [field]: value,
      },
    }))
  }

  const handleAutoCircuit = () => {
    const regions: string[] = []
    for (const day of days) {
      const r = day.region.trim()
      if (r && regions[regions.length - 1] !== r) regions.push(r)
    }
    updateMeta('circuitRoute', regions.join(' → '))
  }

  const handleAutoDateRange = () => {
    const { dateRange, shortDateRange } = buildDateRangesFromDays(days)
    onChange((prev) => ({
      ...prev,
      tripMetadata: {
        ...prev.tripMetadata,
        dateRange,
        shortDateRange,
      },
    }))
  }

  const updateEmergency = (
    idx: number,
    field: 'label' | 'number' | 'note',
    value: string,
  ) => {
    onChange((prev) => ({
      ...prev,
      tripMetadata: {
        ...prev.tripMetadata,
        emergencyContacts: prev.tripMetadata.emergencyContacts.map((c, i) =>
          i === idx ? { ...c, [field]: value } : c,
        ),
      },
    }))
  }

  const addEmergency = () => {
    onChange((prev) => ({
      ...prev,
      tripMetadata: {
        ...prev.tripMetadata,
        emergencyContacts: [
          ...prev.tripMetadata.emergencyContacts,
          { label: 'New Contact', number: '', note: '' },
        ],
      },
    }))
  }

  const removeEmergency = (idx: number) => {
    onChange((prev) => ({
      ...prev,
      tripMetadata: {
        ...prev.tripMetadata,
        emergencyContacts: prev.tripMetadata.emergencyContacts.filter(
          (_, i) => i !== idx,
        ),
      },
    }))
  }

  return (
    <div className="space-y-6">
      {/* Smart Trip Date Shifter */}
      <section className="overflow-hidden rounded-2xl border border-[#1B365D]/15 bg-white shadow-2xs">
        <div className="border-b border-[#E5E9F0] bg-[#1B365D] px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <CalendarRange className="h-4.5 w-4.5 text-sky-200" />
            <h2 className="text-sm font-bold tracking-tight">
              Quick Trip Date Shifter
            </h2>
          </div>
          <p className="mt-1 text-xs text-white/80">
            Change your Day 1 start date to automatically recalculate every
            day’s date, weekday, header date badge, and flight dates in one
            click.
          </p>
        </div>

        <div className="p-5">
          <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="trip-start-date-picker" className={LABEL_CLS}>
                Trip Start Date (Day 1)
              </label>
              <input
                id="trip-start-date-picker"
                type="date"
                value={newStartIso}
                onChange={(e) => {
                  setDraftStartIso(e.target.value)
                  setShiftBanner(null)
                }}
                className={`${INPUT_CLS} font-mono-code font-semibold`}
              />
            </div>

            <div className="md:col-span-5">
              <div className={LABEL_CLS}>Resulting Schedule Preview</div>
              <div className="flex min-h-[34px] items-center gap-2 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] px-3 py-1.5 text-xs text-[#334155]">
                {previewRange ? (
                  <>
                    <span className="font-mono-code font-bold text-[#1B365D]">
                      {previewRange.dateRange}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-[11px] text-[#64748B]">
                      {previewRange.firstDay.weekday}
                      <ArrowRight className="mx-1 inline h-3 w-3" />
                      {previewRange.lastDay.weekday} ({days.length} days)
                    </span>
                  </>
                ) : (
                  <span className="text-[#94A3B8]">
                    Select a valid start date
                  </span>
                )}
              </div>
            </div>

            <div className="md:col-span-3">
              <button
                id="apply-shift-dates-btn"
                type="button"
                onClick={handleShiftAllDates}
                disabled={!newStartIso || days.length === 0}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#142947] disabled:opacity-50"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Shift All {days.length} Days</span>
              </button>
            </div>
          </div>

          <label className="mt-3.5 inline-flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
            <input
              type="checkbox"
              checked={syncFlights}
              onChange={(e) => setSyncFlights(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-[#1B365D]"
            />
            <span>
              Also update Outbound & Return flight/train dates to match Day 1
              and Day {days.length}
            </span>
          </label>

          {shiftBanner && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-800">
              {shiftBanner}
            </div>
          )}
        </div>
      </section>

      {/* Core Trip Metadata */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              Trip Overview & Header Details
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Controls the site title, date badges, Trip Info Hub banner, and
              currency conversion rate.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAutoDateRange}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE2EC] bg-[#FAFBFD] px-2.5 py-1.5 text-[11px] font-semibold text-[#1B365D] transition-colors hover:bg-slate-100"
          >
            <Sparkles className="h-3 w-3" />
            <span>Sync Ranges from Days</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="meta-title" className={LABEL_CLS}>
              Trip Title
            </label>
            <input
              id="meta-title"
              type="text"
              value={tripMetadata.title}
              onChange={(e) => updateMeta('title', e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label htmlFor="meta-subtitle" className={LABEL_CLS}>
              Subtitle
            </label>
            <input
              id="meta-subtitle"
              type="text"
              value={tripMetadata.subtitle}
              onChange={(e) => updateMeta('subtitle', e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label htmlFor="meta-date-range" className={LABEL_CLS}>
              Full Date Range (Hero Banner)
            </label>
            <input
              id="meta-date-range"
              type="text"
              value={tripMetadata.dateRange}
              onChange={(e) => updateMeta('dateRange', e.target.value)}
              placeholder="Feb 6 – Feb 13, 2027"
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label htmlFor="meta-short-date" className={LABEL_CLS}>
              Compact Header Badge
            </label>
            <input
              id="meta-short-date"
              type="text"
              value={tripMetadata.shortDateRange ?? ''}
              onChange={(e) => updateMeta('shortDateRange', e.target.value)}
              placeholder="Feb 6–13"
              className={`${INPUT_CLS} font-mono-code`}
            />
          </div>

          <div>
            <label htmlFor="meta-travelers" className={LABEL_CLS}>
              Travelers
            </label>
            <input
              id="meta-travelers"
              type="text"
              value={tripMetadata.travelers}
              onChange={(e) => updateMeta('travelers', e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label htmlFor="meta-season" className={LABEL_CLS}>
              Climate & Season
            </label>
            <input
              id="meta-season"
              type="text"
              value={tripMetadata.season}
              onChange={(e) => updateMeta('season', e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="meta-circuit"
                className="text-[11px] font-semibold tracking-wide text-[#475569] uppercase"
              >
                Circuit Route Summary
              </label>
              <button
                type="button"
                onClick={handleAutoCircuit}
                className="text-[11px] font-semibold text-[#1B365D] hover:underline"
              >
                Auto-build from day regions
              </button>
            </div>
            <input
              id="meta-circuit"
              type="text"
              value={tripMetadata.circuitRoute ?? ''}
              onChange={(e) => updateMeta('circuitRoute', e.target.value)}
              placeholder="Sapporo → Otaru → Furano → Noboribetsu → Hakodate"
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label htmlFor="meta-jpy-rate" className={LABEL_CLS}>
              Exchange Rate (JPY per $1 USD)
            </label>
            <input
              id="meta-jpy-rate"
              type="number"
              min={1}
              step={1}
              value={tripMetadata.jpyPerUsd}
              onChange={(e) =>
                updateMeta('jpyPerUsd', Math.max(1, Number(e.target.value) || 150))
              }
              className={`${INPUT_CLS} font-mono-code`}
            />
          </div>

          <div>
            <label htmlFor="meta-currency-note" className={LABEL_CLS}>
              Currency Note
            </label>
            <input
              id="meta-currency-note"
              type="text"
              value={tripMetadata.currencyNote}
              onChange={(e) => updateMeta('currencyNote', e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </div>
      </section>

      {/* Emergency & Support Contacts */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3.5">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4.5 w-4.5 text-[#C85A32]" />
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Emergency & Support Contacts
              </h2>
              <p className="text-xs text-[#64748B]">
                Tap-to-call numbers displayed in the Trip Info Hub.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addEmergency}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Contact</span>
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {tripMetadata.emergencyContacts.map((contact, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 items-end gap-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-3.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-4">
                <label className={LABEL_CLS}>Label</label>
                <input
                  type="text"
                  value={contact.label}
                  onChange={(e) => updateEmergency(idx, 'label', e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-3">
                <label className={LABEL_CLS}>Phone Number</label>
                <input
                  type="text"
                  value={contact.number}
                  onChange={(e) => updateEmergency(idx, 'number', e.target.value)}
                  className={`${INPUT_CLS} font-mono-code`}
                />
              </div>
              <div className="sm:col-span-4">
                <label className={LABEL_CLS}>Note</label>
                <input
                  type="text"
                  value={contact.note}
                  onChange={(e) => updateEmergency(idx, 'note', e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => removeEmergency(idx)}
                  className="rounded-lg p-2 text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600"
                  aria-label={`Remove ${contact.label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
