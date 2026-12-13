import { Bookmark, ExternalLink, MapPin, Tag } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { getStopPurpose } from '../data/purposes'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'
import type { ItineraryStop, OptionalVisit } from '../types/itinerary'
import {
  getOptionalVisitCityLabel,
  getOptionalVisitLocationLabel,
  hasOptionalVisitCoords,
  optionalVisitToVirtualStop,
  type OptionalVisitGroup,
  type OptionalVisitGroupBy,
} from '../utils/optionalVisits'
import { buildGoogleMapsPlaceUrl } from '../utils/routing'
import { isRichTextEmpty } from '../utils/sanitizeHtml'
import { formatNoOrphans, formatRichTextForDisplay } from '../utils/typography'
import type { LightboxPhoto, LightboxVariant } from './PhotoLightbox'
import { StopHeaderPhoto } from './StopHeaderPhoto'

interface OptionalVisitsPanelProps {
  visits: OptionalVisit[]
  groups: OptionalVisitGroup[]
  groupBy: OptionalVisitGroupBy
  activeGroupKey: string // 'all' or group.key
  onChangeGroupBy: (next: OptionalVisitGroupBy) => void
  onChangeActiveGroupKey: (nextKey: string) => void
  selectedStopId: string | null
  hoveredStopId: string | null
  selectionSource: 'timeline' | 'map'
  pinNumberMap: Record<string, number>
  pinColorMap: Record<string, string>
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
  onSelectStop: (stop: ItineraryStop) => void
  onLocateStopOnMap?: (stop: ItineraryStop) => void
  onHoverStop: (stopId: string | null) => void
  onOpenPhotoLightbox?: (
    photos: LightboxPhoto[],
    index: number,
    title?: string,
    options?: { variant?: LightboxVariant },
  ) => void
  scrollLocked?: boolean
}

export function OptionalVisitsPanel({
  visits,
  groups,
  groupBy,
  activeGroupKey,
  onChangeGroupBy,
  onChangeActiveGroupKey,
  selectedStopId,
  hoveredStopId,
  selectionSource,
  pinNumberMap,
  pinColorMap,
  activePalette,
  scrollBridge,
  onSelectStop,
  onLocateStopOnMap,
  onHoverStop,
  onOpenPhotoLightbox,
  scrollLocked = false,
}: OptionalVisitsPanelProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const { tokens } = activePalette

  const groupAccentColors = useMemo(
    () => [
      tokens.tertiaryDeep,
      tokens.primaryDeep,
      tokens.secondaryDeep,
      tokens.botanicalDeep,
      tokens.accent5,
    ],
    [
      tokens.accent5,
      tokens.botanicalDeep,
      tokens.primaryDeep,
      tokens.secondaryDeep,
      tokens.tertiaryDeep,
    ],
  )

  const visibleGroups = useMemo(() => {
    if (activeGroupKey === 'all') return groups
    const matched = groups.filter((g) => g.key === activeGroupKey)
    return matched.length > 0 ? matched : groups
  }, [groups, activeGroupKey])

  useEffect(() => {
    if (!selectedStopId || selectionSource === 'timeline') return
    const el = cardRefs.current[selectedStopId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [selectedStopId, selectionSource])

  return (
    <div
      ref={scrollContainerRef}
      onScroll={(e) => {
        if (scrollLocked) return
        const el = e.currentTarget
        scrollBridge.notifyScroll(el.scrollTop, el.scrollHeight, el.clientHeight)
      }}
      className={`thin-scrollbar flex-1 px-3 py-3 sm:px-5 sm:py-5 ${
        scrollLocked ? 'overflow-y-hidden touch-pan-y' : 'overflow-y-auto'
      }`}
    >
      <div className="space-y-5 pb-10 sm:space-y-6 sm:pb-12">
        {/* Header Card with Sort & Filter Controls */}
        <section
          aria-labelledby="optional-visits-panel-heading"
          className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-5"
          style={{
            backgroundImage: `radial-gradient(circle at 100% 0%, ${tokens.tertiary}18 0%, transparent 56%)`,
          }}
        >
          {/* Sanzo Wada top accent bar */}
          <div
            className="absolute inset-x-0 top-0 flex h-[3px]"
            aria-hidden="true"
          >
            <div
              className="w-[54%]"
              style={{ backgroundColor: tokens.tertiaryDeep }}
            />
            <div
              className="w-[26%]"
              style={{ backgroundColor: tokens.primary }}
            />
            <div
              className="w-[20%]"
              style={{ backgroundColor: tokens.secondary }}
            />
          </div>

          <div className="pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-code text-[0.6875rem] font-bold tracking-wide text-white shadow-2xs"
                style={{ backgroundColor: tokens.tertiaryDeep }}
              >
                <Bookmark className="h-3 w-3" />
                <span>OPTIONAL VISITS</span>
              </span>
              <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                {visits.length} {visits.length === 1 ? 'Place' : 'Places'}
              </span>
            </div>

            <h2
              id="optional-visits-panel-heading"
              className="font-editorial mt-2 text-lg font-bold text-balance text-[var(--wada-ink)] sm:text-[1.375rem]"
            >
              Optional Visits
            </h2>

            <p className="mt-1 text-xs leading-relaxed text-[var(--wada-ink-muted)]">
              Dining, shopping, and extra spots to keep in mind outside the main
              itinerary. Sort by purpose or city/town.
            </p>

            {/* Sort / Group By Segmented Control (Phone Portrait First: 44px tall) */}
            {visits.length > 0 && (
              <div className="mt-3.5 space-y-2.5">
                <div
                  role="radiogroup"
                  aria-label="Sort optional visits by"
                  className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--wada-border)] bg-black/[0.03] p-1"
                >
                  <button
                    id="optional-sort-purpose-btn"
                    type="button"
                    role="radio"
                    aria-checked={groupBy === 'purpose'}
                    onClick={() => onChangeGroupBy('purpose')}
                    className={`flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all active:scale-[0.98] ${
                      groupBy === 'purpose'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink-soft)] hover:bg-white/75 hover:text-[var(--wada-ink)]'
                    }`}
                    style={
                      groupBy === 'purpose'
                        ? { backgroundColor: tokens.tertiaryDeep }
                        : undefined
                    }
                  >
                    <Tag className="h-3.5 w-3.5 shrink-0" />
                    <span>By Purpose</span>
                  </button>

                  <button
                    id="optional-sort-location-btn"
                    type="button"
                    role="radio"
                    aria-checked={groupBy === 'location'}
                    onClick={() => onChangeGroupBy('location')}
                    className={`flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all active:scale-[0.98] ${
                      groupBy === 'location'
                        ? 'text-white shadow-xs'
                        : 'text-[var(--wada-ink-soft)] hover:bg-white/75 hover:text-[var(--wada-ink)]'
                    }`}
                    style={
                      groupBy === 'location'
                        ? { backgroundColor: tokens.tertiaryDeep }
                        : undefined
                    }
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>By City / Town</span>
                  </button>
                </div>

                {/* Group Filter Chips */}
                {groups.length > 1 && (
                  <div
                    data-no-day-swipe="true"
                    role="group"
                    aria-label={
                      groupBy === 'purpose'
                        ? 'Filter by purpose'
                        : 'Filter by city or town'
                    }
                    className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => onChangeActiveGroupKey('all')}
                      aria-pressed={activeGroupKey === 'all'}
                      className={`inline-flex min-h-[2.25rem] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors active:scale-[0.98] ${
                        activeGroupKey === 'all'
                          ? 'border-transparent text-white shadow-2xs'
                          : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white'
                      }`}
                      style={
                        activeGroupKey === 'all'
                          ? { backgroundColor: tokens.ink }
                          : undefined
                      }
                    >
                      <span>All</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                          activeGroupKey === 'all'
                            ? 'bg-white/20 text-white'
                            : 'bg-black/6 text-[var(--wada-ink-muted)]'
                        }`}
                      >
                        {visits.length}
                      </span>
                    </button>

                    {groups.map((group, idx) => {
                      const isSelected = activeGroupKey === group.key
                      const GroupIcon = group.purposeOption?.icon
                      const accent =
                        group.purposeOption?.textColor ??
                        groupAccentColors[idx % groupAccentColors.length]

                      return (
                        <button
                          key={group.key}
                          type="button"
                          onClick={() =>
                            onChangeActiveGroupKey(isSelected ? 'all' : group.key)
                          }
                          aria-pressed={isSelected}
                          className={`inline-flex min-h-[2.25rem] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors active:scale-[0.98] ${
                            isSelected
                              ? 'border-transparent text-white shadow-2xs'
                              : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white'
                          }`}
                          style={
                            isSelected
                              ? { backgroundColor: accent }
                              : undefined
                          }
                        >
                          {GroupIcon ? (
                            <GroupIcon
                              className="h-3.5 w-3.5 shrink-0"
                              style={{
                                color: isSelected ? '#FFFFFF' : accent,
                              }}
                            />
                          ) : (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: isSelected
                                  ? '#FFFFFF'
                                  : accent,
                              }}
                              aria-hidden="true"
                            />
                          )}
                          <span>{group.label}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-black/6 text-[var(--wada-ink-muted)]'
                            }`}
                          >
                            {group.items.length}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Empty State or Grouped Sections */}
        {visits.length === 0 ? (
          <div className="washi-card rounded-2xl border p-5 sm:p-6">
            <div className="rounded-xl border border-dashed border-[var(--wada-border-strong)] bg-[var(--wada-surface-subtle)] px-4 py-8 text-center">
              <div
                className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border"
                style={{
                  backgroundColor: `${tokens.tertiary}18`,
                  borderColor: `${tokens.tertiary}35`,
                  color: tokens.tertiaryDeep,
                }}
              >
                <Bookmark className="h-5 w-5" />
              </div>
              <p className="font-editorial mt-3 text-base font-bold text-[var(--wada-ink)]">
                No optional visits saved yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--wada-ink-muted)]">
                Open Admin Studio → Optional Visits to add restaurants, shops,
                or backup spots you want to keep in mind.
              </p>
            </div>
          </div>
        ) : (
          visibleGroups.map((group, groupIdx) => {
            const originalIdx = groups.findIndex((g) => g.key === group.key)
            const paletteAccent =
              groupAccentColors[
                (originalIdx >= 0 ? originalIdx : groupIdx) %
                  groupAccentColors.length
              ]
            const groupColor = group.purposeOption?.textColor ?? paletteAccent
            const GroupIcon =
              groupBy === 'purpose'
                ? (group.purposeOption?.icon ?? Tag)
                : MapPin

            return (
              <section
                key={group.key}
                aria-labelledby={`optional-group-heading-${group.key}`}
                className="space-y-3"
              >
                {/* Purpose / Location Group Header */}
                <div
                  className="washi-card relative overflow-hidden rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3"
                  style={{
                    backgroundImage: `radial-gradient(circle at 100% 0%, ${groupColor}14 0%, transparent 60%)`,
                  }}
                >
                  <div
                    className="absolute inset-y-0 left-0 w-1"
                    style={{ backgroundColor: groupColor }}
                    aria-hidden="true"
                  />
                  <div className="flex items-center justify-between gap-2 pl-1.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-2xs"
                        style={{ backgroundColor: groupColor }}
                        aria-hidden="true"
                      >
                        <GroupIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[0.625rem] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                          {groupBy === 'purpose'
                            ? group.subtitle || 'Purpose'
                            : 'City / Town'}
                        </div>
                        <h3
                          id={`optional-group-heading-${group.key}`}
                          className="font-editorial truncate text-base font-bold text-[var(--wada-ink)] sm:text-[1.125rem]"
                        >
                          {formatNoOrphans(group.label, { mode: 'title' })}
                        </h3>
                      </div>
                    </div>

                    <span
                      className="shrink-0 rounded-full border px-2.5 py-0.5 font-mono-code text-[0.6875rem] font-bold"
                      style={{
                        backgroundColor: `${groupColor}12`,
                        borderColor: `${groupColor}28`,
                        color: groupColor,
                      }}
                    >
                      {group.items.length}{' '}
                      {group.items.length === 1 ? 'place' : 'places'}
                    </span>
                  </div>
                </div>

                {/* Places under this header */}
                <div className="space-y-3">
                  {group.items.map((visit) => {
                    const virtualStop = optionalVisitToVirtualStop(visit)
                    const hasCoords = hasOptionalVisitCoords(visit)
                    const isSelected = selectedStopId === visit.id
                    const isHovered = hoveredStopId === visit.id
                    const pinNumber = pinNumberMap[visit.id]
                    const pinColor = pinColorMap[visit.id] ?? groupColor
                    const locLabel = getOptionalVisitLocationLabel(visit)
                    const cityLabel = getOptionalVisitCityLabel(visit)
                    const purposeMeta = getStopPurpose(visit.purpose)
                    const PurposeIcon = purposeMeta?.icon

                    return (
                      <div
                        key={visit.id}
                        ref={(el) => {
                          cardRefs.current[visit.id] = el
                        }}
                        id={`optional-visit-card-${visit.id}`}
                        role={hasCoords ? 'button' : undefined}
                        tabIndex={hasCoords ? 0 : undefined}
                        onClick={
                          hasCoords
                            ? () => onSelectStop(virtualStop)
                            : undefined
                        }
                        onKeyDown={
                          hasCoords
                            ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  onSelectStop(virtualStop)
                                }
                              }
                            : undefined
                        }
                        onMouseEnter={
                          hasCoords ? () => onHoverStop(visit.id) : undefined
                        }
                        onMouseLeave={
                          hasCoords ? () => onHoverStop(null) : undefined
                        }
                        className={`washi-card group relative overflow-hidden rounded-2xl border p-3.5 transition-all duration-200 focus:outline-none sm:p-4 ${
                          hasCoords ? 'cursor-pointer' : ''
                        } ${
                          isSelected
                            ? 'bg-white/95 shadow-md'
                            : isHovered
                              ? '-translate-y-[1px] bg-white/92 shadow-sm'
                              : ''
                        }`}
                        style={
                          isSelected
                            ? {
                                borderColor: pinColor,
                                boxShadow: `0 0 0 1px ${pinColor}30, 0 12px 26px -12px ${pinColor}45`,
                              }
                            : undefined
                        }
                      >
                        {/* Left pigment spine */}
                        <span
                          className="absolute inset-y-3 left-0 w-[3px] rounded-r-full transition-all duration-200"
                          style={{
                            backgroundColor: pinColor,
                            opacity: isSelected ? 1 : isHovered ? 0.8 : 0.35,
                          }}
                          aria-hidden="true"
                        />

                        <div className="min-w-0 pl-1.5">
                          {/* Pin / Bookmark + Title */}
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-bold text-white shadow-xs ring-2 ring-[#FFFDF9] transition-transform sm:h-8 sm:w-8 ${
                                isSelected || isHovered ? 'scale-110' : ''
                              }`}
                              style={{
                                backgroundColor: pinColor,
                                boxShadow: isSelected
                                  ? `0 0 0 3px ${pinColor}28`
                                  : undefined,
                              }}
                              aria-label={
                                pinNumber
                                  ? `Optional visit ${pinNumber}`
                                  : 'Optional visit'
                              }
                            >
                              {pinNumber ?? <Bookmark className="h-3.5 w-3.5" />}
                            </span>

                            <h4 className="min-w-0 flex-1 text-[0.9375rem] leading-snug font-bold text-balance text-[var(--wada-ink)]">
                              {formatNoOrphans(visit.title, { mode: 'title' })}
                            </h4>
                          </div>

                          {/* Location address */}
                          {locLabel && (
                            <div className="mt-1.5 flex items-start gap-1 text-xs text-[var(--wada-ink-muted)]">
                              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                              <span className="min-w-0 break-words text-pretty">
                                {formatNoOrphans(locLabel, { mode: 'body' })}
                              </span>
                            </div>
                          )}

                          {/* Header Image Carousel */}
                          <StopHeaderPhoto
                            stop={virtualStop}
                            accentColor={pinColor}
                            onOpenPhotoLightbox={onOpenPhotoLightbox}
                          />

                          {/* Description */}
                          {!isRichTextEmpty(visit.summary) && (
                            <div
                              className="overview-richtext stop-richtext mt-2"
                              onClick={(e) => {
                                if ((e.target as HTMLElement).closest('a')) {
                                  e.stopPropagation()
                                }
                              }}
                              dangerouslySetInnerHTML={{
                                __html: formatRichTextForDisplay(visit.summary),
                              }}
                            />
                          )}

                          {/* Footer: Purpose & City badges on left, Pin & Maps actions on right */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wada-border)] pt-2.5">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              {purposeMeta && PurposeIcon && (
                                <span
                                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold"
                                  style={{
                                    backgroundColor: purposeMeta.bgColor,
                                    color: purposeMeta.textColor,
                                    borderColor: purposeMeta.borderColor,
                                  }}
                                >
                                  <PurposeIcon className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {purposeMeta.label}
                                  </span>
                                </span>
                              )}

                              {cityLabel && (
                                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--wada-border-strong)] bg-[var(--wada-surface)] px-2.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--wada-ink-soft)]">
                                  <MapPin className="h-3 w-3 shrink-0 opacity-75" />
                                  <span className="truncate">{cityLabel}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {hasCoords && onLocateStopOnMap && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onLocateStopOnMap(virtualStop)
                                  }}
                                  className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors lg:hidden"
                                  style={{
                                    backgroundColor: `${pinColor}16`,
                                    color: pinColor,
                                  }}
                                  title="View pin on map"
                                >
                                  <MapPin className="h-3 w-3" />
                                  <span>Pin</span>
                                </button>
                              )}

                              <a
                                href={buildGoogleMapsPlaceUrl(virtualStop)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex min-h-[2.25rem] items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors hover:bg-black/5"
                                style={{ color: tokens.secondaryDeep }}
                              >
                                <span>Maps</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })
        )}
      </div>
    </div>
  )
}
