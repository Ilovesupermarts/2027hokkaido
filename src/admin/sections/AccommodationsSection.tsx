import {
  AlertTriangle,
  Banknote,
  BedDouble,
  Calendar,
  Camera,
  Car,
  ExternalLink,
  Footprints,
  Hash,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import type {
  AccommodationInfo,
  BookingCurrency,
  ItineraryBundle,
  ItineraryDay,
  StopPhoto,
  TransitLeg,
} from '../../types/itinerary'
import {
  accommodationToVirtualStop,
  calculateAccommodationTransitLeg,
  formatLodgingDateSummary,
  getAccommodationCoords,
  getAccommodationDateBounds,
  getAccommodationLocationLabel,
  getCoveredDaysForAccommodation,
  normalizeSimpleTransitMode,
  parseAccommodationRooms,
  resolveDayAccommodations,
  serializeAccommodationRooms,
  sortAccommodationsByDate,
} from '../../utils/accommodations'
import {
  DEFAULT_BOOKING_CURRENCY,
  formatBookingCost,
  normalizeBookingCurrency,
} from '../../utils/bookingCost'
import {
  addDaysToIso,
  formatIsoDate,
  parseDisplayDateToIso,
} from '../../utils/dates'
import {
  googleFetchPlacePhotos,
  hasGoogleMapsApiKey,
  parseGoogleMapsUrlOrCoords,
} from '../../utils/googleMaps'
import {
  buildGoogleMapsPlaceUrl,
  type SimpleTransitMode,
} from '../../utils/routing'
import {
  buildStopPhotoFields,
  compressImageUrlToJpegDataUrl,
  getAccommodationPhotos,
  getBookingScreenshots,
  resolveStopImageUrl,
} from '../../utils/stopImages'
import { formatNoOrphans } from '../../utils/typography'
import { BookingCostField } from '../components/BookingCostField'
import { BookingScreenshotUploader } from '../components/BookingScreenshotUploader'
import { FormattedDatePicker } from '../components/FormattedDatePicker'
import {
  LocationAutocomplete,
  type LocationSuggestion,
} from '../components/LocationAutocomplete'
import { StopPhotoPicker } from '../components/StopPhotoPicker'
import { CARD_CLS, INPUT_CLS, LABEL_CLS } from '../ui'

interface AccommodationsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  onOpenPublish?: () => void
}

interface AccommodationDialogState {
  mode: 'add' | 'edit'
  accommodationId?: string
  name: string
  autoName: string
  location: string
  address: string
  city: string
  japaneseName: string
  lat: number | null
  lng: number | null
  googlePlaceId?: string
  headerPhotos: StopPhoto[]
  confirmationNumber: string
  cost: string
  costCurrency: BookingCurrency
  rooms: string[]
  bookingScreenshots: StopPhoto[]
  checkInDate: string
  checkOutDate: string
  defaultTransitMode: SimpleTransitMode
}

const TRANSIT_OPTIONS: {
  mode: SimpleTransitMode
  label: string
  icon: typeof TrainFront
}[] = [
  { mode: 'train', label: 'Train', icon: TrainFront },
  { mode: 'drive', label: 'Car', icon: Car },
  { mode: 'walk', label: 'Walk', icon: Footprints },
]

function pickDefaultLodgingDates(
  days: ItineraryDay[],
  accommodations: AccommodationInfo[],
): { checkInDate: string; checkOutDate: string } {
  const dayIsos = days
    .map((d) => parseDisplayDateToIso(d.date))
    .filter(Boolean)

  // Find the first trip day without an overnight accommodation yet
  for (const day of days) {
    const iso = parseDisplayDateToIso(day.date)
    if (!iso) continue
    const res = resolveDayAccommodations(day, accommodations, days)
    if (!res.endAccommodation) {
      const nextIso = addDaysToIso(iso, 1) ?? iso
      return { checkInDate: iso, checkOutDate: nextIso }
    }
  }

  const firstIso = dayIsos[0] ?? new Date().toISOString().slice(0, 10)
  const nextIso = addDaysToIso(firstIso, 1) ?? firstIso
  return { checkInDate: firstIso, checkOutDate: nextIso }
}

function datesOverlapStay(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  if (!aStart || !bStart) return false
  const effAEnd = aEnd > aStart ? aEnd : (addDaysToIso(aStart, 1) ?? aStart)
  const effBEnd = bEnd > bStart ? bEnd : (addDaysToIso(bStart, 1) ?? bStart)
  return aStart < effBEnd && bStart < effAEnd
}

interface PdfAutofillBannerState {
  running: boolean
  progress?: string
  message?: string
  tone?: 'success' | 'warning' | 'error'
}

function formatPdfAutofillFeedback(
  result: {
    rooms: string[]
    cost: string | null
    costCurrency: BookingCurrency | null
    pdfCount: number
    readablePdfCount: number
    mixedCurrencyNote?: string
  },
  context: 'dialog' | 'card',
): { message: string; tone: 'success' | 'warning' } {
  const pdfLabel = `${result.pdfCount} PDF${result.pdfCount === 1 ? '' : 's'}`
  if (result.readablePdfCount === 0) {
    return {
      tone: 'warning',
      message: `${result.pdfCount === 1 ? 'This PDF looks' : 'These PDFs look'} like scanned images (no selectable text), so room type and cost couldn't be read automatically. Please enter them manually.`,
    }
  }

  const roomCount = result.rooms.length
  const formattedCost =
    result.cost && result.costCurrency
      ? formatBookingCost({
          cost: result.cost,
          costCurrency: result.costCurrency,
        })
      : null

  const parts: string[] = []
  if (roomCount > 0) {
    parts.push(`${roomCount} room${roomCount === 1 ? '' : 's'}`)
  }
  if (formattedCost) {
    parts.push(`total cost ${formattedCost}`)
  }

  if (parts.length === 0) {
    return {
      tone: 'warning',
      message: `Read ${pdfLabel}, but couldn't recognize a room type or S$/¥ cost. Please enter them manually.`,
    }
  }

  const missingNote =
    roomCount === 0
      ? ' (room type not detected — please enter it manually)'
      : !formattedCost
        ? ' (no S$/¥ cost found — please enter cost manually)'
        : ''
  const reviewHint =
    context === 'dialog'
      ? ' Please review and tap Save Changes.'
      : ' Please review the filled details.'
  const mixedSuffix = result.mixedCurrencyNote
    ? ` ${result.mixedCurrencyNote}`
    : ''

  return {
    tone: 'success',
    message: `Auto-filled ${parts.join(' and ')} from ${pdfLabel}${missingNote}.${reviewHint}${mixedSuffix}`,
  }
}

export function AccommodationsSection({
  bundle,
  onChange,
  onOpenPublish,
}: AccommodationsSectionProps) {
  const { days, accommodations } = bundle
  const [dialog, setDialog] = useState<AccommodationDialogState | null>(null)
  const [dialogPdfAutofill, setDialogPdfAutofill] =
    useState<PdfAutofillBannerState | null>(null)
  const [cardPdfAutofillById, setCardPdfAutofillById] = useState<
    Record<string, PdfAutofillBannerState>
  >({})
  const localPdfFilesRef = useRef<Map<string, Blob>>(new Map())
  const [recalculating, setRecalculating] = useState(false)
  const [bulkCrawlMenuOpen, setBulkCrawlMenuOpen] = useState(false)
  const bulkMenuRef = useRef<HTMLDivElement>(null)
  const bulkAbortRef = useRef<AbortController | null>(null)
  const [bulkPhotoState, setBulkPhotoState] = useState<{
    running: boolean
    completed: number
    total: number
    updated: number
    currentLabel: string
    message: string | null
    error: string | null
  } | null>(null)

  const sortedAccommodations = useMemo(
    () => sortAccommodationsByDate(accommodations, days),
    [accommodations, days],
  )

  const missingPhotosCount = useMemo(
    () =>
      sortedAccommodations.filter((acc) => getAccommodationPhotos(acc).length === 0)
        .length,
    [sortedAccommodations],
  )

  const firstDayRegion = days[0]?.region || 'Hokkaido'

  // Close modal on Escape
  useEffect(() => {
    if (!dialog) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDialog(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialog])

  useEffect(() => {
    if (!bulkCrawlMenuOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      if (
        bulkMenuRef.current &&
        !bulkMenuRef.current.contains(e.target as Node)
      ) {
        setBulkCrawlMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handlePointerDown)
    return () => window.removeEventListener('mousedown', handlePointerDown)
  }, [bulkCrawlMenuOpen])

  useEffect(() => {
    return () => {
      bulkAbortRef.current?.abort()
    }
  }, [])

  const handleBulkCrawlPhotos = async (scope: 'missing' | 'all') => {
    setBulkCrawlMenuOpen(false)
    if (!hasGoogleMapsApiKey()) {
      setBulkPhotoState({
        running: false,
        completed: 0,
        total: 0,
        updated: 0,
        currentLabel: '',
        message: null,
        error:
          'Add your Google Maps API key in Publish & Sync first to auto-crawl Google Maps photos.',
      })
      return
    }

    const queue = sortedAccommodations.filter(
      (acc) => scope === 'all' || getAccommodationPhotos(acc).length === 0,
    )

    if (queue.length === 0) {
      setBulkPhotoState({
        running: false,
        completed: 0,
        total: 0,
        updated: 0,
        currentLabel: '',
        message: 'Every accommodation already has a header photo!',
        error: null,
      })
      return
    }

    bulkAbortRef.current?.abort()
    const controller = new AbortController()
    bulkAbortRef.current = controller

    let updated = 0
    let firstError: string | null = null

    setBulkPhotoState({
      running: true,
      completed: 0,
      total: queue.length,
      updated: 0,
      currentLabel: queue[0].name,
      message: null,
      error: null,
    })

    for (let i = 0; i < queue.length; i += 1) {
      if (controller.signal.aborted) break
      const acc = queue[i]
      setBulkPhotoState((prev) =>
        prev
          ? {
              ...prev,
              completed: i,
              currentLabel: acc.name,
            }
          : null,
      )

      const coords = getAccommodationCoords(acc, days)
      const res = await googleFetchPlacePhotos(
        {
          placeId: coords?.googlePlaceId ?? acc.googlePlaceId,
          title: acc.name,
          japaneseName: acc.japaneseName,
          location: getAccommodationLocationLabel(acc),
          lat: coords?.lat,
          lng: coords?.lng,
        },
        {
          maxPhotos: 4,
          maxWidthPx: 1200,
          signal: controller.signal,
        },
      )

      if (controller.signal.aborted) break

      const bestPhoto = res.photos[0]
      if (bestPhoto) {
        const captured = await compressImageUrlToJpegDataUrl(
          bestPhoto.photoUri,
          { maxWidth: 960, quality: 0.78 },
        )
        const attribution = bestPhoto.authorName
          ? `Photo · ${bestPhoto.authorName} (Google Maps)`
          : 'Photo · Google Maps'
        const finalUrl = captured ?? bestPhoto.photoUri
        updated += 1
        onChange((prev) => ({
          ...prev,
          accommodations: prev.accommodations.map((curr) =>
            curr.id === acc.id
              ? {
                  ...curr,
                  googlePlaceId: res.placeId || curr.googlePlaceId,
                  ...buildStopPhotoFields(
                    [
                      {
                        url: finalUrl,
                        alt: curr.headerImageAlt || curr.name,
                        attribution,
                      },
                    ],
                    curr.name,
                  ),
                }
              : curr,
          ),
        }))
      } else if (res.error && !firstError) {
        firstError = res.error
      }

      setBulkPhotoState((prev) =>
        prev
          ? {
              ...prev,
              completed: i + 1,
              updated,
            }
          : null,
      )
    }

    if (controller.signal.aborted) {
      setBulkPhotoState({
        running: false,
        completed: updated,
        total: queue.length,
        updated,
        currentLabel: '',
        message: `Cancelled. Updated ${updated} accommodation photo${updated === 1 ? '' : 's'} so far.`,
        error: null,
      })
      return
    }

    setBulkPhotoState({
      running: false,
      completed: queue.length,
      total: queue.length,
      updated,
      currentLabel: '',
      message:
        updated > 0
          ? `Crawled Google Maps and updated ${updated} of ${queue.length} accommodation photo${queue.length === 1 ? '' : 's'}. Click "Update Main Site" to save and publish them.`
          : null,
      error:
        updated === 0
          ? firstError ||
            'Could not find Google Maps photos for those accommodations.'
          : null,
    })
  }

  const recalculateAffectedDays = async (
    nextAccommodations: AccommodationInfo[],
    targetAccId: string | null,
    overrideModeForTarget: boolean,
  ) => {
    const tasks: Promise<{
      dayId: string
      side: 'start' | 'end'
      leg: TransitLeg | null
    }>[] = []

    for (const day of days) {
      if (day.stops.length === 0) continue
      const prevRes = resolveDayAccommodations(day, accommodations, days)
      const nextRes = resolveDayAccommodations(day, nextAccommodations, days)

      const firstStop = day.stops[0]
      const lastStop = day.stops[day.stops.length - 1]

      const startChanged =
        prevRes.startAccommodation?.id !== nextRes.startAccommodation?.id ||
        (targetAccId !== null && nextRes.startAccommodation?.id === targetAccId)

      if (startChanged) {
        if (nextRes.startAccommodation) {
          const acc = nextRes.startAccommodation
          const mode =
            overrideModeForTarget || !day.startAccommodationTransit
              ? normalizeSimpleTransitMode(acc.defaultTransitMode)
              : normalizeSimpleTransitMode(day.startAccommodationTransit.mode)
          tasks.push(
            calculateAccommodationTransitLeg(
              acc,
              firstStop,
              'from-acc',
              mode,
              days,
            ).then((leg) => ({ dayId: day.id, side: 'start', leg })),
          )
        } else {
          tasks.push(Promise.resolve({ dayId: day.id, side: 'start', leg: null }))
        }
      }

      const endChanged =
        prevRes.endAccommodation?.id !== nextRes.endAccommodation?.id ||
        (targetAccId !== null && nextRes.endAccommodation?.id === targetAccId)

      if (endChanged) {
        if (nextRes.endAccommodation) {
          const acc = nextRes.endAccommodation
          const mode =
            overrideModeForTarget || !day.endAccommodationTransit
              ? normalizeSimpleTransitMode(acc.defaultTransitMode)
              : normalizeSimpleTransitMode(day.endAccommodationTransit.mode)
          tasks.push(
            calculateAccommodationTransitLeg(
              acc,
              lastStop,
              'to-acc',
              mode,
              days,
            ).then((leg) => ({ dayId: day.id, side: 'end', leg })),
          )
        } else {
          tasks.push(Promise.resolve({ dayId: day.id, side: 'end', leg: null }))
        }
      }
    }

    if (tasks.length === 0) return

    setRecalculating(true)
    try {
      const results = await Promise.all(tasks)
      const updatesByDay = new Map<
        string,
        { start?: TransitLeg | null; end?: TransitLeg | null }
      >()
      for (const r of results) {
        const entry = updatesByDay.get(r.dayId) ?? {}
        if (r.side === 'start') entry.start = r.leg
        else entry.end = r.leg
        updatesByDay.set(r.dayId, entry)
      }

      onChange((prev) => ({
        ...prev,
        days: prev.days.map((d) => {
          const u = updatesByDay.get(d.id)
          if (!u) return d
          return {
            ...d,
            startAccommodationTransit:
              u.start !== undefined
                ? u.start
                  ? {
                      ...u.start,
                      ...(d.startAccommodationTransit?.setOffTime
                        ? { setOffTime: d.startAccommodationTransit.setOffTime }
                        : {}),
                    }
                  : undefined
                : d.startAccommodationTransit,
            endAccommodationTransit:
              u.end !== undefined
                ? u.end
                  ? {
                      ...u.end,
                      ...(d.endAccommodationTransit?.setOffTime
                        ? { setOffTime: d.endAccommodationTransit.setOffTime }
                        : {}),
                    }
                  : undefined
                : d.endAccommodationTransit,
          }
        }),
      }))
    } finally {
      setRecalculating(false)
    }
  }

  const openAddDialog = () => {
    const defaults = pickDefaultLodgingDates(days, accommodations)
    setDialogPdfAutofill(null)
    setDialog({
      mode: 'add',
      name: '',
      autoName: '',
      location: '',
      address: '',
      city: '',
      japaneseName: '',
      lat: null,
      lng: null,
      googlePlaceId: undefined,
      headerPhotos: [],
      confirmationNumber: '',
      cost: '',
      costCurrency: DEFAULT_BOOKING_CURRENCY,
      rooms: [''],
      bookingScreenshots: [],
      checkInDate: defaults.checkInDate,
      checkOutDate: defaults.checkOutDate,
      defaultTransitMode: 'train',
    })
  }

  const openEditDialog = (acc: AccommodationInfo) => {
    const bounds = getAccommodationDateBounds(acc, days)
    const coords = getAccommodationCoords(acc, days)
    const loc = getAccommodationLocationLabel(acc)
    const parsedRooms = parseAccommodationRooms(acc.bookingNotes)
    setDialogPdfAutofill(null)
    setDialog({
      mode: 'edit',
      accommodationId: acc.id,
      name: acc.name,
      autoName: acc.name,
      location: loc,
      address: acc.address,
      city: acc.city,
      japaneseName: acc.japaneseName,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      googlePlaceId: coords?.googlePlaceId ?? acc.googlePlaceId,
      headerPhotos: getAccommodationPhotos(acc),
      confirmationNumber: acc.confirmationNumber ?? '',
      cost: acc.cost ?? '',
      costCurrency: normalizeBookingCurrency(acc.costCurrency),
      rooms: parsedRooms.rooms.length > 0 ? parsedRooms.rooms : [''],
      bookingScreenshots: getBookingScreenshots(
        acc.bookingScreenshots,
        acc.name,
      ),
      checkInDate: bounds.checkInIso,
      checkOutDate: bounds.checkOutIso || bounds.checkInIso,
      defaultTransitMode: normalizeSimpleTransitMode(acc.defaultTransitMode),
    })
  }

  const handleAutofillDialogFromPdfs = async (
    attachments: StopPhoto[],
    uploadedPairs?: { file: File; attachment: StopPhoto }[],
  ) => {
    if (uploadedPairs) {
      for (const pair of uploadedPairs) {
        localPdfFilesRef.current.set(pair.attachment.url, pair.file)
      }
    }
    const pdfCount = attachments.filter((shot) => shot.kind === 'pdf').length
    if (pdfCount === 0) return

    setDialogPdfAutofill({
      running: true,
      progress:
        pdfCount > 1
          ? `Reading ${pdfCount} PDFs for room types & cost...`
          : 'Reading room details & cost from PDF...',
    })
    try {
      const { readHotelBookingFromPdfAttachments } = await import(
        '../../utils/bookingPdfReader'
      )
      const result = await readHotelBookingFromPdfAttachments(attachments, {
        hotelName: dialog?.name,
        localFilesByUrl: localPdfFilesRef.current,
        onProgress: (progress) =>
          setDialogPdfAutofill((prev) =>
            prev?.running ? { ...prev, progress } : prev,
          ),
      })

      if (result.rooms.length > 0 || (result.cost && result.costCurrency)) {
        setDialog((prev) => {
          if (!prev) return null
          return {
            ...prev,
            rooms: result.rooms.length > 0 ? result.rooms : prev.rooms,
            cost: result.cost ?? prev.cost,
            costCurrency: result.costCurrency ?? prev.costCurrency,
          }
        })
      }

      const feedback = formatPdfAutofillFeedback(result, 'dialog')
      setDialogPdfAutofill({
        running: false,
        message: feedback.message,
        tone: feedback.tone,
      })
    } catch (err) {
      setDialogPdfAutofill({
        running: false,
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not read room details from the uploaded PDF.',
      })
    }
  }

  const handleAutofillCardFromPdfs = async (
    acc: AccommodationInfo,
    attachments: StopPhoto[],
    uploadedPairs?: { file: File; attachment: StopPhoto }[],
  ) => {
    if (uploadedPairs) {
      for (const pair of uploadedPairs) {
        localPdfFilesRef.current.set(pair.attachment.url, pair.file)
      }
    }
    const pdfCount = attachments.filter((shot) => shot.kind === 'pdf').length
    if (pdfCount === 0) return

    setCardPdfAutofillById((prev) => ({
      ...prev,
      [acc.id]: {
        running: true,
        progress:
          pdfCount > 1
            ? `Reading ${pdfCount} PDFs...`
            : 'Reading rooms & cost from PDF...',
      },
    }))
    try {
      const { readHotelBookingFromPdfAttachments } = await import(
        '../../utils/bookingPdfReader'
      )
      const result = await readHotelBookingFromPdfAttachments(attachments, {
        hotelName: acc.name,
        localFilesByUrl: localPdfFilesRef.current,
        onProgress: (progress) =>
          setCardPdfAutofillById((prev) => ({
            ...prev,
            [acc.id]: { running: true, progress },
          })),
      })

      const nextNotes =
        result.rooms.length > 0
          ? serializeAccommodationRooms(result.rooms)
          : undefined
      if (nextNotes || (result.cost && result.costCurrency)) {
        onChange((prev) => ({
          ...prev,
          accommodations: prev.accommodations.map((a) =>
            a.id === acc.id
              ? {
                  ...a,
                  ...(nextNotes ? { bookingNotes: nextNotes } : {}),
                  ...(result.cost && result.costCurrency
                    ? { cost: result.cost, costCurrency: result.costCurrency }
                    : {}),
                }
              : a,
          ),
        }))
      }

      const feedback = formatPdfAutofillFeedback(result, 'card')
      setCardPdfAutofillById((prev) => ({
        ...prev,
        [acc.id]: {
          running: false,
          message: feedback.message,
          tone: feedback.tone,
        },
      }))
    } catch (err) {
      setCardPdfAutofillById((prev) => ({
        ...prev,
        [acc.id]: {
          running: false,
          tone: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Could not read room details from the uploaded PDF.',
        },
      }))
    }
  }

  const handleRoomChange = (index: number, value: string) => {
    setDialog((prev) => {
      if (!prev) return null
      const nextRooms = [...prev.rooms]
      nextRooms[index] = value
      return { ...prev, rooms: nextRooms }
    })
  }

  const handleAddRoom = () => {
    let nextIndex = 1
    setDialog((prev) => {
      if (!prev) return null
      nextIndex = prev.rooms.length + 1
      return { ...prev, rooms: [...prev.rooms, ''] }
    })
    window.requestAnimationFrame(() => {
      const nextInput = document.getElementById(
        `acc-dialog-room-${nextIndex}`,
      ) as HTMLInputElement | null
      nextInput?.focus()
    })
  }

  const handleRemoveRoom = (index: number) => {
    setDialog((prev) => {
      if (!prev) return null
      const nextRooms = prev.rooms.filter((_, i) => i !== index)
      return { ...prev, rooms: nextRooms.length > 0 ? nextRooms : [''] }
    })
  }

  const handleSelectLocation = (place: LocationSuggestion) => {
    setDialog((prev) => {
      if (!prev) return null
      const shouldUpdateName =
        !prev.name.trim() || prev.name.trim() === prev.autoName.trim()
      const derivedCity =
        place.subtitle
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)[0] ?? prev.city
      return {
        ...prev,
        location: place.fullLabel,
        address: place.subtitle || place.fullLabel,
        city: derivedCity,
        japaneseName: place.jpName ?? prev.japaneseName,
        lat: place.lat,
        lng: place.lng,
        googlePlaceId: place.googlePlaceId,
        name: shouldUpdateName ? place.name : prev.name,
        autoName: place.name,
      }
    })
  }

  const handleSaveDialog = (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialog) return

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
    const cleanName =
      dialog.name.trim() || cleanLocation.split(',')[0]?.trim() || ''
    if (!cleanName || !dialog.checkInDate) return

    const safeCheckOut =
      dialog.checkOutDate && dialog.checkOutDate >= dialog.checkInDate
        ? dialog.checkOutDate
        : dialog.checkInDate

    const summary = formatLodgingDateSummary(dialog.checkInDate, safeCheckOut)
    const existing =
      dialog.mode === 'edit' && dialog.accommodationId
        ? accommodations.find((a) => a.id === dialog.accommodationId)
        : null

    const savedId = existing?.id ?? `acc-${Date.now()}`
    const modeChanged =
      !existing ||
      normalizeSimpleTransitMode(existing.defaultTransitMode) !==
        dialog.defaultTransitMode
    const photoFields = buildStopPhotoFields(dialog.headerPhotos, cleanName)
    const normalizedScreenshots = getBookingScreenshots(
      dialog.bookingScreenshots,
      cleanName,
    )
    const cleanConfirmation = dialog.confirmationNumber.trim()
    const cleanCost = dialog.cost.trim()
    const cleanBookingNotes = serializeAccommodationRooms(dialog.rooms)

    const nextAcc: AccommodationInfo = {
      id: savedId,
      name: cleanName,
      japaneseName: dialog.japaneseName || existing?.japaneseName || '',
      city: dialog.city || existing?.city || '',
      nights: summary.nights,
      dates: summary.dates,
      checkIn: existing?.checkIn || '15:00',
      checkOut: existing?.checkOut || '11:00',
      checkInDate: dialog.checkInDate,
      checkOutDate: safeCheckOut,
      location: cleanLocation || cleanName,
      address: dialog.address || cleanLocation || existing?.address || '',
      lat: dialog.lat ?? resolvedPaste?.lat ?? undefined,
      lng: dialog.lng ?? resolvedPaste?.lng ?? undefined,
      googlePlaceId: dialog.googlePlaceId,
      ...photoFields,
      confirmationNumber: cleanConfirmation || undefined,
      cost: cleanCost || undefined,
      costCurrency: cleanCost ? dialog.costCurrency : undefined,
      bookingNotes: cleanBookingNotes,
      bookingScreenshots:
        normalizedScreenshots.length > 0 ? normalizedScreenshots : undefined,
      defaultTransitMode: dialog.defaultTransitMode,
      familyPerk: existing?.familyPerk || '',
      status: existing?.status || 'booked',
      stopId: existing?.stopId || '',
    }

    const nextList = sortAccommodationsByDate(
      existing
        ? accommodations.map((a) => (a.id === savedId ? nextAcc : a))
        : [...accommodations, nextAcc],
      days,
    )

    onChange((prev) => ({
      ...prev,
      accommodations: nextList,
      days: prev.days.map((d) => {
        const res = resolveDayAccommodations(d, nextList, prev.days)
        return {
          ...d,
          overnightBase: res.headerAccommodation?.name ?? '',
          startAccommodationTransit: res.startAccommodation
            ? d.startAccommodationTransit
            : undefined,
          endAccommodationTransit: res.endAccommodation
            ? d.endAccommodationTransit
            : undefined,
        }
      }),
    }))

    setDialog(null)
    void recalculateAffectedDays(nextList, savedId, modeChanged)
  }

  const handleQuickScreenshotsChange = (
    acc: AccommodationInfo,
    nextScreenshots: StopPhoto[],
  ) => {
    const cleaned = getBookingScreenshots(nextScreenshots, acc.name)
    onChange((prev) => ({
      ...prev,
      accommodations: prev.accommodations.map((a) =>
        a.id === acc.id
          ? {
              ...a,
              bookingScreenshots: cleaned.length > 0 ? cleaned : undefined,
            }
          : a,
      ),
    }))
  }

  const handleQuickTransitModeChange = (
    acc: AccommodationInfo,
    mode: SimpleTransitMode,
  ) => {
    const nextList = accommodations.map((a) =>
      a.id === acc.id ? { ...a, defaultTransitMode: mode } : a,
    )
    onChange((prev) => ({
      ...prev,
      accommodations: nextList,
    }))
    void recalculateAffectedDays(nextList, acc.id, true)
  }

  const handleDeleteAccommodation = (acc: AccommodationInfo) => {
    const confirmed = window.confirm(
      `Remove accommodation "${acc.name}" (${acc.dates || 'lodging'})?`,
    )
    if (!confirmed) return

    const nextList = accommodations.filter((a) => a.id !== acc.id)
    onChange((prev) => ({
      ...prev,
      accommodations: nextList,
      days: prev.days.map((d) => {
        const res = resolveDayAccommodations(d, nextList, prev.days)
        return {
          ...d,
          overnightBase: res.headerAccommodation?.name ?? '',
          startAccommodationTransit: res.startAccommodation
            ? d.startAccommodationTransit
            : undefined,
          endAccommodationTransit: res.endAccommodation
            ? d.endAccommodationTransit
            : undefined,
        }
      }),
    }))
    void recalculateAffectedDays(nextList, null, false)
  }

  // Live preview inside modal dialog
  const dialogPreview = useMemo(() => {
    if (!dialog || !dialog.checkInDate) return null
    const safeOut =
      dialog.checkOutDate && dialog.checkOutDate >= dialog.checkInDate
        ? dialog.checkOutDate
        : dialog.checkInDate
    const summary = formatLodgingDateSummary(dialog.checkInDate, safeOut)
    const mockAcc: AccommodationInfo = {
      id: dialog.accommodationId ?? 'preview',
      name: dialog.name || 'Accommodation',
      japaneseName: '',
      city: dialog.city,
      nights: summary.nights,
      dates: summary.dates,
      checkIn: '15:00',
      checkOut: '11:00',
      checkInDate: dialog.checkInDate,
      checkOutDate: safeOut,
      address: dialog.address,
      familyPerk: '',
      status: 'booked',
      stopId: '',
    }
    const covered = getCoveredDaysForAccommodation(mockAcc, days)
    const overlapping = accommodations.filter((other) => {
      if (other.id === dialog.accommodationId) return false
      const b = getAccommodationDateBounds(other, days)
      return datesOverlapStay(
        dialog.checkInDate,
        safeOut,
        b.checkInIso,
        b.checkOutIso,
      )
    })
    return { summary, covered, overlapping }
  }, [dialog, days, accommodations])

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#111827] sm:text-base">
              Accommodation ({sortedAccommodations.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Add hotels or ryokans with lodging dates, photos, booking
              screenshots, and preferred transit mode. Each stay appears under
              the daily title, in the itinerary, and under Bookings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {recalculating && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-[11px] font-semibold text-[#475569]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E7A6E]" />
                <span>Updating transit times...</span>
              </span>
            )}

            {sortedAccommodations.length > 0 && (
              <div ref={bulkMenuRef} className="relative">
                <button
                  id="admin-crawl-acc-photos-btn"
                  type="button"
                  disabled={Boolean(bulkPhotoState?.running)}
                  onClick={() => setBulkCrawlMenuOpen((open) => !open)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-2 text-xs font-semibold text-[#1B365D] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
                  title="Auto-crawl Google Maps photos for accommodations"
                >
                  {bulkPhotoState?.running ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E7A6E]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#1E7A6E]" />
                  )}
                  <span>Crawl Google Maps Photos</span>
                </button>

                {bulkCrawlMenuOpen && (
                  <div className="absolute right-0 z-30 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DCE2EC] bg-white p-1.5 shadow-xl">
                    <div className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                      Auto-Pick Best Landscape Photo
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleBulkCrawlPhotos('missing')}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#111827] hover:bg-slate-100"
                    >
                      <span>Fill missing accommodations</span>
                      <span className="font-mono-code text-[10px] text-[#64748B]">
                        {missingPhotosCount}
                      </span>
                    </button>
                    <div className="my-1 border-t border-[#F1F5F9]" />
                    <button
                      type="button"
                      onClick={() => void handleBulkCrawlPhotos('all')}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#475569] hover:bg-slate-100"
                    >
                      <span>Refresh all accommodations</span>
                      <span className="font-mono-code text-[10px] text-[#64748B]">
                        {sortedAccommodations.length}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              id="admin-add-accommodation-btn"
              type="button"
              onClick={openAddDialog}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#176158]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Accommodation</span>
            </button>
          </div>
        </div>

        {bulkPhotoState && (
          <div
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              bulkPhotoState.error
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : bulkPhotoState.running
                  ? 'border-sky-200 bg-sky-50 text-sky-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              {bulkPhotoState.running ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
              ) : (
                <Camera className="h-4 w-4 shrink-0" />
              )}
              <span className="min-w-0">
                {bulkPhotoState.running
                  ? `Crawling Google Maps photos (${bulkPhotoState.completed + 1} / ${bulkPhotoState.total}): ${bulkPhotoState.currentLabel}...`
                  : bulkPhotoState.error || bulkPhotoState.message}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {bulkPhotoState.error &&
                !hasGoogleMapsApiKey() &&
                onOpenPublish && (
                  <button
                    type="button"
                    onClick={onOpenPublish}
                    className="rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
                  >
                    Open Publish &amp; Sync
                  </button>
                )}
              {bulkPhotoState.running ? (
                <button
                  type="button"
                  onClick={() => bulkAbortRef.current?.abort()}
                  className="rounded-lg border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setBulkPhotoState(null)}
                  className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
                  aria-label="Dismiss photo crawl status"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Accommodation Cards */}
      {sortedAccommodations.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1B365D]/8 text-[#1B365D]">
            <BedDouble className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-bold text-[#111827]">
            No accommodations added yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#64748B]">
            Search your hotel or ryokan with Google Maps suggestions and choose
            check-in &amp; check-out dates to link lodging to your itinerary
            days.
          </p>
          <button
            type="button"
            onClick={openAddDialog}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142947]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Accommodation</span>
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {sortedAccommodations.map((acc) => {
            const bounds = getAccommodationDateBounds(acc, days)
            const inFmt = bounds.checkInIso
              ? formatIsoDate(bounds.checkInIso)
              : null
            const outFmt = bounds.checkOutIso
              ? formatIsoDate(bounds.checkOutIso)
              : null
            const summary = bounds.checkInIso
              ? formatLodgingDateSummary(bounds.checkInIso, bounds.checkOutIso)
              : { dates: acc.dates, nights: acc.nights, nightCount: 0 }
            const locLabel = getAccommodationLocationLabel(acc)
            const coords = getAccommodationCoords(acc, days)
            const covered = getCoveredDaysForAccommodation(acc, days)
            const activeMode = normalizeSimpleTransitMode(
              acc.defaultTransitMode,
            )
            const virtualStop = accommodationToVirtualStop(
              acc,
              'acc-list',
              days,
            )
            const accPhotos = getAccommodationPhotos(acc)
            const coverPhoto = accPhotos[0]
            const formattedCost = formatBookingCost(acc)

            return (
              <article
                key={acc.id}
                className="rounded-2xl border border-[#E5E9F0] bg-white px-4 py-3.5 shadow-2xs transition-colors hover:border-slate-300"
              >
                {/* Header: Icon + Name + Nights & Cost badges */}
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1B365D]/10 text-[#1B365D]">
                    <BedDouble className="h-4 w-4" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="text-sm leading-snug font-bold text-[#111827]">
                      {formatNoOrphans(acc.name, { mode: 'title' })}
                    </h3>
                    {summary.nights && (
                      <span className="shrink-0 rounded-md bg-[#1E7A6E]/10 px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-[#1E7A6E]">
                        {summary.nights}
                      </span>
                    )}
                    {formattedCost && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-amber-800 ring-1 ring-amber-200/80">
                        <Banknote className="h-2.5 w-2.5 shrink-0" />
                        <span>{formattedCost}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Full-width Lodging Dates */}
                <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#334155]">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#1B365D]" />
                  <span>
                    {inFmt && outFmt
                      ? `${inFmt.date} → ${outFmt.date}`
                      : summary.dates || 'No dates selected'}
                  </span>
                </div>

                {/* Full-width Location / Address */}
                {locLabel && (
                  <div className="mt-1.5 flex items-start gap-1.5 text-xs text-[#64748B]">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E7A6E]" />
                    <span className="min-w-0 break-words text-pretty">
                      {formatNoOrphans(locLabel, { mode: 'body' })}
                    </span>
                  </div>
                )}

                {!coords && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>
                      Pick from the map dropdown to enable automatic transit
                      times
                    </span>
                  </div>
                )}

                {/* Full-width Linked Itinerary Days */}
                {(covered.stayDays.length > 0 || covered.checkoutDay) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {covered.stayDays.map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-[#334155]"
                      >
                        Day {d.dayNumber} · {d.shortDate}
                      </span>
                    ))}
                    {covered.checkoutDay && (
                      <span className="inline-flex items-center rounded-md border border-dashed border-[#CBD5E1] bg-white px-2 py-0.5 font-mono-code text-[10.5px] font-medium text-[#64748B]">
                        Check-out: Day {covered.checkoutDay.dayNumber} ·{' '}
                        {covered.checkoutDay.shortDate}
                      </span>
                    )}
                  </div>
                )}

                {/* Booking Reference & Room Details (if filled) */}
                {(acc.confirmationNumber?.trim() || acc.bookingNotes?.trim()) && (() => {
                  const parsedRooms = parseAccommodationRooms(acc.bookingNotes)
                  return (
                    <div className="mt-2 space-y-1.5">
                      {acc.confirmationNumber?.trim() && (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE8EB] bg-[#F4FAFB] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E]">
                          <Hash className="h-3 w-3 shrink-0" />
                          <span>Ref: {acc.confirmationNumber.trim()}</span>
                        </div>
                      )}
                      {parsedRooms.structured && parsedRooms.rooms.length > 0 ? (
                        <div className="space-y-1">
                          {parsedRooms.rooms.map((roomText, rIdx) => (
                            <div
                              key={rIdx}
                              className="flex items-start gap-2 text-xs text-[#475569]"
                            >
                              <span className="shrink-0 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10.5px] font-bold text-[#334155]">
                                Room {rIdx + 1}
                              </span>
                              <span className="min-w-0 break-words pt-0.5">
                                {roomText}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        acc.bookingNotes?.trim() && (
                          <div className="flex items-start gap-1.5 text-xs text-[#475569]">
                            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                            <span className="min-w-0 break-words whitespace-pre-line">
                              {acc.bookingNotes.trim()}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  )
                })()}

                {/* Accommodation Cover Photo Preview */}
                {coverPhoto && resolveStopImageUrl(coverPhoto.url) && (
                  <div className="mt-2.5">
                    <div className="relative overflow-hidden rounded-xl border border-[#E5E9F0] bg-slate-100">
                      <StopPhotoImg
                        rawUrl={coverPhoto.url}
                        alt={coverPhoto.alt?.trim() || acc.name}
                        loading="lazy"
                        className="aspect-[16/9] max-h-44 w-full object-cover"
                      />
                      {accPhotos.length > 1 && (
                        <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white backdrop-blur-xs">
                          {accPhotos.length} photos
                        </span>
                      )}
                      {coverPhoto.attribution?.trim() && (
                        <span className="pointer-events-none absolute right-2 bottom-2 max-w-[85%] truncate rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/95">
                          {coverPhoto.attribution.trim()}
                        </span>
                      )}
                    </div>
                    {accPhotos.length > 1 && (
                      <div className="mt-1.5 flex items-center justify-center gap-1">
                        {accPhotos.map((_, pIdx) => (
                          <span
                            key={pIdx}
                            className={`block h-1.5 rounded-full ${
                              pIdx === 0
                                ? 'w-3.5 bg-[#1E7A6E]'
                                : 'w-1.5 bg-slate-300'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Booking Confirmation Screenshot Uploader */}
                <div className="mt-3 space-y-2">
                  <BookingScreenshotUploader
                    compact
                    screenshots={acc.bookingScreenshots ?? []}
                    bookingLabel={acc.name}
                    onChange={(nextShots) =>
                      handleQuickScreenshotsChange(acc, nextShots)
                    }
                    onPdfFilesUploaded={(uploaded, allShots) => {
                      void handleAutofillCardFromPdfs(acc, allShots, uploaded)
                    }}
                    onOpenPublishSettings={onOpenPublish}
                  />

                  {(() => {
                    const cardPdfs = (acc.bookingScreenshots ?? []).filter(
                      (s) => s.kind === 'pdf',
                    )
                    const cardStatus = cardPdfAutofillById[acc.id]
                    if (cardPdfs.length === 0 && !cardStatus) return null
                    return (
                      <div className="space-y-1.5">
                        {cardPdfs.length > 0 && (
                          <button
                            type="button"
                            disabled={Boolean(cardStatus?.running)}
                            onClick={() =>
                              void handleAutofillCardFromPdfs(
                                acc,
                                acc.bookingScreenshots ?? [],
                              )
                            }
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#1E7A6E]/35 bg-[#1E7A6E]/8 px-3 py-1.5 text-xs font-semibold text-[#1E7A6E] transition-colors hover:bg-[#1E7A6E]/14 disabled:opacity-60 sm:min-h-[34px]"
                          >
                            {cardStatus?.running ? (
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>
                              {cardStatus?.running
                                ? cardStatus.progress || 'Reading PDF...'
                                : `Auto-fill Rooms & Cost from ${
                                    cardPdfs.length === 1
                                      ? 'PDF'
                                      : `${cardPdfs.length} PDFs`
                                  }`}
                            </span>
                          </button>
                        )}

                        {cardStatus && !cardStatus.running && cardStatus.message && (
                          <div
                            role="status"
                            className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] leading-snug ${
                              cardStatus.tone === 'error'
                                ? 'border-red-200 bg-red-50 text-red-800'
                                : cardStatus.tone === 'warning'
                                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            }`}
                          >
                            <span className="min-w-0">{cardStatus.message}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setCardPdfAutofillById((prev) => {
                                  const next = { ...prev }
                                  delete next[acc.id]
                                  return next
                                })
                              }
                              className="shrink-0 rounded p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100"
                              aria-label="Dismiss PDF auto-fill message"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })()}
                </div>

                {/* Footer: Transit Mode & Card Actions */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {TRANSIT_OPTIONS.map((opt) => {
                      const Icon = opt.icon
                      const selected = activeMode === opt.mode
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          disabled={recalculating}
                          onClick={() =>
                            handleQuickTransitModeChange(acc, opt.mode)
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                            selected
                              ? 'bg-[#1B365D] text-white shadow-2xs'
                              : 'border border-[#E2E8F0] bg-[#FAFBFD] text-[#475569] hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          <span>{opt.label}</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    {coords && (
                      <a
                        href={buildGoogleMapsPlaceUrl(virtualStop)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1B365D] hover:bg-slate-100"
                        title="Open in Google Maps"
                      >
                        <span>Maps</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditDialog(acc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E9F0] bg-[#FAFBFD] px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:bg-slate-100"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAccommodation(acc)}
                      className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                      title="Delete accommodation"
                      aria-label={`Delete ${acc.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Add / Edit Accommodation Modal Dialog */}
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
            aria-labelledby="acc-dialog-title"
            className="my-auto w-full max-w-2xl rounded-2xl border border-[#E5E9F0] bg-white p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h3
                  id="acc-dialog-title"
                  className="text-base font-bold text-[#111827]"
                >
                  {dialog.mode === 'add'
                    ? 'Add Accommodation'
                    : 'Edit Accommodation'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Search your hotel or ryokan from Google Maps suggestions, set
                  lodging dates, and crawl or pick photos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDialog} className="mt-4 space-y-4">
              {/* Location Search (same LocationAutocomplete with GMap suggestions) */}
              <div>
                <label
                  htmlFor="acc-dialog-location-input"
                  className={LABEL_CLS}
                >
                  Search Accommodation (Google Maps)
                </label>
                <LocationAutocomplete
                  id="acc-dialog-location-input"
                  value={dialog.location}
                  hasCoordinates={dialog.lat !== null && dialog.lng !== null}
                  biasCity={dialog.city || firstDayRegion}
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
                  onSelectLocation={handleSelectLocation}
                  placeholder="Search hotel, ryokan, paste Google Maps link, or lat, lng..."
                />
              </div>

              {/* Display Name */}
              <div>
                <label htmlFor="acc-dialog-name-input" className={LABEL_CLS}>
                  Accommodation Name
                </label>
                <input
                  id="acc-dialog-name-input"
                  type="text"
                  required
                  value={dialog.name}
                  onChange={(e) =>
                    setDialog((prev) =>
                      prev ? { ...prev, name: e.target.value } : null,
                    )
                  }
                  placeholder="e.g. JR Tower Hotel Nikko Sapporo"
                  className={INPUT_CLS}
                />
              </div>

              {/* Lodging Dates */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="acc-dialog-checkin" className={LABEL_CLS}>
                    Check-in Date
                  </label>
                  <FormattedDatePicker
                    id="acc-dialog-checkin"
                    isoValue={dialog.checkInDate}
                    onChange={(iso) =>
                      setDialog((prev) => {
                        if (!prev) return null
                        const nextOut =
                          !prev.checkOutDate || prev.checkOutDate <= iso
                            ? (addDaysToIso(iso, 1) ?? iso)
                            : prev.checkOutDate
                        return {
                          ...prev,
                          checkInDate: iso,
                          checkOutDate: nextOut,
                        }
                      })
                    }
                    placeholder="Select check-in date"
                  />
                </div>

                <div>
                  <label htmlFor="acc-dialog-checkout" className={LABEL_CLS}>
                    Check-out Date
                  </label>
                  <FormattedDatePicker
                    id="acc-dialog-checkout"
                    isoValue={dialog.checkOutDate}
                    onChange={(iso) =>
                      setDialog((prev) =>
                        prev
                          ? {
                              ...prev,
                              checkOutDate:
                                prev.checkInDate && iso < prev.checkInDate
                                  ? prev.checkInDate
                                  : iso,
                            }
                          : null,
                      )
                    }
                    placeholder="Select check-out date"
                  />
                </div>
              </div>

              {/* Live Lodging Summary Preview */}
              {dialogPreview && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#111827]">
                      {dialogPreview.summary.nights} ·{' '}
                      {dialogPreview.summary.dates}
                    </span>
                    {dialogPreview.covered.stayDays.length > 0 ? (
                      <span className="font-mono-code text-[11px] font-semibold text-[#1E7A6E]">
                        Applies to{' '}
                        {dialogPreview.covered.stayDays
                          .map((d) => `Day ${d.dayNumber}`)
                          .join(', ')}
                        {dialogPreview.covered.checkoutDay
                          ? ` (+ Day ${dialogPreview.covered.checkoutDay.dayNumber} check-out)`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#64748B]">
                        Outside current itinerary day dates
                      </span>
                    )}
                  </div>

                  {dialogPreview.overlapping.length > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Overlaps lodging dates with{' '}
                        {dialogPreview.overlapping
                          .map((a) => a.name)
                          .join(', ')}
                        .
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Header Photos Picker (Google Maps crawl, Wikimedia, Upload, Paste, URL) */}
              <StopPhotoPicker
                key={`photo-${dialog.accommodationId ?? 'new-acc'}`}
                title={dialog.name}
                japaneseName={dialog.japaneseName}
                location={dialog.location}
                lat={dialog.lat}
                lng={dialog.lng}
                googlePlaceId={dialog.googlePlaceId}
                photos={dialog.headerPhotos}
                entityLabel="accommodation"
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

              {/* Booking Confirmation & Screenshots (Optional) */}
              <div className="space-y-3 rounded-xl border border-[#DCE2EC] bg-white p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#111827]">
                      Booking Confirmation Details (Optional)
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Add your booking reference, cost, room details, and
                      confirmation screenshots so travelers can view them in the
                      main app.
                    </p>
                  </div>

                  {(() => {
                    const pdfCount = dialog.bookingScreenshots.filter(
                      (s) => s.kind === 'pdf',
                    ).length
                    if (pdfCount === 0) return null
                    return (
                      <button
                        id="acc-dialog-autofill-pdf-btn"
                        type="button"
                        disabled={Boolean(dialogPdfAutofill?.running)}
                        onClick={() =>
                          void handleAutofillDialogFromPdfs(
                            dialog.bookingScreenshots,
                          )
                        }
                        className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#1E7A6E]/35 bg-[#1E7A6E]/8 px-3 py-1.5 text-xs font-semibold text-[#1E7A6E] transition-colors hover:bg-[#1E7A6E]/14 disabled:opacity-60 sm:min-h-[34px]"
                      >
                        {dialogPdfAutofill?.running ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {dialogPdfAutofill?.running
                            ? dialogPdfAutofill.progress || 'Reading PDF...'
                            : `Auto-fill from ${
                                pdfCount === 1 ? 'PDF' : `${pdfCount} PDFs`
                              }`}
                        </span>
                      </button>
                    )
                  })()}
                </div>

                {dialogPdfAutofill &&
                  (dialogPdfAutofill.running || dialogPdfAutofill.message) && (
                    <div
                      id="acc-dialog-pdf-autofill-status"
                      role="status"
                      className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] leading-snug ${
                        dialogPdfAutofill.running
                          ? 'border-sky-200 bg-sky-50 text-sky-900'
                          : dialogPdfAutofill.tone === 'error'
                            ? 'border-red-200 bg-red-50 text-red-800'
                            : dialogPdfAutofill.tone === 'warning'
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        {dialogPdfAutofill.running ? (
                          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="min-w-0">
                          {dialogPdfAutofill.running
                            ? dialogPdfAutofill.progress ||
                              'Reading room details & cost from PDF...'
                            : dialogPdfAutofill.message}
                        </span>
                      </div>
                      {!dialogPdfAutofill.running && (
                        <button
                          type="button"
                          onClick={() => setDialogPdfAutofill(null)}
                          className="shrink-0 rounded p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100"
                          aria-label="Dismiss PDF auto-fill message"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="acc-dialog-confirmation"
                      className={LABEL_CLS}
                    >
                      Booking / Confirmation #
                    </label>
                    <input
                      id="acc-dialog-confirmation"
                      type="text"
                      value={dialog.confirmationNumber}
                      onChange={(e) =>
                        setDialog((prev) =>
                          prev
                            ? { ...prev, confirmationNumber: e.target.value }
                            : null,
                        )
                      }
                      placeholder="e.g. Agoda #84920144 or 4129.883.102"
                      className={`${INPUT_CLS} min-h-[44px] sm:min-h-[38px]`}
                    />
                  </div>

                  <BookingCostField
                    id="acc-dialog-cost"
                    label="Cost (Optional)"
                    cost={dialog.cost}
                    currency={dialog.costCurrency}
                    onChangeCost={(nextCost) =>
                      setDialog((prev) =>
                        prev ? { ...prev, cost: nextCost } : null,
                      )
                    }
                    onChangeCurrency={(nextCurrency) =>
                      setDialog((prev) =>
                        prev ? { ...prev, costCurrency: nextCurrency } : null,
                      )
                    }
                  />
                </div>

                <div className="space-y-2">
                  {dialog.rooms.map((room, idx) => (
                    <div key={idx} className="flex items-center gap-2.5">
                      <label
                        htmlFor={`acc-dialog-room-${idx + 1}`}
                        className="w-16 shrink-0 text-[11px] font-semibold tracking-wide text-[#475569] uppercase sm:w-[68px]"
                      >
                        Room {idx + 1}
                      </label>
                      <input
                        id={`acc-dialog-room-${idx + 1}`}
                        type="text"
                        value={room}
                        onChange={(e) => handleRoomChange(idx, e.target.value)}
                        placeholder={
                          idx === 0
                            ? 'e.g. Twin Room, breakfast included'
                            : `Room ${idx + 1} details`
                        }
                        className={`${INPUT_CLS} min-h-[44px] min-w-0 flex-1 sm:min-h-[38px]`}
                      />
                      {dialog.rooms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRoom(idx)}
                          aria-label={`Remove Room ${idx + 1}`}
                          title={`Remove Room ${idx + 1}`}
                          className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] text-[#64748B] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:h-[38px] sm:w-[38px]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}

                  <div>
                    <button
                      id="acc-dialog-add-room-btn"
                      type="button"
                      onClick={handleAddRoom}
                      aria-label="Add another room"
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[#1E7A6E] bg-[#1E7A6E]/5 px-3.5 py-2 text-xs font-bold text-[#1E7A6E] transition-colors hover:bg-[#1E7A6E]/10 sm:min-h-[36px]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Room</span>
                    </button>
                  </div>
                </div>

                <BookingScreenshotUploader
                  screenshots={dialog.bookingScreenshots}
                  bookingLabel={dialog.name || 'Accommodation'}
                  onChange={(nextShots) =>
                    setDialog((prev) =>
                      prev
                        ? { ...prev, bookingScreenshots: nextShots }
                        : null,
                    )
                  }
                  onPdfFilesUploaded={(uploaded, allShots) => {
                    void handleAutofillDialogFromPdfs(allShots, uploaded)
                  }}
                  onOpenPublishSettings={
                    onOpenPublish
                      ? () => {
                          setDialog(null)
                          onOpenPublish()
                        }
                      : undefined
                  }
                />
              </div>

              {/* Default Mode of Transit */}
              <div>
                <label className={LABEL_CLS}>
                  Mode of Transit (Accommodation ↔ Stops)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {TRANSIT_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const selected = dialog.defaultTransitMode === opt.mode
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() =>
                          setDialog((prev) =>
                            prev
                              ? { ...prev, defaultTransitMode: opt.mode }
                              : null,
                          )
                        }
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                          selected
                            ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
                            : 'border-[#DCE2EC] bg-[#FAFBFD] text-[#475569] hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-[#64748B]">
                  Used to calculate transit time from accommodation to the first
                  stop and from the last stop back to accommodation. You can
                  also customize per day in Days &amp; Stops.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3.5">
                <button
                  type="button"
                  onClick={() => setDialog(null)}
                  className="rounded-xl border border-[#DCE2EC] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  id="acc-dialog-save-btn"
                  type="submit"
                  disabled={!dialog.name.trim() && !dialog.location.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158] disabled:opacity-50"
                >
                  {dialog.mode === 'add' ? 'Add Accommodation' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
