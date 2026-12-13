import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react'
import type {
  StopOperatingHours,
  VisitDayOpenStatus,
} from '../../types/itinerary'
import {
  buildOfficialHoursSearchUrl,
  getVisitDateInfo,
  resolveStopVisitDayStatus,
  VISIT_DAY_CLOSED_LABEL,
  VISIT_DAY_OPEN_LABEL,
} from '../../utils/openingHours'
import { INPUT_CLS, LABEL_CLS } from '../ui'

interface StopOperatingHoursFieldProps {
  dayNumber: number
  dayDate: string
  dayWeekday: string
  title: string
  location: string
  value: StopOperatingHours | undefined
  checking: boolean
  checkNote: string | null
  onChange: (next: StopOperatingHours | undefined) => void
  onAutoCheck: () => void
}

export function StopOperatingHoursField({
  dayNumber,
  dayDate,
  dayWeekday,
  title,
  location,
  value,
  checking,
  checkNote,
  onChange,
  onAutoCheck,
}: StopOperatingHoursFieldProps) {
  const dateInfo = getVisitDateInfo(dayDate)
  const resolved = resolveStopVisitDayStatus(
    { operatingHours: value },
    { date: dayDate, weekday: dayWeekday },
  )

  const patch = (updates: Partial<StopOperatingHours>) => {
    const merged: StopOperatingHours = {
      ...(value ?? {}),
      ...updates,
      ...(updates.closedRule !== undefined ? { seasonalWarning: undefined } : {}),
    }
    // Re-sync evaluated status when not manually overridden
    if (!merged.manualOverride) {
      const nextResolved = resolveStopVisitDayStatus(
        { operatingHours: { ...merged, status: undefined } },
        { date: dayDate, weekday: dayWeekday },
      )
      merged.status =
        nextResolved?.status ??
        (updates.closedRule !== undefined ? undefined : merged.status)
    }
    const isEmpty =
      !merged.status &&
      !merged.seasonalWarning?.trim() &&
      !merged.hoursSummary?.trim() &&
      !merged.closedRule?.trim() &&
      !merged.notes?.trim() &&
      (!merged.weekdayDescriptions || merged.weekdayDescriptions.length === 0)
    onChange(isEmpty ? undefined : merged)
  }

  const handleModeSelect = (mode: 'auto' | VisitDayOpenStatus) => {
    if (mode === 'auto') {
      const autoEval = resolveStopVisitDayStatus(
        {
          operatingHours: value
            ? { ...value, manualOverride: false, status: undefined }
            : undefined,
        },
        { date: dayDate, weekday: dayWeekday },
      )
      onChange({
        ...(value ?? {}),
        manualOverride: false,
        status: autoEval?.status,
      })
      return
    }
    onChange({
      ...(value ?? {}),
      manualOverride: true,
      status: mode,
      seasonalWarning: undefined,
      source: value?.source || 'Manual',
      verifiedAt: new Date().toISOString().slice(0, 10),
    })
  }

  const activeMode: 'auto' | VisitDayOpenStatus =
    value?.manualOverride && value.status ? value.status : 'auto'

  const searchUrl = title.trim()
    ? buildOfficialHoursSearchUrl(title, location)
    : ''

  const activeSeasonalWarning = !resolved ? value?.seasonalWarning?.trim() : undefined

  return (
    <div className="rounded-2xl border border-[#DCE2EC] bg-[#F8FAFC] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
            <CalendarClock className="h-4 w-4 shrink-0 text-[#1E7A6E]" />
            <span>Operating Hours &amp; Visit-Day Check</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#475569]">
            Day {dayNumber}:{' '}
            <strong className="font-semibold text-[#111827]">
              {dateInfo?.summaryLabel || `${dayDate} (${dayWeekday})`}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={checking || (!title.trim() && !location.trim())}
            onClick={onAutoCheck}
            className="inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-xl border border-[#1E7A6E]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#1E7A6E] shadow-2xs transition-colors hover:bg-[#1E7A6E] hover:text-white disabled:opacity-45"
          >
            {checking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{checking ? 'Checking...' : 'Check Hours'}</span>
          </button>

          {searchUrl && (
            <a
              href={searchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[2.75rem] items-center gap-1 rounded-xl border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-slate-100"
              title="Search official opening hours & closure days (営業時間・定休日)"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Research Official</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          )}
        </div>
      </div>

      {/* Live Preview Banner */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {resolved ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              style={
                resolved.status === 'open'
                  ? {
                      backgroundColor: '#ECFDF5',
                      color: '#065F46',
                      borderColor: '#A7F3D0',
                    }
                  : {
                      backgroundColor: '#FEF2F2',
                      color: '#B91C1C',
                      borderColor: '#FECACA',
                    }
              }
            >
              {resolved.status === 'open' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{resolved.label}</span>
            </span>
          ) : activeSeasonalWarning ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: '#FFFBEB',
                color: '#92400E',
                borderColor: '#FDE68A',
              }}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Seasonal check needed</span>
            </span>
          ) : (
            <span className="text-xs text-[#64748B]">
              Not checked yet — tap Check Hours or enter a rule below.
            </span>
          )}
        </div>

        {value?.websiteUrl && (
          <a
            href={value.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-[#1B365D] hover:bg-slate-100 hover:underline"
          >
            <span>Official Site</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {resolved?.reason && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{resolved.reason}</span>
        </p>
      )}

      {activeSeasonalWarning && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium leading-snug text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
          <span>{activeSeasonalWarning}</span>
        </p>
      )}

      {checkNote && checkNote !== activeSeasonalWarning && (
        <p className="mt-2 text-[11px] leading-snug text-[#64748B]">
          {checkNote}
        </p>
      )}

      {/* Mode Selector: Auto vs Force Opened vs Force Closed */}
      <div className="mt-3">
        <span className={LABEL_CLS}>Day-of-Visit Status</span>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => handleModeSelect('auto')}
            className={`min-h-[2.75rem] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeMode === 'auto'
                ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-2xs'
                : 'border-[#DCE2EC] bg-white text-[#475569] hover:bg-slate-50'
            }`}
          >
            Auto (from rule)
          </button>
          <button
            type="button"
            onClick={() => handleModeSelect('open')}
            className={`inline-flex min-h-[2.75rem] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeMode === 'open'
                ? 'border-[#047857] bg-[#047857] text-white shadow-2xs'
                : 'border-[#DCE2EC] bg-white text-[#065F46] hover:bg-emerald-50'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{VISIT_DAY_OPEN_LABEL.replace(' during day of visit', '')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSelect('closed')}
            className={`inline-flex min-h-[2.75rem] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeMode === 'closed'
                ? 'border-[#B91C1C] bg-[#B91C1C] text-white shadow-2xs'
                : 'border-[#DCE2EC] bg-white text-[#B91C1C] hover:bg-red-50'
            }`}
          >
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{VISIT_DAY_CLOSED_LABEL.replace(' during day of visit', '')}</span>
          </button>
        </div>
      </div>

      {/* Closure / Opening Rule */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="stop-dialog-closed-rule-input"
            className={LABEL_CLS}
          >
            Closure / Opening Rule
          </label>
          <input
            id="stop-dialog-closed-rule-input"
            type="text"
            value={value?.closedRule ?? ''}
            onChange={(e) =>
              patch({
                closedRule: e.target.value,
                source: value?.source || 'Manual',
                verifiedAt: new Date().toISOString().slice(0, 10),
              })
            }
            placeholder="e.g. Open daily, Closed 3rd Tue, Closed Wed (Nov-Apr)"
            className={INPUT_CLS}
          />
          <p className="mt-1 text-[10px] leading-snug text-[#64748B]">
            Supports weekdays (<code className="font-mono-code">Closed Wed</code>),
            monthly rules (<code className="font-mono-code">3rd Tue</code>,{' '}
            <code className="font-mono-code">1st &amp; 3rd Mon</code>,{' '}
            <code className="font-mono-code">第3火曜</code>), seasonal ranges (
            <code className="font-mono-code">Wed (Nov-Apr)</code>), and dates (
            <code className="font-mono-code">Dec 31-Jan 3</code>).
          </p>
        </div>

        <div>
          <label
            htmlFor="stop-dialog-hours-summary-input"
            className={LABEL_CLS}
          >
            Opening Hours
          </label>
          <input
            id="stop-dialog-hours-summary-input"
            type="text"
            value={value?.hoursSummary ?? ''}
            onChange={(e) =>
              patch({
                hoursSummary: e.target.value,
              })
            }
            placeholder="e.g. 09:30–18:00 daily"
            className={INPUT_CLS}
          />
          <p className="mt-1 text-[10px] leading-snug text-[#64748B]">
            Shown when family members tap the Open/Closed badge.
          </p>
        </div>
      </div>

      {/* Optional Notes / Sub-facility caveats */}
      <div className="mt-3">
        <label htmlFor="stop-dialog-hours-notes-input" className={LABEL_CLS}>
          Hours Notes / Caveats (Optional)
        </label>
        <input
          id="stop-dialog-hours-notes-input"
          type="text"
          value={value?.notes ?? ''}
          onChange={(e) => patch({ notes: e.target.value })}
          placeholder="e.g. Cafe closed Thu; retail shop open daily"
          className={INPUT_CLS}
        />
      </div>
    </div>
  )
}
