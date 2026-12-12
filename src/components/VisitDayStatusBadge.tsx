import { CheckCircle2, ChevronDown, Clock, ExternalLink, XCircle } from 'lucide-react'
import type { ResolvedVisitDayStatus } from '../utils/openingHours'

interface VisitDayStatusBadgeProps {
  resolved: ResolvedVisitDayStatus
  expanded?: boolean
  onToggle?: () => void
  /** Compact styling for Admin Studio cards vs rem-scaled reader typography on Main Site */
  variant?: 'main' | 'admin'
}

function hasVisitDayStatusDetails(
  resolved: ResolvedVisitDayStatus,
): boolean {
  return Boolean(
    resolved.hoursSummary ||
      resolved.dayHours ||
      resolved.closedRule ||
      resolved.notes ||
      resolved.reason ||
      resolved.websiteUrl,
  )
}

export function VisitDayStatusBadge({
  resolved,
  expanded = false,
  onToggle,
  variant = 'main',
}: VisitDayStatusBadgeProps) {
  const isOpen = resolved.status === 'open'
  const canExpand = Boolean(onToggle && hasVisitDayStatusDetails(resolved))
  const textSizeCls =
    variant === 'admin' ? 'text-[11px]' : 'text-[0.6875rem]'
  const colorStyle = isOpen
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

  const icon = isOpen ? (
    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
  ) : (
    <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
  )

  if (!canExpand) {
    return (
      <span
        className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 leading-snug font-semibold ${textSizeCls}`}
        style={colorStyle}
      >
        {icon}
        <span>{resolved.label}</span>
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onToggle?.()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation()
        }
      }}
      aria-expanded={expanded}
      aria-label={`${resolved.label} — tap to ${expanded ? 'hide' : 'view'} operating hours`}
      className={`relative inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-left leading-snug font-semibold transition-opacity before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] hover:opacity-90 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#065F46]/40 ${textSizeCls}`}
      style={colorStyle}
    >
      {icon}
      <span>{resolved.label}</span>
      <ChevronDown
        className={`h-3 w-3 shrink-0 opacity-70 transition-transform duration-150 ${
          expanded ? 'rotate-180' : ''
        }`}
        aria-hidden="true"
      />
    </button>
  )
}

export function VisitDayStatusDetails({
  resolved,
  variant = 'main',
}: {
  resolved: ResolvedVisitDayStatus
  variant?: 'main' | 'admin'
}) {
  const isOpen = resolved.status === 'open'
  const textSizeCls =
    variant === 'admin' ? 'text-[11px]' : 'text-[0.75rem]'

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`mt-2 rounded-xl border px-3 py-2 leading-relaxed ${textSizeCls} ${
        isOpen
          ? 'border-[#A7F3D0]/80 bg-[#ECFDF5]/65 text-[#064E3B]'
          : 'border-[#FECACA] bg-[#FEF2F2]/85 text-[#991B1B]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-1.5 font-semibold">
          <Clock className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
          <span>{resolved.visitDateLabel || 'Day of visit'}</span>
        </div>
        {resolved.source && (
          <span className="text-[0.65rem] font-medium opacity-75">
            Source: {resolved.source}
          </span>
        )}
      </div>

      {resolved.reason && (
        <p className="mt-1 font-semibold">{resolved.reason}</p>
      )}

      {(resolved.hoursSummary || resolved.dayHours) && (
        <p className="mt-1">
          <span className="font-semibold">Hours:</span>{' '}
          {resolved.hoursSummary || resolved.dayHours}
        </p>
      )}

      {resolved.closedRule && (
        <p className="mt-0.5">
          <span className="font-semibold">Schedule rule:</span>{' '}
          {resolved.closedRule}
        </p>
      )}

      {resolved.notes && (
        <p className="mt-0.5 opacity-90">{resolved.notes}</p>
      )}

      {resolved.websiteUrl && (
        <a
          href={resolved.websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="mt-1.5 inline-flex min-h-[2rem] items-center gap-1 font-semibold underline decoration-current/40 underline-offset-2 hover:decoration-current"
        >
          <span>Official website</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      )}
    </div>
  )
}
