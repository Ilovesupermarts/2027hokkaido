import {
  Bookmark,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import { getStopPurpose } from '../../data/purposes'
import type {
  ItineraryBundle,
  OptionalVisit,
  StopPhoto,
} from '../../types/itinerary'
import { parseGoogleMapsUrlOrCoords } from '../../utils/googleMaps'
import {
  extractTripCities,
  getOptionalVisitCityLabel,
  getOptionalVisitLocationLabel,
  groupOptionalVisits,
  inferCityFromPlace,
  optionalVisitToVirtualStop,
  type OptionalVisitGroupBy,
} from '../../utils/optionalVisits'
import { buildGoogleMapsPlaceUrl } from '../../utils/routing'
import { isRichTextEmpty, sanitizeRichTextHtml } from '../../utils/sanitizeHtml'
import {
  buildStopPhotoFields,
  getOptionalVisitPhotos,
  resolveStopImageUrl,
} from '../../utils/stopImages'
import {
  formatNoOrphans,
  formatRichTextForDisplay,
} from '../../utils/typography'
import { CityAutocomplete } from '../components/CityAutocomplete'
import {
  LocationAutocomplete,
  type LocationSuggestion,
} from '../components/LocationAutocomplete'
import { PurposeDropdown } from '../components/PurposeDropdown'
import { RichTextEditor } from '../components/RichTextEditor'
import { StopPhotoPicker } from '../components/StopPhotoPicker'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface OptionalVisitsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  onOpenPublish?: () => void
}

interface OptionalVisitDialogState {
  mode: 'add' | 'edit'
  visitId?: string
  title: string
  japaneseName?: string
  location: string
  city: string
  cityManuallyEdited: boolean
  purpose: string
  lat: number | null
  lng: number | null
  googlePlaceId?: string
  neighborhood: string
  headerPhotos: StopPhoto[]
  description: string
}

export function OptionalVisitsSection({
  bundle,
  onChange,
  onOpenPublish,
}: OptionalVisitsSectionProps) {
  const visits = useMemo(
    () => bundle.optionalVisits ?? [],
    [bundle.optionalVisits],
  )
  const [groupBy, setGroupBy] = useState<OptionalVisitGroupBy>('purpose')
  const [activeGroupKey, setActiveGroupKey] = useState<string>('all')
  const [dialog, setDialog] = useState<OptionalVisitDialogState | null>(null)

  const tripCities = useMemo(
    () => extractTripCities(bundle.days, bundle.accommodations, visits),
    [bundle.days, bundle.accommodations, visits],
  )

  const groups = useMemo(
    () => groupOptionalVisits(visits, groupBy, bundle.days),
    [visits, groupBy, bundle.days],
  )

  const effectiveGroupKey = useMemo(() => {
    if (activeGroupKey === 'all') return 'all'
    return groups.some((g) => g.key === activeGroupKey) ? activeGroupKey : 'all'
  }, [activeGroupKey, groups])

  const visibleGroups = useMemo(() => {
    if (effectiveGroupKey === 'all') return groups
    return groups.filter((g) => g.key === effectiveGroupKey)
  }, [groups, effectiveGroupKey])

  // Close dialog on Escape
  useEffect(() => {
    if (!dialog) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDialog(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialog])

  const openAddDialog = () => {
    setDialog({
      mode: 'add',
      title: '',
      japaneseName: '',
      location: '',
      city: '',
      cityManuallyEdited: false,
      purpose: '',
      lat: null,
      lng: null,
      googlePlaceId: undefined,
      neighborhood: '',
      headerPhotos: [],
      description: '',
    })
  }

  const openEditDialog = (visit: OptionalVisit) => {
    setDialog({
      mode: 'edit',
      visitId: visit.id,
      title: visit.title,
      japaneseName: visit.japaneseName,
      location: getOptionalVisitLocationLabel(visit),
      city: visit.city ?? '',
      cityManuallyEdited: Boolean(visit.city?.trim()),
      purpose: visit.purpose ?? '',
      lat: typeof visit.lat === 'number' ? visit.lat : null,
      lng: typeof visit.lng === 'number' ? visit.lng : null,
      googlePlaceId: visit.googlePlaceId,
      neighborhood: visit.neighborhood ?? '',
      headerPhotos: getOptionalVisitPhotos(visit),
      description: visit.summary ?? '',
    })
  }

  const handleSelectDialogLocation = (place: LocationSuggestion) => {
    const inferredCity = inferCityFromPlace(
      {
        name: place.name,
        subtitle: place.subtitle,
        fullLabel: place.fullLabel,
        lat: place.lat,
        lng: place.lng,
      },
      tripCities,
    )
    setDialog((prev) => {
      if (!prev) return null
      const shouldFillCity = !prev.cityManuallyEdited || !prev.city.trim()
      return {
        ...prev,
        location: place.fullLabel,
        lat: place.lat,
        lng: place.lng,
        googlePlaceId: place.googlePlaceId,
        neighborhood: place.subtitle || place.name,
        title: prev.title.trim() ? prev.title : place.name,
        city: shouldFillCity && inferredCity ? inferredCity : prev.city,
      }
    })
  }

  const handleSaveDialog = (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialog) return

    const cleanTitle = dialog.title.trim()
    const rawLocation = dialog.location.trim()
    const parsedDirect =
      dialog.lat === null || dialog.lng === null
        ? parseGoogleMapsUrlOrCoords(rawLocation)
        : null
    const resolvedPaste =
      parsedDirect?.kind === 'resolved' &&
      parsedDirect.lat !== undefined &&
      parsedDirect.lng !== undefined
        ? parsedDirect
        : null
    const cleanLocation = resolvedPaste
      ? resolvedPaste.name ||
        `${resolvedPaste.lat!.toFixed(4)}, ${resolvedPaste.lng!.toFixed(4)}`
      : rawLocation

    if (!cleanTitle && !cleanLocation) return

    const resolvedLat = dialog.lat ?? resolvedPaste?.lat ?? undefined
    const resolvedLng = dialog.lng ?? resolvedPaste?.lng ?? undefined
    const cleanPurpose = dialog.purpose.trim()
    const purposeMeta = getStopPurpose(cleanPurpose)
    const cleanDesc = isRichTextEmpty(dialog.description)
      ? ''
      : sanitizeRichTextHtml(dialog.description)
    const finalTitle =
      cleanTitle || cleanLocation.split(',')[0]?.trim() || 'Optional Visit'
    const cleanCity =
      dialog.city.trim() ||
      inferCityFromPlace(
        {
          name: finalTitle,
          fullLabel: cleanLocation,
          lat: resolvedLat,
          lng: resolvedLng,
        },
        tripCities,
      )
    const photoFields = buildStopPhotoFields(dialog.headerPhotos, finalTitle)

    if (dialog.mode === 'add') {
      const newVisit: OptionalVisit = {
        id: `opt-${Date.now()}`,
        title: finalTitle,
        ...(dialog.japaneseName?.trim()
          ? { japaneseName: dialog.japaneseName.trim() }
          : {}),
        location: cleanLocation,
        city: cleanCity,
        ...(cleanPurpose ? { purpose: cleanPurpose } : {}),
        category: purposeMeta?.category ?? 'sightseeing',
        neighborhood: dialog.neighborhood || cleanCity || cleanLocation,
        ...(dialog.googlePlaceId ? { googlePlaceId: dialog.googlePlaceId } : {}),
        ...(typeof resolvedLat === 'number' && typeof resolvedLng === 'number'
          ? { lat: resolvedLat, lng: resolvedLng }
          : {}),
        ...photoFields,
        summary: cleanDesc,
      }

      onChange((prev) => ({
        ...prev,
        optionalVisits: [...(prev.optionalVisits ?? []), newVisit],
      }))
    } else if (dialog.visitId) {
      onChange((prev) => ({
        ...prev,
        optionalVisits: (prev.optionalVisits ?? []).map((existing) => {
          if (existing.id !== dialog.visitId) return existing
          return {
            ...existing,
            title: finalTitle,
            japaneseName: dialog.japaneseName?.trim() || undefined,
            location: cleanLocation,
            city: cleanCity,
            purpose: cleanPurpose || undefined,
            category: purposeMeta?.category ?? existing.category,
            neighborhood:
              dialog.neighborhood || cleanCity || existing.neighborhood,
            googlePlaceId: dialog.googlePlaceId,
            lat: resolvedLat,
            lng: resolvedLng,
            ...photoFields,
            summary: cleanDesc,
          }
        }),
      }))
    }

    setDialog(null)
  }

  const handleDeleteVisit = (visit: OptionalVisit) => {
    const confirmed = window.confirm(
      `Remove "${visit.title}" from Optional Visits?`,
    )
    if (!confirmed) return
    onChange((prev) => ({
      ...prev,
      optionalVisits: (prev.optionalVisits ?? []).filter(
        (v) => v.id !== visit.id,
      ),
    }))
  }

  const handleSwitchGroupBy = (next: OptionalVisitGroupBy) => {
    setGroupBy(next)
    setActiveGroupKey('all')
  }

  return (
    <div className="space-y-5">
      {/* Header & Sort/Filter Controls */}
      <section className={CARD_CLS}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9E6906]/12 text-[#9E6906]">
                <Bookmark className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold tracking-tight text-[#111827] sm:text-lg">
                Optional Visits
              </h2>
              <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#334155]">
                {visits.length} {visits.length === 1 ? 'place' : 'places'}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
              Save dining, shopping, cafes, and backup spots you want to keep in
              mind without placing them into a specific day. Group them by
              purpose or by city/town.
            </p>
          </div>

          <button
            id="admin-add-optional-visit-btn"
            type="button"
            onClick={openAddDialog}
            className="inline-flex min-h-[2.75rem] w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158] active:scale-[0.98] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Add Optional Visit</span>
          </button>
        </div>

        {/* Sort & Filter Controls */}
        {visits.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-[#F1F5F9] pt-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-semibold text-[#475569]">
                Group &amp; sort places:
              </span>
              <div
                role="radiogroup"
                aria-label="Sort optional visits by"
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#DCE2EC] bg-[#F8FAFC] p-1 sm:inline-grid"
              >
                <button
                  id="admin-optional-sort-purpose-btn"
                  type="button"
                  role="radio"
                  aria-checked={groupBy === 'purpose'}
                  onClick={() => handleSwitchGroupBy('purpose')}
                  className={`inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                    groupBy === 'purpose'
                      ? 'bg-[#1B365D] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-white hover:text-[#111827]'
                  }`}
                >
                  <Tag className="h-3.5 w-3.5 shrink-0" />
                  <span>By Purpose</span>
                </button>
                <button
                  id="admin-optional-sort-location-btn"
                  type="button"
                  role="radio"
                  aria-checked={groupBy === 'location'}
                  onClick={() => handleSwitchGroupBy('location')}
                  className={`inline-flex min-h-[2.75rem] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                    groupBy === 'location'
                      ? 'bg-[#1B365D] text-white shadow-xs'
                      : 'text-[#475569] hover:bg-white hover:text-[#111827]'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>By City / Town</span>
                </button>
              </div>
            </div>

            {/* Filter Chips */}
            {groups.length > 1 && (
              <div
                role="group"
                aria-label={
                  groupBy === 'purpose'
                    ? 'Filter by purpose'
                    : 'Filter by city or town'
                }
                className="flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setActiveGroupKey('all')}
                  aria-pressed={effectiveGroupKey === 'all'}
                  className={`inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    effectiveGroupKey === 'all'
                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                      : 'border-[#DCE2EC] bg-white text-[#334155] hover:bg-slate-50'
                  }`}
                >
                  <span>All</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono-code text-[10px] ${
                      effectiveGroupKey === 'all'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    {visits.length}
                  </span>
                </button>

                {groups.map((group) => {
                  const selected = effectiveGroupKey === group.key
                  const GroupIcon = group.purposeOption?.icon
                  return (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() =>
                        setActiveGroupKey(selected ? 'all' : group.key)
                      }
                      aria-pressed={selected}
                      className={`inline-flex min-h-[2.25rem] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#1E7A6E] bg-[#1E7A6E] text-white'
                          : 'border-[#DCE2EC] bg-white text-[#334155] hover:bg-slate-50'
                      }`}
                    >
                      {GroupIcon ? (
                        <GroupIcon className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <MapPin className="h-3 w-3 shrink-0 opacity-75" />
                      )}
                      <span>{group.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono-code text-[10px] ${
                          selected
                            ? 'bg-white/20 text-white'
                            : 'bg-[#F1F5F9] text-[#64748B]'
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
      </section>

      {/* Empty State or Grouped Cards */}
      {visits.length === 0 ? (
        <section className={CARD_CLS}>
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9E6906]/10 text-[#9E6906]">
              <Bookmark className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-[#111827]">
              No optional visits added yet
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
              Add restaurants, dessert cafes, shops, or extra viewpoints you
              might want to drop by if time allows.
            </p>
            <button
              type="button"
              onClick={openAddDialog}
              className="mt-4 inline-flex min-h-[2.75rem] cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158]"
            >
              <Plus className="h-4 w-4" />
              <span>Add First Optional Visit</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {visibleGroups.map((group) => {
            const GroupIcon =
              groupBy === 'purpose'
                ? (group.purposeOption?.icon ?? Tag)
                : MapPin
            const badgeBg = group.purposeOption?.bgColor ?? '#FEF3C7'
            const badgeColor = group.purposeOption?.textColor ?? '#92400E'

            return (
              <section key={group.key} className="space-y-3">
                {/* Group Header */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCE2EC] bg-white px-4 py-3 shadow-2xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: badgeBg, color: badgeColor }}
                      aria-hidden="true"
                    >
                      <GroupIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                        {groupBy === 'purpose'
                          ? group.subtitle || 'Purpose'
                          : 'City / Town'}
                      </div>
                      <h3 className="truncate text-sm font-extrabold text-[#111827] sm:text-base">
                        {formatNoOrphans(group.label, { mode: 'title' })}
                      </h3>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-mono-code text-[11px] font-bold text-[#334155]">
                    {group.items.length}{' '}
                    {group.items.length === 1 ? 'place' : 'places'}
                  </span>
                </div>

                {/* Place Cards */}
                <div className="space-y-3">
                  {group.items.map((visit) => {
                    const locLabel = getOptionalVisitLocationLabel(visit)
                    const cityLabel = getOptionalVisitCityLabel(visit)
                    const purposeMeta = getStopPurpose(visit.purpose)
                    const PurposeIcon = purposeMeta?.icon
                    const photos = getOptionalVisitPhotos(visit)
                    const cover = photos[0]
                    const virtualStop = optionalVisitToVirtualStop(visit)

                    return (
                      <div
                        key={visit.id}
                        id={`admin-optional-visit-card-${visit.id}`}
                        className="rounded-2xl border border-[#E5E9F0] bg-white p-4 shadow-2xs transition-colors hover:border-[#CBD5E1]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm leading-snug font-bold text-balance text-[#111827] sm:text-[15px]">
                              {formatNoOrphans(visit.title, { mode: 'title' })}
                            </div>
                            {locLabel && (
                              <a
                                href={buildGoogleMapsPlaceUrl(virtualStop)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-start gap-1 text-xs font-medium text-[#1B365D] hover:underline"
                              >
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E7A6E]" />
                                <span className="min-w-0 break-words text-pretty">
                                  {formatNoOrphans(locLabel, { mode: 'body' })}
                                </span>
                                <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 opacity-60" />
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Cover Photo */}
                        {cover && resolveStopImageUrl(cover.url) && (
                          <div className="relative mt-2.5 overflow-hidden rounded-xl border border-[#E5E9F0] bg-slate-100">
                            <StopPhotoImg
                              rawUrl={cover.url}
                              alt={cover.alt?.trim() || visit.title}
                              loading="lazy"
                              className="aspect-[16/9] max-h-44 w-full object-cover"
                            />
                            {photos.length > 1 && (
                              <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white backdrop-blur-xs">
                                {photos.length} photos
                              </span>
                            )}
                          </div>
                        )}

                        {/* Description */}
                        {!isRichTextEmpty(visit.summary) && (
                          <div
                            className="overview-richtext stop-richtext mt-2.5 text-xs text-[#334155]"
                            dangerouslySetInnerHTML={{
                              __html: formatRichTextForDisplay(visit.summary),
                            }}
                          />
                        )}

                        {/* Footer: Purpose & City badges + Edit/Delete actions */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            {purposeMeta && PurposeIcon && (
                              <span
                                className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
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
                              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#DCE2EC] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                                <MapPin className="h-3 w-3 shrink-0 text-[#64748B]" />
                                <span className="truncate">{cityLabel}</span>
                              </span>
                            )}
                          </div>

                          <div className="ml-auto flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDialog(visit)}
                              className="inline-flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] px-3 py-1.5 text-xs font-semibold text-[#334155] transition-colors hover:bg-slate-100"
                              title="Edit optional visit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVisit(visit)}
                              className="inline-flex min-h-[2.5rem] min-w-[2.5rem] cursor-pointer items-center justify-center rounded-xl border border-transparent text-[#64748B] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              title="Delete optional visit"
                              aria-label={`Delete ${visit.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* Add / Edit Optional Visit Dialog (modeled after Add Stop dialog) */}
      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F172A]/50 p-3 backdrop-blur-xs sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDialog(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="optional-visit-dialog-title"
            className="my-auto w-full max-w-2xl rounded-2xl border border-[#E5E9F0] bg-white p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h3
                  id="optional-visit-dialog-title"
                  className="text-base font-bold text-[#111827]"
                >
                  {dialog.mode === 'add'
                    ? 'Add Optional Visit'
                    : 'Edit Optional Visit'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Enter a title, pick a location, city/town &amp; purpose, and
                  add photos or notes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDialog} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="optional-dialog-title-input"
                  className={LABEL_CLS}
                >
                  Title
                </label>
                <input
                  id="optional-dialog-title-input"
                  type="text"
                  autoFocus
                  required
                  value={dialog.title}
                  onChange={(e) =>
                    setDialog((prev) =>
                      prev ? { ...prev, title: e.target.value } : null,
                    )
                  }
                  placeholder="e.g. Soup Curry Garaku, LeTAO Main Store"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label
                  htmlFor="optional-dialog-location-input"
                  className={LABEL_CLS}
                >
                  Location
                </label>
                <LocationAutocomplete
                  id="optional-dialog-location-input"
                  value={dialog.location}
                  hasCoordinates={dialog.lat !== null && dialog.lng !== null}
                  biasCity={dialog.city || 'Hokkaido'}
                  onChangeText={(text) =>
                    setDialog((prev) =>
                      prev
                        ? {
                            ...prev,
                            location: text,
                            lat: null,
                            lng: null,
                            googlePlaceId: undefined,
                          }
                        : null,
                    )
                  }
                  onSelectLocation={handleSelectDialogLocation}
                />
              </div>

              <div>
                <label
                  htmlFor="optional-dialog-city-input"
                  className={LABEL_CLS}
                >
                  City / Town{' '}
                  <span className="font-normal text-[#94A3B8]">
                    (used when sorting by location)
                  </span>
                </label>
                <CityAutocomplete
                  id="optional-dialog-city-input"
                  value={dialog.city}
                  onChangeText={(text) =>
                    setDialog((prev) =>
                      prev
                        ? {
                            ...prev,
                            city: text,
                            cityManuallyEdited: text.trim().length > 0,
                          }
                        : null,
                    )
                  }
                  onSelectCity={(city) =>
                    setDialog((prev) =>
                      prev
                        ? {
                            ...prev,
                            city: city.name,
                            cityManuallyEdited: true,
                          }
                        : null,
                    )
                  }
                  placeholder="Auto-filled from location, or search city/town (e.g. Hakodate, Otaru, Sapporo)..."
                />
                {tripCities.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Trip cities:
                    </span>
                    {tripCities.map((city) => {
                      const active =
                        dialog.city.trim().toLowerCase() === city.toLowerCase()
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() =>
                            setDialog((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    city,
                                    cityManuallyEdited: true,
                                  }
                                : null,
                            )
                          }
                          className={`min-h-[2rem] cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-[#1B365D] bg-[#1B365D] text-white'
                              : 'border-[#DCE2EC] bg-[#F8FAFC] text-[#475569] hover:border-[#1B365D]/40 hover:bg-white'
                          }`}
                        >
                          {city}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="optional-dialog-purpose-select"
                  className={LABEL_CLS}
                >
                  Purpose
                </label>
                <PurposeDropdown
                  id="optional-dialog-purpose-select"
                  value={dialog.purpose}
                  onChange={(nextPurpose) =>
                    setDialog((prev) =>
                      prev ? { ...prev, purpose: nextPurpose } : null,
                    )
                  }
                />
              </div>

              <StopPhotoPicker
                key={`optional-photo-${dialog.visitId ?? 'new-visit'}`}
                title={dialog.title}
                japaneseName={dialog.japaneseName}
                location={dialog.location}
                lat={dialog.lat}
                lng={dialog.lng}
                googlePlaceId={dialog.googlePlaceId}
                photos={dialog.headerPhotos}
                onChangePhotos={({ photos, resolvedPlaceId }) =>
                  setDialog((prev) =>
                    prev
                      ? {
                          ...prev,
                          headerPhotos: photos,
                          googlePlaceId: resolvedPlaceId ?? prev.googlePlaceId,
                        }
                      : null,
                  )
                }
                onOpenPublishSettings={
                  onOpenPublish
                    ? () => {
                        setDialog(null)
                        onOpenPublish()
                      }
                    : undefined
                }
              />

              <div>
                <label
                  htmlFor="optional-dialog-desc-input"
                  className={LABEL_CLS}
                >
                  Description
                </label>
                <RichTextEditor
                  key={dialog.visitId ?? 'new-visit'}
                  id="optional-dialog-desc-input"
                  value={dialog.description}
                  onChange={(nextHtml) =>
                    setDialog((prev) =>
                      prev ? { ...prev, description: nextHtml } : null,
                    )
                  }
                  placeholder="Notes, dishes to try, shop items, or opening hours..."
                  ariaLabel="Optional visit description editor"
                  minHeightClass="min-h-[160px] sm:min-h-[200px]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3.5">
                <button
                  type="button"
                  onClick={() => setDialog(null)}
                  className="min-h-[2.75rem] cursor-pointer rounded-xl border border-[#DCE2EC] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  id="optional-dialog-save-btn"
                  type="submit"
                  className="inline-flex min-h-[2.75rem] cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158]"
                >
                  {dialog.mode === 'add' ? 'Add Optional Visit' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
