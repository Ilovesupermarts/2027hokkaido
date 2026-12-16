import {
  ArrowRight,
  Banknote,
  BedDouble,
  Calendar,
  Car,
  Check,
  Clock,
  Copy,
  Expand,
  ExternalLink,
  FileText,
  Hash,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  StickyNote,
  Ticket,
  TrainFront,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'
import type { ItineraryBundle, StopPhoto } from '../types/itinerary'
import {
  accommodationToVirtualStop,
  formatLodgingDateSummary,
  getAccommodationCoords,
  getAccommodationDateBounds,
  getAccommodationLocationLabel,
  parseAccommodationRooms,
  sortAccommodationsByDate,
} from '../utils/accommodations'
import {
  formatBookingCost,
  summarizeBookingCosts,
} from '../utils/bookingCost'
import { copyToClipboard } from '../utils/clipboard'
import { formatIsoDate } from '../utils/dates'
import type { FamilyBookingLock } from '../hooks/useFamilyBookingLock'
import {
  bookingAttachmentToLightboxPhoto,
  getBookingAttachmentCoverUrl,
  getBookingAttachmentDriveViewUrl,
} from '../utils/bookingAttachments'
import { getAppVersionLabel } from '../utils/appVersion'
import { listBookingAttachments } from '../utils/bookingSecrets'
import { getDriveViewerApiKey } from '../utils/driveViewerKey'
import { FamilyPasscodeCard } from './FamilyPasscodeScreen'
import { LockedFileTileError, LockedFileTileLoading } from './LockedFileError'
import { buildGoogleMapsPlaceUrl } from '../utils/routing'
import { getBookingScreenshots, resolveStopImageUrl } from '../utils/stopImages'
import { formatNoOrphans } from '../utils/typography'
import type { LightboxPhoto, LightboxVariant } from './PhotoLightbox'
import { StopPhotoImg } from './StopPhotoImg'

type BookingFilter = 'all' | 'accommodation' | 'car-rental' | 'shinkansen'

interface BookingsPanelProps {
  bundle: ItineraryBundle
  /** Family passcode state; `bundle` should already be `bookingLock.viewBundle`. */
  bookingLock?: FamilyBookingLock
  activePalette: SeasonalPalette
  scrollBridge: InkScrollBridge
  onOpenPhotoLightbox: (
    photos: LightboxPhoto[],
    initialIndex: number,
    title?: string,
    options?: { variant?: LightboxVariant },
  ) => void
  scrollLocked?: boolean
}

function buildGoogleMapsQueryUrl(
  query: string,
  options?: { lat?: number; lng?: number; googlePlaceId?: string },
): string {
  const q = query.trim()
  if (options?.googlePlaceId?.trim()) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}&query_place_id=${encodeURIComponent(options.googlePlaceId.trim())}`
  }
  if (
    typeof options?.lat === 'number' &&
    typeof options?.lng === 'number' &&
    !q
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${options.lat},${options.lng}`
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}

interface ScreenshotGalleryProps {
  screenshots: StopPhoto[]
  title: string
  accentColor: string
  onOpenPhotoLightbox: (
    photos: LightboxPhoto[],
    initialIndex: number,
    title?: string,
    options?: { variant?: LightboxVariant },
  ) => void
}

function ScreenshotGallery({
  screenshots,
  title,
  accentColor,
  onOpenPhotoLightbox,
}: ScreenshotGalleryProps) {
  const validShots = useMemo(
    () =>
      getBookingScreenshots(screenshots, title).filter((s) =>
        Boolean(resolveStopImageUrl(s.url)),
      ),
    [screenshots, title],
  )

  if (validShots.length === 0) return null

  const lightboxPhotos: LightboxPhoto[] = validShots.map((shot, idx) =>
    bookingAttachmentToLightboxPhoto(
      shot,
      `${title} booking ${shot.kind === 'pdf' ? 'PDF' : 'screenshot'} ${idx + 1}`,
    ),
  )
  const hasPdf = validShots.some((s) => s.kind === 'pdf')
  const allPdf = validShots.every((s) => s.kind === 'pdf')
  const headingLabel = allPdf
    ? `Booking PDF${validShots.length === 1 ? '' : 's'}`
    : hasPdf
      ? 'Booking Files'
      : `Booking Screenshot${validShots.length === 1 ? '' : 's'}`

  return (
    <div className="mt-3.5 border-t border-[var(--wada-border)] pt-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[0.6875rem] font-bold tracking-wide text-[var(--wada-ink-soft)] uppercase">
          <ImageIcon
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <span>
            {headingLabel} ({validShots.length})
          </span>
        </div>
        <span className="text-[0.6875rem] font-medium text-[var(--wada-ink-muted)]">
          Tap to zoom
        </span>
      </div>

      <div
        className={`grid gap-2 ${
          validShots.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
        }`}
      >
        {validShots.map((shot, idx) => {
          const driveViewUrl = getBookingAttachmentDriveViewUrl(shot)
          const isPdf = shot.kind === 'pdf'
          const pdfPageCount = shot.pdfPages?.length ?? 0
          return (
            <div
              key={`${shot.url.slice(0, 48)}-${idx}`}
              className="group relative overflow-hidden rounded-xl border border-[var(--wada-border-strong)] bg-white/80 shadow-2xs transition-all hover:border-black/25 hover:shadow-sm"
            >
              <button
                type="button"
                onClick={() =>
                  onOpenPhotoLightbox(lightboxPhotos, idx, title, {
                    variant: 'maximized',
                  })
                }
                className={`relative flex w-full cursor-pointer items-center justify-center bg-black/5 text-left focus:outline-none active:scale-[0.99] ${
                  validShots.length === 1
                    ? 'min-h-[150px] max-h-60'
                    : 'aspect-[4/3]'
                }`}
                aria-label={`View booking ${isPdf ? 'PDF' : 'screenshot'} ${idx + 1} for ${title}`}
              >
                <span className="pointer-events-none flex flex-col items-center gap-1 px-4 text-center text-xs font-medium text-[var(--wada-ink-muted)]">
                  {isPdf && <FileText className="h-6 w-6 opacity-70" />}
                  {isPdf
                    ? 'Tap to view PDF'
                    : shot.encrypted
                      ? 'Opening private file…'
                      : driveViewUrl
                        ? 'Tap Drive to view original screenshot'
                        : 'Screenshot unavailable'}
                </span>
                <StopPhotoImg
                  rawUrl={getBookingAttachmentCoverUrl(shot)}
                  alt={shot.alt?.trim() || `${title} screenshot ${idx + 1}`}
                  loading="lazy"
                  className={`absolute inset-0 h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]`}
                  renderError={(message) => <LockedFileTileError message={message} />}
                  loadingFallback={<LockedFileTileLoading />}
                />
                <span className="pointer-events-none absolute right-2 bottom-2 z-10 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[0.6875rem] font-bold text-white backdrop-blur-xs">
                  <Expand className="h-3 w-3" />
                  <span>View Full Screen</span>
                </span>
                {(validShots.length > 1 || isPdf) && (
                  <span className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1">
                    {validShots.length > 1 && (
                      <span className="rounded-md bg-black/65 px-1.5 py-0.5 font-mono-code text-[0.625rem] font-bold text-white">
                        #{idx + 1}
                      </span>
                    )}
                    {isPdf && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#b3261e]/90 px-1.5 py-0.5 text-[0.625rem] font-bold text-white">
                        <FileText className="h-3 w-3" />
                        <span>
                          PDF
                          {pdfPageCount > 0
                            ? ` · ${pdfPageCount} page${pdfPageCount === 1 ? '' : 's'}`
                            : ''}
                        </span>
                      </span>
                    )}
                  </span>
                )}
              </button>

              {driveViewUrl && (
                <a
                  href={driveViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Open original ${isPdf ? 'PDF' : 'file'} in Google Drive`}
                  className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/92 px-2 py-1 text-[0.6875rem] font-bold text-[var(--wada-ink)] shadow-xs ring-1 ring-black/10 backdrop-blur-xs hover:bg-white"
                >
                  <span>Drive</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function BookingsPanel({
  bundle,
  bookingLock,
  activePalette,
  scrollBridge,
  onOpenPhotoLightbox,
  scrollLocked = false,
}: BookingsPanelProps) {
  const { tokens } = activePalette
  const [filter, setFilter] = useState<BookingFilter>('all')
  const [copiedToast, setCopiedToast] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const handleCopyCode = useCallback(async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const ok = await copyToClipboard(trimmed)
    if (!ok) return
    setCopiedToast(trimmed)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setCopiedToast(null)
      toastTimerRef.current = null
    }, 2000)
  }, [])

  const sortedAccommodations = useMemo(
    () => sortAccommodationsByDate(bundle.accommodations ?? [], bundle.days),
    [bundle.accommodations, bundle.days],
  )
  const carRentals = useMemo(() => bundle.carRentals ?? [], [bundle.carRentals])
  const shinkansenBookings = useMemo(
    () => bundle.shinkansenBookings ?? [],
    [bundle.shinkansenBookings],
  )

  const lockStatus = bookingLock?.status ?? 'none'
  const hasLockedFiles = useMemo(
    () => listBookingAttachments(bundle).some(({ shot }) => shot.encrypted),
    [bundle],
  )
  const viewerKeyMissing = hasLockedFiles && !getDriveViewerApiKey()

  const totalCount =
    sortedAccommodations.length +
    carRentals.length +
    shinkansenBookings.length

  const showAccommodation =
    filter === 'all' || filter === 'accommodation'
  const showCarRental = filter === 'all' || filter === 'car-rental'
  const showShinkansen = filter === 'all' || filter === 'shinkansen'

  const visibleCostTotals = useMemo(() => {
    const entries = [
      ...(showAccommodation ? sortedAccommodations : []),
      ...(showCarRental ? carRentals : []),
      ...(showShinkansen ? shinkansenBookings : []),
    ]
    return summarizeBookingCosts(entries)
  }, [
    showAccommodation,
    showCarRental,
    showShinkansen,
    sortedAccommodations,
    carRentals,
    shinkansenBookings,
  ])

  const filterTabs: {
    id: BookingFilter
    label: string
    count: number
    icon?: typeof BedDouble
  }[] = [
    { id: 'all', label: 'All', count: totalCount },
    {
      id: 'accommodation',
      label: 'Accommodation',
      count: sortedAccommodations.length,
      icon: BedDouble,
    },
    {
      id: 'car-rental',
      label: 'Car Rental',
      count: carRentals.length,
      icon: Car,
    },
    {
      id: 'shinkansen',
      label: 'Shinkansen',
      count: shinkansenBookings.length,
      icon: TrainFront,
    },
  ]

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        onScroll={(e) => {
          if (scrollLocked) return
          const el = e.currentTarget
          scrollBridge.notifyScroll(
            el.scrollTop,
            el.scrollHeight,
            el.clientHeight,
          )
        }}
        className={`thin-scrollbar flex-1 px-3 py-3 sm:px-5 sm:py-5 ${
          scrollLocked ? 'overflow-y-hidden touch-pan-y' : 'overflow-y-auto'
        }`}
      >
        {bookingLock && (lockStatus === 'locked' || lockStatus === 'checking') ? (
          <div className="flex min-h-full flex-col items-center justify-center py-4 pb-10 sm:py-8">
            {lockStatus === 'checking' ? (
              <div
                role="status"
                className="flex items-center gap-2 text-[1.0625rem] font-semibold text-[var(--wada-ink-soft)]"
              >
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Opening bookings…</span>
              </div>
            ) : (
              <FamilyPasscodeCard
                organiserName={bookingLock.organiserName}
                onUnlock={bookingLock.unlock}
              />
            )}
          </div>
        ) : (
        <div className="space-y-4 pb-10 sm:space-y-5 sm:pb-12">
          {viewerKeyMissing && (
            <div
              role="status"
              className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-[0.9375rem] leading-snug font-medium text-amber-950"
            >
              Booking files can&apos;t be shown yet because the Drive viewer
              key hasn&apos;t been set up. Please tell{' '}
              {bookingLock?.organiserName ?? 'the trip organiser'}.
            </div>
          )}
          {/* Header Card */}
          <section
            aria-labelledby="bookings-panel-heading"
            className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-5"
            style={{
              backgroundImage: `radial-gradient(circle at 100% 0%, ${tokens.botanical}16 0%, transparent 55%)`,
            }}
          >
            {/* Sanzo Wada top accent bar */}
            <div
              className="absolute inset-x-0 top-0 flex h-[3px]"
              aria-hidden="true"
            >
              <div
                className="w-[54%]"
                style={{ backgroundColor: tokens.botanicalDeep }}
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
                  style={{ backgroundColor: tokens.botanicalDeep }}
                >
                  <Ticket className="h-3 w-3" />
                  <span>BOOKINGS</span>
                </span>
                <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                  {totalCount} {totalCount === 1 ? 'Booking' : 'Bookings'}
                </span>
              </div>

              <h2
                id="bookings-panel-heading"
                className="font-editorial mt-2 text-lg font-bold text-[var(--wada-ink)] sm:text-[1.375rem]"
              >
                Trip Bookings
              </h2>

              <p className="mt-1 text-xs leading-relaxed text-[var(--wada-ink-muted)]">
                Accommodation, car rental, and Shinkansen confirmations in one
                place. Tap any booking code to copy, or tap a screenshot or PDF to view
                full screen.
              </p>

              {/* Category Filter Chips */}
              <div
                data-no-day-swipe="true"
                role="tablist"
                aria-label="Filter booking categories"
                className="mt-3 flex flex-wrap items-center gap-1.5"
              >
                {filterTabs.map((tab) => {
                  const Icon = tab.icon
                  const active = filter === tab.id
                  return (
                    <button
                      key={tab.id}
                      id={`bookings-filter-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(tab.id)}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.98] ${
                        active
                          ? 'border-transparent text-white shadow-xs'
                          : 'border-[var(--wada-border)] bg-[var(--wada-surface)] text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white'
                      }`}
                      style={
                        active
                          ? { backgroundColor: tokens.botanicalDeep }
                          : undefined
                      }
                    >
                      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono-code text-[0.625rem] font-semibold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-black/6 text-[var(--wada-ink-muted)]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  )
                })}
              </div>

              {visibleCostTotals.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--wada-border)] pt-2.5">
                  <span className="inline-flex items-center gap-1 text-[0.6875rem] font-bold tracking-wide text-[var(--wada-ink-soft)] uppercase">
                    <Banknote
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: tokens.botanicalDeep }}
                    />
                    <span>Total Cost</span>
                  </span>
                  {visibleCostTotals.map((item) => (
                    <span
                      key={item.currency}
                      className="rounded-lg border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-0.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs"
                    >
                      {item.formatted}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 1. ACCOMMODATION SUB-SECTION */}
          {showAccommodation &&
            (filter === 'accommodation' || sortedAccommodations.length > 0) && (
              <section aria-labelledby="bookings-sub-accommodation" className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-white shadow-2xs"
                    style={{ backgroundColor: tokens.primaryDeep }}
                  >
                    <BedDouble className="h-3.5 w-3.5" />
                  </span>
                  <h3
                    id="bookings-sub-accommodation"
                    className="font-editorial text-sm font-bold text-[var(--wada-ink)] sm:text-base"
                  >
                    Accommodation
                  </h3>
                  <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                    ({sortedAccommodations.length})
                  </span>
                </div>

                {sortedAccommodations.length === 0 ? (
                  <div className="washi-card rounded-2xl border p-5 text-center">
                    <p className="text-xs font-semibold text-[var(--wada-ink)]">
                      No accommodation bookings added yet
                    </p>
                    <p className="mt-1 text-[0.6875rem] text-[var(--wada-ink-muted)]">
                      Add stays in Admin Studio → Bookings → Accommodation.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sortedAccommodations.map((acc) => {
                      const bounds = getAccommodationDateBounds(acc, bundle.days)
                      const inFmt = bounds.checkInIso
                        ? formatIsoDate(bounds.checkInIso)
                        : null
                      const outFmt = bounds.checkOutIso
                        ? formatIsoDate(bounds.checkOutIso)
                        : null
                      const summary = bounds.checkInIso
                        ? formatLodgingDateSummary(
                            bounds.checkInIso,
                            bounds.checkOutIso,
                          )
                        : { dates: acc.dates, nights: acc.nights, nightCount: 0 }
                      const locLabel = getAccommodationLocationLabel(acc)
                      const coords = getAccommodationCoords(acc, bundle.days)
                      const virtualStop = accommodationToVirtualStop(
                        acc,
                        'bookings-view',
                        bundle.days,
                      )
                      const mapsUrl = coords
                        ? buildGoogleMapsPlaceUrl(virtualStop)
                        : locLabel
                          ? buildGoogleMapsQueryUrl(locLabel)
                          : null
                      const formattedCost = formatBookingCost(acc)

                      return (
                        <article
                          key={acc.id}
                          className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-5"
                        >
                          <div
                            className="absolute inset-x-0 top-0 h-[3px]"
                            style={{ backgroundColor: tokens.primaryDeep }}
                            aria-hidden="true"
                          />

                          <div>
                            <h4 className="font-editorial text-base leading-[1.28] font-bold tracking-[-0.015em] text-[var(--wada-ink)]">
                              {formatNoOrphans(acc.name, { mode: 'title' })}
                            </h4>

                            {(summary.nights ||
                              formattedCost ||
                              acc.confirmationNumber?.trim()) && (
                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {summary.nights && (
                                    <span
                                      className="rounded-md px-2 py-0.5 font-mono-code text-[0.6875rem] font-bold"
                                      style={{
                                        backgroundColor: `${tokens.primary}18`,
                                        color: tokens.primaryDeep,
                                      }}
                                    >
                                      {summary.nights}
                                    </span>
                                  )}
                                  {formattedCost && (
                                    <span
                                      className="inline-flex items-center gap-1 rounded-md border border-[var(--wada-border-strong)] bg-white/90 px-2 py-0.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs"
                                      title="Booking cost"
                                    >
                                      <Banknote
                                        className="h-3.5 w-3.5 shrink-0"
                                        style={{ color: tokens.primaryDeep }}
                                        aria-hidden="true"
                                      />
                                      <span>{formattedCost}</span>
                                    </span>
                                  )}
                                </div>

                                {acc.confirmationNumber?.trim() && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyCode(acc.confirmationNumber!)
                                    }
                                    title="Tap to copy booking confirmation number"
                                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-1.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs transition-colors hover:bg-white active:scale-[0.98]"
                                  >
                                    <Hash
                                      className="h-3 w-3 shrink-0"
                                      style={{ color: tokens.botanicalDeep }}
                                    />
                                    <span>{acc.confirmationNumber.trim()}</span>
                                    <Copy className="h-3 w-3 shrink-0 opacity-60" />
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--wada-ink-soft)]">
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={{ color: tokens.primaryDeep }}
                                />
                                <span>
                                  {inFmt && outFmt
                                    ? `${inFmt.date} → ${outFmt.date}`
                                    : summary.dates || 'Dates TBC'}
                                </span>
                              </span>
                              {(acc.checkIn || acc.checkOut) && (
                                <span className="inline-flex items-center gap-1 font-mono-code text-[0.6875rem] text-[var(--wada-ink-muted)]">
                                  <Clock className="h-3 w-3 shrink-0" />
                                  <span>
                                    In {acc.checkIn || '15:00'} · Out{' '}
                                    {acc.checkOut || '11:00'}
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>

                          {locLabel && (
                            <div className="mt-2">
                              {mapsUrl ? (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-start gap-1.5 text-xs leading-snug font-medium underline decoration-current/35 underline-offset-2 transition-colors hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  <span className="min-w-0 break-words text-pretty">
                                    {formatNoOrphans(locLabel, {
                                      mode: 'body',
                                    })}
                                  </span>
                                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 opacity-75" />
                                </a>
                              ) : (
                                <div className="flex items-start gap-1.5 text-xs text-[var(--wada-ink-muted)]">
                                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                  <span>{locLabel}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {acc.bookingNotes?.trim() && (() => {
                            const parsedRooms = parseAccommodationRooms(
                              acc.bookingNotes,
                            )
                            if (
                              parsedRooms.structured &&
                              parsedRooms.rooms.length > 0
                            ) {
                              return (
                                <div className="mt-2.5 space-y-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                                  {parsedRooms.rooms.map((roomText, rIdx) => (
                                    <div
                                      key={rIdx}
                                      className="flex items-start gap-2"
                                    >
                                      <span
                                        className="shrink-0 rounded-md px-1.5 py-0.5 font-mono-code text-[0.6875rem] font-bold"
                                        style={{
                                          backgroundColor: `${tokens.primary}18`,
                                          color: tokens.primaryDeep,
                                        }}
                                      >
                                        Room {rIdx + 1}
                                      </span>
                                      <span className="min-w-0 break-words pt-0.5 text-[var(--wada-ink)]">
                                        {roomText}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )
                            }
                            return (
                              <div className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                                <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--wada-ink-muted)]" />
                                <span className="min-w-0 whitespace-pre-line">
                                  {acc.bookingNotes.trim()}
                                </span>
                              </div>
                            )
                          })()}

                          <ScreenshotGallery
                            screenshots={acc.bookingScreenshots ?? []}
                            title={acc.name}
                            accentColor={tokens.primaryDeep}
                            onOpenPhotoLightbox={onOpenPhotoLightbox}
                          />
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

          {/* 2. CAR RENTAL SUB-SECTION */}
          {showCarRental &&
            (filter === 'car-rental' || carRentals.length > 0) && (
              <section aria-labelledby="bookings-sub-car-rental" className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-white shadow-2xs"
                    style={{ backgroundColor: tokens.botanicalDeep }}
                  >
                    <Car className="h-3.5 w-3.5" />
                  </span>
                  <h3
                    id="bookings-sub-car-rental"
                    className="font-editorial text-sm font-bold text-[var(--wada-ink)] sm:text-base"
                  >
                    Car Rental
                  </h3>
                  <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                    ({carRentals.length})
                  </span>
                </div>

                {carRentals.length === 0 ? (
                  <div className="washi-card rounded-2xl border p-5 text-center">
                    <p className="text-xs font-semibold text-[var(--wada-ink)]">
                      No car rental bookings added yet
                    </p>
                    <p className="mt-1 text-[0.6875rem] text-[var(--wada-ink-muted)]">
                      Add car rentals &amp; screenshots in Admin Studio →
                      Bookings → Car Rental.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {carRentals.map((car, idx) => {
                      const pickupFmt = car.pickupDate
                        ? formatIsoDate(car.pickupDate)
                        : null
                      const dropoffFmt = car.dropoffDate
                        ? formatIsoDate(car.dropoffDate)
                        : null
                      const title =
                        car.company.trim() || `Car Rental #${idx + 1}`
                      const formattedCost = formatBookingCost(car)
                      const extraChips = (car.extras ?? '')
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)

                      return (
                        <article
                          key={car.id}
                          className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-5"
                        >
                          <div
                            className="absolute inset-x-0 top-0 h-[3px]"
                            style={{ backgroundColor: tokens.botanicalDeep }}
                            aria-hidden="true"
                          />

                          {/* Header */}
                          <div>
                            <h4 className="font-editorial text-base leading-[1.28] font-bold tracking-[-0.015em] text-[var(--wada-ink)]">
                              {formatNoOrphans(title, { mode: 'title' })}
                            </h4>

                            {(formattedCost ||
                              car.vehicleType.trim() ||
                              car.confirmationNumber.trim()) && (
                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  {formattedCost && (
                                    <span
                                      className="inline-flex items-center gap-1 rounded-md border border-[var(--wada-border-strong)] bg-white/90 px-2 py-0.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs"
                                      title="Booking cost"
                                    >
                                      <Banknote
                                        className="h-3.5 w-3.5 shrink-0"
                                        style={{ color: tokens.botanicalDeep }}
                                        aria-hidden="true"
                                      />
                                      <span>{formattedCost}</span>
                                    </span>
                                  )}
                                  {car.vehicleType.trim() && (
                                    <p className="text-xs font-semibold text-[var(--wada-ink-soft)]">
                                      {car.vehicleType.trim()}
                                    </p>
                                  )}
                                </div>

                                {car.confirmationNumber.trim() && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyCode(car.confirmationNumber)
                                    }
                                    title="Tap to copy booking confirmation number"
                                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-1.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs transition-colors hover:bg-white active:scale-[0.98]"
                                  >
                                    <Hash
                                      className="h-3 w-3 shrink-0"
                                      style={{ color: tokens.botanicalDeep }}
                                    />
                                    <span>{car.confirmationNumber.trim()}</span>
                                    <Copy className="h-3 w-3 shrink-0 opacity-60" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Pick-up -> Drop-off Grid */}
                          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] p-3">
                              <div
                                className="text-[0.625rem] font-extrabold tracking-wider uppercase"
                                style={{ color: tokens.botanicalDeep }}
                              >
                                Pick-up
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[var(--wada-ink)]">
                                <Calendar className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                <span>
                                  {pickupFmt ? pickupFmt.date : 'Date TBC'}
                                  {car.pickupTime ? ` · ${car.pickupTime}` : ''}
                                </span>
                              </div>
                              {car.pickupLocation.trim() && (
                                <a
                                  href={buildGoogleMapsQueryUrl(
                                    car.pickupLocation.trim(),
                                    {
                                      lat: car.pickupLat,
                                      lng: car.pickupLng,
                                      googlePlaceId: car.pickupGooglePlaceId,
                                    },
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-start gap-1 text-xs font-medium underline decoration-current/35 underline-offset-2 hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span className="break-words">
                                    {car.pickupLocation.trim()}
                                  </span>
                                </a>
                              )}
                            </div>

                            <div className="rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] p-3">
                              <div
                                className="text-[0.625rem] font-extrabold tracking-wider uppercase"
                                style={{ color: tokens.secondaryDeep }}
                              >
                                Drop-off
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[var(--wada-ink)]">
                                <Calendar className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                <span>
                                  {dropoffFmt ? dropoffFmt.date : 'Date TBC'}
                                  {car.dropoffTime
                                    ? ` · ${car.dropoffTime}`
                                    : ''}
                                </span>
                              </div>
                              {car.dropoffLocation.trim() && (
                                <a
                                  href={buildGoogleMapsQueryUrl(
                                    car.dropoffLocation.trim(),
                                    {
                                      lat: car.dropoffLat,
                                      lng: car.dropoffLng,
                                      googlePlaceId: car.dropoffGooglePlaceId,
                                    },
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-start gap-1 text-xs font-medium underline decoration-current/35 underline-offset-2 hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                                  <span className="break-words">
                                    {car.dropoffLocation.trim()}
                                  </span>
                                </a>
                              )}
                            </div>
                          </div>

                          {/* Extras Pills */}
                          {extraChips.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {extraChips.map((extra) => (
                                <span
                                  key={extra}
                                  className="rounded-full border border-[var(--wada-border)] bg-white/80 px-2.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--wada-ink-soft)]"
                                >
                                  {extra}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Notes */}
                          {car.notes?.trim() && (
                            <div className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                              <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--wada-ink-muted)]" />
                              <span className="min-w-0 whitespace-pre-line">
                                {car.notes.trim()}
                              </span>
                            </div>
                          )}

                          <ScreenshotGallery
                            screenshots={car.screenshots ?? []}
                            title={title}
                            accentColor={tokens.botanicalDeep}
                            onOpenPhotoLightbox={onOpenPhotoLightbox}
                          />
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

          {/* 3. SHINKANSEN SUB-SECTION */}
          {showShinkansen &&
            (filter === 'shinkansen' || shinkansenBookings.length > 0) && (
              <section aria-labelledby="bookings-sub-shinkansen" className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-white shadow-2xs"
                    style={{ backgroundColor: tokens.secondaryDeep }}
                  >
                    <TrainFront className="h-3.5 w-3.5" />
                  </span>
                  <h3
                    id="bookings-sub-shinkansen"
                    className="font-editorial text-sm font-bold text-[var(--wada-ink)] sm:text-base"
                  >
                    Shinkansen
                  </h3>
                  <span className="font-mono-code text-[0.6875rem] font-semibold text-[var(--wada-ink-muted)]">
                    ({shinkansenBookings.length})
                  </span>
                </div>

                {shinkansenBookings.length === 0 ? (
                  <div className="washi-card rounded-2xl border p-5 text-center">
                    <p className="text-xs font-semibold text-[var(--wada-ink)]">
                      No Shinkansen bookings added yet
                    </p>
                    <p className="mt-1 text-[0.6875rem] text-[var(--wada-ink-muted)]">
                      Add bullet train tickets &amp; screenshots in Admin Studio
                      → Bookings → Shinkansen.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {shinkansenBookings.map((train, idx) => {
                      const dateFmt = train.travelDate
                        ? formatIsoDate(train.travelDate)
                        : null
                      const title =
                        train.trainName.trim() || `Shinkansen #${idx + 1}`
                      const formattedCost = formatBookingCost(train)
                      const hasSeatInfo = Boolean(
                        train.carNumber?.trim() || train.seatNumbers?.trim(),
                      )

                      return (
                        <article
                          key={train.id}
                          className="washi-card relative overflow-hidden rounded-2xl border p-4 sm:p-5"
                        >
                          <div
                            className="absolute inset-x-0 top-0 h-[3px]"
                            style={{ backgroundColor: tokens.secondaryDeep }}
                            aria-hidden="true"
                          />

                          {/* Header */}
                          <div>
                            <h4 className="font-editorial text-base leading-[1.28] font-bold tracking-[-0.015em] text-[var(--wada-ink)]">
                              {formatNoOrphans(title, { mode: 'title' })}
                            </h4>

                            {(dateFmt ||
                              formattedCost ||
                              train.ticketType?.trim() ||
                              train.confirmationNumber.trim()) && (
                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  {dateFmt && (
                                    <span
                                      className="rounded-md px-2 py-0.5 font-mono-code text-[0.6875rem] font-bold"
                                      style={{
                                        backgroundColor: `${tokens.secondary}18`,
                                        color: tokens.secondaryDeep,
                                      }}
                                    >
                                      {dateFmt.date}
                                    </span>
                                  )}
                                  {formattedCost && (
                                    <span
                                      className="inline-flex items-center gap-1 rounded-md border border-[var(--wada-border-strong)] bg-white/90 px-2 py-0.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs"
                                      title="Booking cost"
                                    >
                                      <Banknote
                                        className="h-3.5 w-3.5 shrink-0"
                                        style={{ color: tokens.secondaryDeep }}
                                        aria-hidden="true"
                                      />
                                      <span>{formattedCost}</span>
                                    </span>
                                  )}
                                  {train.ticketType?.trim() && (
                                    <p className="text-xs font-medium text-[var(--wada-ink-muted)]">
                                      {train.ticketType.trim()}
                                    </p>
                                  )}
                                </div>

                                {train.confirmationNumber.trim() && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyCode(train.confirmationNumber)
                                    }
                                    title="Tap to copy reservation / pickup code"
                                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-1.5 font-mono-code text-xs font-bold text-[var(--wada-ink)] shadow-2xs transition-colors hover:bg-white active:scale-[0.98]"
                                  >
                                    <Hash
                                      className="h-3 w-3 shrink-0"
                                      style={{ color: tokens.secondaryDeep }}
                                    />
                                    <span>{train.confirmationNumber.trim()}</span>
                                    <Copy className="h-3 w-3 shrink-0 opacity-60" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Boarding-Pass Route Strip */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] px-3.5 py-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-[0.625rem] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                                Depart
                              </div>
                              <div className="mt-0.5 font-mono-code text-base font-extrabold text-[var(--wada-ink)]">
                                {train.departureTime || '--:--'}
                              </div>
                              {train.fromStation.trim() ? (
                                <a
                                  href={buildGoogleMapsQueryUrl(
                                    train.fromStation.trim(),
                                    {
                                      lat: train.fromLat,
                                      lng: train.fromLng,
                                      googlePlaceId: train.fromGooglePlaceId,
                                    },
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-full items-center gap-1 truncate text-xs font-semibold underline decoration-current/35 underline-offset-2 hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {train.fromStation.trim()}
                                  </span>
                                </a>
                              ) : (
                                <div className="truncate text-xs font-semibold text-[var(--wada-ink-soft)]">
                                  Station TBC
                                </div>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-col items-center justify-center px-1">
                              <ArrowRight
                                className="h-4 w-4"
                                style={{ color: tokens.secondaryDeep }}
                              />
                            </div>

                            <div className="min-w-0 flex-1 text-right">
                              <div className="text-[0.625rem] font-bold tracking-wider text-[var(--wada-ink-muted)] uppercase">
                                Arrive
                              </div>
                              <div className="mt-0.5 font-mono-code text-base font-extrabold text-[var(--wada-ink)]">
                                {train.arrivalTime || '--:--'}
                              </div>
                              {train.toStation.trim() ? (
                                <a
                                  href={buildGoogleMapsQueryUrl(
                                    train.toStation.trim(),
                                    {
                                      lat: train.toLat,
                                      lng: train.toLng,
                                      googlePlaceId: train.toGooglePlaceId,
                                    },
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-full items-center justify-end gap-1 truncate text-xs font-semibold underline decoration-current/35 underline-offset-2 hover:decoration-current"
                                  style={{ color: tokens.secondaryDeep }}
                                >
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {train.toStation.trim()}
                                  </span>
                                </a>
                              ) : (
                                <div className="truncate text-xs font-semibold text-[var(--wada-ink-soft)]">
                                  Station TBC
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Car & Seat Strip */}
                          {hasSeatInfo && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {train.carNumber?.trim() && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono-code text-xs font-bold text-white"
                                  style={{
                                    backgroundColor: tokens.secondaryDeep,
                                  }}
                                >
                                  <TrainFront className="h-3 w-3" />
                                  <span>{train.carNumber.trim()}</span>
                                </span>
                              )}
                              {train.seatNumbers?.trim() && (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--wada-border-strong)] bg-white/90 px-2.5 py-1 font-mono-code text-xs font-bold text-[var(--wada-ink)]">
                                  <Ticket className="h-3 w-3 opacity-75" />
                                  <span>Seat {train.seatNumbers.trim()}</span>
                                </span>
                              )}
                            </div>
                          )}

                          {/* Notes */}
                          {train.notes?.trim() && (
                            <div className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-[var(--wada-border)] bg-[var(--wada-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--wada-ink-soft)]">
                              <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--wada-ink-muted)]" />
                              <span className="min-w-0 whitespace-pre-line">
                                {train.notes.trim()}
                              </span>
                            </div>
                          )}

                          <ScreenshotGallery
                            screenshots={train.screenshots ?? []}
                            title={title}
                            accentColor={tokens.secondaryDeep}
                            onOpenPhotoLightbox={onOpenPhotoLightbox}
                          />
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

          {/* Global Empty State if all 3 categories are empty */}
          {filter === 'all' && totalCount === 0 && (
            <div className="washi-card rounded-2xl border p-6 text-center">
              <p className="text-sm font-semibold text-[var(--wada-ink)]">
                No bookings added yet
              </p>
              <p className="mt-1 text-xs text-[var(--wada-ink-muted)]">
                Open Admin Studio → Bookings to add Accommodation, Car Rental,
                and Shinkansen bookings with confirmation screenshots.
              </p>
            </div>
          )}

          {bookingLock?.canLockDevice && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => {
                  const ok = window.confirm(
                    'Lock bookings on this device?\n\nConfirmation numbers and booking files will be hidden again until someone types the family passcode on this device.',
                  )
                  if (ok) void bookingLock.lockThisDevice()
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[var(--wada-border-strong)] bg-white/80 px-4 py-2 text-[0.875rem] font-semibold text-[var(--wada-ink-soft)] transition-colors hover:bg-white active:scale-[0.98]"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Lock bookings on this device</span>
              </button>
            </div>
          )}

          <p className="pt-1 text-center text-[0.6875rem] text-[var(--wada-ink-muted)]">
            App version {getAppVersionLabel()}
          </p>
        </div>
        )}
      </div>

      {/* Floating Copy Confirmation Toast */}
      {copiedToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-center sm:inset-x-5 sm:bottom-4"
        >
          <div
            className="inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold text-white shadow-lg"
            style={{ backgroundColor: tokens.botanical }}
          >
            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.6} />
            <span className="truncate">Copied “{copiedToast}”</span>
          </div>
        </div>
      )}
    </div>
  )
}
