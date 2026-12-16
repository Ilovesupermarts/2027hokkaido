import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BedDouble,
  CalendarClock,
  Camera,
  Car,
  CloudSun,
  ExternalLink,
  EyeOff,
  FileDown,
  Footprints,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AccommodationInfo,
  ItineraryBundle,
  ItineraryDay,
  ItineraryStop,
  StopOperatingHours,
  StopPhoto,
  TransitLeg,
  TransitMode,
} from '../../types/itinerary'
import {
  accommodationToVirtualStop,
  calculateAccommodationTransitLeg,
  getAccommodationCoords,
  getAccommodationLocationLabel,
  normalizeSimpleTransitMode,
  resolveDayAccommodations,
} from '../../utils/accommodations'
import {
  addDaysToIso,
  buildDateRangesFromDays,
  formatDayDisplayDate,
  formatIsoDate,
  parseDisplayDateToIso,
} from '../../utils/dates'
import { downloadDayItineraryPdf } from '../../utils/dayItineraryPdf'
import {
  googleFetchPlacePhotos,
  hasGoogleMapsApiKey,
  parseGoogleMapsUrlOrCoords,
} from '../../utils/googleMaps'
import {
  checkStopOperatingHours,
  resolveStopVisitDayStatus,
} from '../../utils/openingHours'
import {
  buildGoogleMapsDirectionsUrl,
  calculateTransitDuration,
  formatDistanceKm,
  getStopLocationLabel,
  type SimpleTransitMode,
} from '../../utils/routing'
import { isRichTextEmpty, sanitizeRichTextHtml } from '../../utils/sanitizeHtml'
import {
  buildStopPhotoFields,
  compressImageUrlToJpegDataUrl,
  getAccommodationPhotos,
  getStopPhotos,
  resolveStopImageUrl,
} from '../../utils/stopImages'
import {
  formatNoOrphans,
  formatRichTextForDisplay,
} from '../../utils/typography'
import {
  fetchHistoricalWeatherHint,
  findCuratedCityByName,
  type CitySuggestion,
  type HistoricalWeatherSuggestion,
} from '../../utils/weatherAndCities'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import {
  VisitDayStatusBadge,
  VisitDayStatusDetails,
} from '../../components/VisitDayStatusBadge'
import { TRANSIT_MODE_LABEL } from '../../data/categories'
import { getStopPurpose } from '../../data/purposes'
import { AdminDayDropdown } from '../components/AdminDayDropdown'
import { CityAutocomplete } from '../components/CityAutocomplete'
import { FormattedDatePicker } from '../components/FormattedDatePicker'
import {
  LocationAutocomplete,
  type LocationSuggestion,
} from '../components/LocationAutocomplete'
import { PurposeDropdown } from '../components/PurposeDropdown'
import { RichTextEditor } from '../components/RichTextEditor'
import { SetOffTimeControl } from '../components/SetOffTimeControl'
import { StopOperatingHoursField } from '../components/StopOperatingHoursField'
import { StopPhotoPicker } from '../components/StopPhotoPicker'
import {
  CARD_CLS,
  DAY_ACCENT_SWATCHES,
  INPUT_CLS,
  LABEL_CLS,
} from '../ui'

interface DaysStopsSectionProps {
  bundle: ItineraryBundle
  onChange: (updater: (prev: ItineraryBundle) => ItineraryBundle) => void
  onOpenAccommodations?: () => void
  onOpenPublish?: () => void
}

interface StopDialogState {
  mode: 'add' | 'edit'
  stopId?: string
  title: string
  japaneseName?: string
  location: string
  purpose: string
  lat: number | null
  lng: number | null
  googlePlaceId?: string
  neighborhood: string
  headerPhotos: StopPhoto[]
  description: string
  operatingHours?: StopOperatingHours
  setOffTime?: string
  setOffTarget?: 'stop' | 'end-acc'
}

interface BulkPhotoCrawlState {
  running: boolean
  completed: number
  total: number
  updated: number
  currentLabel: string
  message: string | null
  error: string | null
}

interface BulkHoursCheckState {
  running: boolean
  completed: number
  total: number
  openCount: number
  closedCount: number
  needsReviewCount: number
  currentLabel: string
  message: string | null
  error: string | null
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

function normalizeSimpleMode(mode: TransitMode): SimpleTransitMode {
  return normalizeSimpleTransitMode(mode)
}

export function DaysStopsSection({
  bundle,
  onChange,
  onOpenAccommodations,
  onOpenPublish,
}: DaysStopsSectionProps) {
  const { days, accommodations } = bundle
  const [selectedDayId, setSelectedDayId] = useState<string>(
    () => days[0]?.id ?? '',
  )
  const [stopDialog, setStopDialog] = useState<StopDialogState | null>(null)
  const [bulkCrawlMenuOpen, setBulkCrawlMenuOpen] = useState(false)
  const [bulkPhotoState, setBulkPhotoState] =
    useState<BulkPhotoCrawlState | null>(null)
  const bulkAbortRef = useRef<AbortController | null>(null)
  const bulkMenuRef = useRef<HTMLDivElement>(null)
  const [bulkHoursMenuOpen, setBulkHoursMenuOpen] = useState(false)
  const [bulkHoursState, setBulkHoursState] =
    useState<BulkHoursCheckState | null>(null)
  const bulkHoursAbortRef = useRef<AbortController | null>(null)
  const bulkHoursMenuRef = useRef<HTMLDivElement>(null)
  const [expandedHoursStopId, setExpandedHoursStopId] = useState<string | null>(
    null,
  )
  const [checkingSingleStopId, setCheckingSingleStopId] = useState<
    string | null
  >(null)
  const [dialogHoursChecking, setDialogHoursChecking] = useState(false)
  const [dialogHoursNote, setDialogHoursNote] = useState<string | null>(null)
  const dialogHoursAbortRef = useRef<AbortController | null>(null)
  const [openTransitPickerStopId, setOpenTransitPickerStopId] = useState<
    string | null
  >(null)
  const [calculatingTransitStopId, setCalculatingTransitStopId] = useState<
    string | null
  >(null)
  const [calculatingAccTransit, setCalculatingAccTransit] = useState<{
    start: boolean
    end: boolean
  }>({ start: false, end: false })
  const [downloadingPdfDayId, setDownloadingPdfDayId] = useState<string | null>(
    null,
  )
  const [pdfFeedback, setPdfFeedback] = useState<{
    dayId: string
    kind: 'success' | 'error'
    message: string
  } | null>(null)
  const pdfFeedbackTimerRef = useRef<number | null>(null)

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
  const lastAppliedWeatherRef = useRef<string>('')
  const autoAccCalcKeyRef = useRef<string>('')

  useEffect(() => {
    return () => {
      if (pdfFeedbackTimerRef.current !== null) {
        window.clearTimeout(pdfFeedbackTimerRef.current)
      }
    }
  }, [])

  const activeDay =
    days.find((d) => d.id === selectedDayId) ?? days[0] ?? null
  const activeDayIndex = activeDay
    ? days.findIndex((d) => d.id === activeDay.id)
    : -1

  const dayAccommodations = useMemo(
    () =>
      activeDay
        ? resolveDayAccommodations(activeDay, accommodations, days)
        : null,
    [activeDay, accommodations, days],
  )

  const activeDayId = activeDay?.id ?? ''
  const activeDayRegion = activeDay?.region.trim() ?? ''
  const activeDayIso = useMemo(
    () => (activeDay ? parseDisplayDateToIso(activeDay.date) : ''),
    [activeDay],
  )

  const weatherLookupKey =
    activeDayId && activeDayRegion && activeDayIso
      ? `${activeDayId}|${activeDayRegion.toLowerCase()}|${activeDayIso}`
      : ''

  const weatherSuggestion =
    weatherLookupKey && weatherState.key === weatherLookupKey
      ? weatherState.suggestion
      : null
  const weatherLoading =
    Boolean(weatherLookupKey) &&
    weatherState.key === weatherLookupKey &&
    weatherState.loading

  // Automatically populate historical weather whenever the active day's date or city changes
  useEffect(() => {
    if (!weatherLookupKey || !activeDayId) return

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
          if (controller.signal.aborted) return
          setWeatherState({
            key: weatherLookupKey,
            suggestion,
            loading: false,
          })
          if (suggestion) {
            const applyKey = `${weatherLookupKey}|${suggestion.hint}`
            if (lastAppliedWeatherRef.current !== applyKey) {
              lastAppliedWeatherRef.current = applyKey
              onChange((prev) => ({
                ...prev,
                days: prev.days.map((d) =>
                  d.id === activeDayId && d.weatherHint !== suggestion.hint
                    ? { ...d, weatherHint: suggestion.hint }
                    : d,
                ),
              }))
            }
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setWeatherState((prev) => ({ ...prev, loading: false }))
          }
        })
    }, 280)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [weatherLookupKey, activeDayId, activeDayRegion, activeDayIso, onChange])

  // Close stop modal on Escape
  useEffect(() => {
    if (!stopDialog) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStopDialog(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [stopDialog])

  const updateDay = useCallback(
    (dayId: string, updater: (day: ItineraryDay) => ItineraryDay) => {
      onChange((prev) => ({
        ...prev,
        days: prev.days.map((d) => (d.id === dayId ? updater(d) : d)),
      }))
    },
    [onChange],
  )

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

  const recalculateAccommodationTransit = useCallback(
    async (
      dayId: string,
      side: 'start' | 'end',
      acc: AccommodationInfo,
      stop: ItineraryStop,
      mode: SimpleTransitMode,
      allDaysRef?: ItineraryDay[],
    ) => {
      setCalculatingAccTransit((prev) => ({ ...prev, [side]: true }))
      try {
        const leg = await calculateAccommodationTransitLeg(
          acc,
          stop,
          side === 'start' ? 'from-acc' : 'to-acc',
          mode,
          allDaysRef ?? days,
        )
        if (!leg) return
        updateDay(dayId, (d) => {
          const prevSetOffTime =
            side === 'start'
              ? d.startAccommodationTransit?.setOffTime
              : d.endAccommodationTransit?.setOffTime
          const nextLeg: TransitLeg = prevSetOffTime
            ? { ...leg, setOffTime: prevSetOffTime }
            : leg
          return side === 'start'
            ? { ...d, startAccommodationTransit: nextLeg }
            : { ...d, endAccommodationTransit: nextLeg }
        })
      } finally {
        setCalculatingAccTransit((prev) => ({ ...prev, [side]: false }))
      }
    },
    [days, updateDay],
  )

  // Auto-calculate missing start/end accommodation transit when viewing a day with stops & linked accommodation
  useEffect(() => {
    if (!activeDay || !dayAccommodations || activeDay.stops.length === 0) return
    const firstStop = activeDay.stops[0]
    const lastStop = activeDay.stops[activeDay.stops.length - 1]
    const startAcc = dayAccommodations.startAccommodation
    const endAcc = dayAccommodations.endAccommodation

    const needStart = Boolean(
      startAcc &&
        !activeDay.startAccommodationTransit &&
        getAccommodationCoords(startAcc, days),
    )
    const needEnd = Boolean(
      endAcc &&
        !activeDay.endAccommodationTransit &&
        getAccommodationCoords(endAcc, days),
    )
    if (!needStart && !needEnd) return

    const calcKey = `${activeDay.id}|${startAcc?.id ?? ''}|${firstStop.id}|${endAcc?.id ?? ''}|${lastStop.id}`
    if (autoAccCalcKeyRef.current === calcKey) return
    autoAccCalcKeyRef.current = calcKey

    let cancelled = false
    const dayId = activeDay.id

    if (needStart && startAcc) {
      void calculateAccommodationTransitLeg(
        startAcc,
        firstStop,
        'from-acc',
        normalizeSimpleTransitMode(startAcc.defaultTransitMode),
        days,
      ).then((leg) => {
        if (!cancelled && leg) {
          updateDay(dayId, (d) =>
            d.startAccommodationTransit
              ? d
              : { ...d, startAccommodationTransit: leg },
          )
        }
      })
    }
    if (needEnd && endAcc) {
      void calculateAccommodationTransitLeg(
        endAcc,
        lastStop,
        'to-acc',
        normalizeSimpleTransitMode(endAcc.defaultTransitMode),
        days,
      ).then((leg) => {
        if (!cancelled && leg) {
          updateDay(dayId, (d) =>
            d.endAccommodationTransit
              ? d
              : { ...d, endAccommodationTransit: leg },
          )
        }
      })
    }

    return () => {
      cancelled = true
    }
  }, [activeDay, dayAccommodations, days, updateDay])

  const handleToggleDayAccommodation = (
    day: ItineraryDay,
    side: 'start' | 'end',
    nextEnabled: boolean,
  ) => {
    const res = resolveDayAccommodations(day, accommodations, days)
    const defaultShow =
      side === 'start' ? res.defaultShowStart : res.defaultShowEnd
    const overrideValue = nextEnabled === defaultShow ? undefined : nextEnabled
    const candidateAcc =
      side === 'start'
        ? res.availableStartAccommodation
        : res.availableEndAccommodation

    autoAccCalcKeyRef.current = ''
    updateDay(day.id, (d) =>
      side === 'start'
        ? {
            ...d,
            showStartAccommodation: overrideValue,
            startAccommodationTransit: nextEnabled
              ? d.startAccommodationTransit
              : undefined,
          }
        : {
            ...d,
            showEndAccommodation: overrideValue,
            endAccommodationTransit: nextEnabled
              ? d.endAccommodationTransit
              : undefined,
          },
    )

    if (nextEnabled && candidateAcc && day.stops.length > 0) {
      const targetStop =
        side === 'start' ? day.stops[0] : day.stops[day.stops.length - 1]
      const existingTransit =
        side === 'start'
          ? day.startAccommodationTransit
          : day.endAccommodationTransit
      const mode = normalizeSimpleMode(
        existingTransit?.mode ?? candidateAcc.defaultTransitMode ?? 'train',
      )
      void recalculateAccommodationTransit(
        day.id,
        side,
        candidateAcc,
        targetStop,
        mode,
      )
    }
  }

  const handleDayDatePick = (dayId: string, iso: string) => {
    const fmt = formatIsoDate(iso)
    if (!fmt) return
    lastAppliedWeatherRef.current = ''
    autoAccCalcKeyRef.current = ''

    const currentDay = days.find((d) => d.id === dayId)
    const nextDayPreview = currentDay
      ? {
          ...currentDay,
          date: fmt.date,
          shortDate: fmt.shortDate,
          weekday: fmt.weekday,
          showStartAccommodation: undefined,
          showEndAccommodation: undefined,
        }
      : null
    const nextDaysPreview = days.map((d) =>
      d.id === dayId && nextDayPreview ? nextDayPreview : d,
    )
    const nextAccRes = nextDayPreview
      ? resolveDayAccommodations(nextDayPreview, accommodations, nextDaysPreview)
      : null

    onChange((prev) => {
      const nextDays = prev.days.map((d) =>
        d.id === dayId
          ? {
              ...d,
              date: fmt.date,
              shortDate: fmt.shortDate,
              weekday: fmt.weekday,
              overnightBase: nextAccRes?.headerAccommodation?.name ?? '',
              showStartAccommodation: undefined,
              showEndAccommodation: undefined,
              startAccommodationTransit: nextAccRes?.startAccommodation
                ? d.startAccommodationTransit
                : undefined,
              endAccommodationTransit: nextAccRes?.endAccommodation
                ? d.endAccommodationTransit
                : undefined,
              stops: d.stops.map((stop) => {
                if (!stop.operatingHours || stop.operatingHours.manualOverride) {
                  return stop
                }
                const nextStatus = resolveStopVisitDayStatus(stop, {
                  date: fmt.date,
                  weekday: fmt.weekday,
                })
                if (!nextStatus || nextStatus.status === stop.operatingHours.status) {
                  return stop
                }
                return {
                  ...stop,
                  operatingHours: {
                    ...stop.operatingHours,
                    status: nextStatus.status,
                  },
                }
              }),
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

    if (nextDayPreview && nextAccRes && nextDayPreview.stops.length > 0) {
      if (nextAccRes.startAccommodation) {
        const mode = normalizeSimpleTransitMode(
          nextDayPreview.startAccommodationTransit?.mode ??
            nextAccRes.startAccommodation.defaultTransitMode,
        )
        void recalculateAccommodationTransit(
          dayId,
          'start',
          nextAccRes.startAccommodation,
          nextDayPreview.stops[0],
          mode,
          nextDaysPreview,
        )
      }
      if (nextAccRes.endAccommodation) {
        const mode = normalizeSimpleTransitMode(
          nextDayPreview.endAccommodationTransit?.mode ??
            nextAccRes.endAccommodation.defaultTransitMode,
        )
        void recalculateAccommodationTransit(
          dayId,
          'end',
          nextAccRes.endAccommodation,
          nextDayPreview.stops[nextDayPreview.stops.length - 1],
          mode,
          nextDaysPreview,
        )
      }
    }
  }

  const handleSelectCity = (day: ItineraryDay, city: CitySuggestion) => {
    selectedCityCoordsRef.current = {
      cityName: city.name,
      lat: city.lat,
      lng: city.lng,
    }
    lastAppliedWeatherRef.current = ''
    updateDay(day.id, (d) => ({ ...d, region: city.name }))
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
      title: `Day ${nextNum}`,
      subtitle: '',
      accentColor,
      weatherHint: '',
      overnightBase: '',
      stops: [],
    }

    lastAppliedWeatherRef.current = ''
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
    setOpenTransitPickerStopId(null)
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
  }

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
    if (!bulkHoursMenuOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      if (
        bulkHoursMenuRef.current &&
        !bulkHoursMenuRef.current.contains(e.target as Node)
      ) {
        setBulkHoursMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handlePointerDown)
    return () => window.removeEventListener('mousedown', handlePointerDown)
  }, [bulkHoursMenuOpen])

  useEffect(() => {
    return () => {
      bulkAbortRef.current?.abort()
      bulkHoursAbortRef.current?.abort()
      dialogHoursAbortRef.current?.abort()
    }
  }, [])

  const handleBulkCheckHours = async (
    scope: 'day-missing' | 'day-all' | 'trip-missing' | 'trip-all',
  ) => {
    setBulkHoursMenuOpen(false)
    const targetDays =
      scope === 'day-missing' || scope === 'day-all'
        ? activeDay
          ? [activeDay]
          : []
        : days
    const onlyMissing = scope === 'day-missing' || scope === 'trip-missing'

    const queue: { day: ItineraryDay; stop: ItineraryStop }[] = []
    for (const day of targetDays) {
      for (const stop of day.stops) {
        const resolved = resolveStopVisitDayStatus(stop, day)
        if (!onlyMissing || !resolved) {
          queue.push({ day, stop })
        }
      }
    }

    if (queue.length === 0) {
      setBulkHoursState({
        running: false,
        completed: 0,
        total: 0,
        openCount: 0,
        closedCount: 0,
        needsReviewCount: 0,
        currentLabel: '',
        message: 'Every stop in that selection already has an operating-hours status!',
        error: null,
      })
      return
    }

    bulkHoursAbortRef.current?.abort()
    const controller = new AbortController()
    bulkHoursAbortRef.current = controller

    let openCount = 0
    let closedCount = 0
    let needsReviewCount = 0

    setBulkHoursState({
      running: true,
      completed: 0,
      total: queue.length,
      openCount: 0,
      closedCount: 0,
      needsReviewCount: 0,
      currentLabel: queue[0].stop.title,
      message: null,
      error: null,
    })

    for (let i = 0; i < queue.length; i += 1) {
      if (controller.signal.aborted) break
      const { day, stop } = queue[i]
      setBulkHoursState((prev) =>
        prev ? { ...prev, completed: i, currentLabel: stop.title } : null,
      )

      const res = await checkStopOperatingHours(
        {
          placeId: stop.googlePlaceId,
          title: stop.title,
          japaneseName: stop.japaneseName,
          location: getStopLocationLabel(stop),
          lat: stop.lat,
          lng: stop.lng,
          existing: stop.operatingHours,
        },
        day.date,
        { forceRefresh: !onlyMissing, signal: controller.signal },
      )

      if (controller.signal.aborted) break

      if (res.operatingHours.status === 'open') {
        openCount += 1
      } else if (res.operatingHours.status === 'closed') {
        closedCount += 1
      } else {
        needsReviewCount += 1
      }

      updateStop(day.id, stop.id, (curr) => ({
        ...curr,
        googlePlaceId: res.resolvedPlaceId || curr.googlePlaceId,
        operatingHours: res.operatingHours,
      }))

      setBulkHoursState((prev) =>
        prev
          ? {
              ...prev,
              completed: i + 1,
              openCount,
              closedCount,
              needsReviewCount,
            }
          : null,
      )
    }

    if (controller.signal.aborted) {
      setBulkHoursState({
        running: false,
        completed: openCount + closedCount + needsReviewCount,
        total: queue.length,
        openCount,
        closedCount,
        needsReviewCount,
        currentLabel: '',
        message: `Cancelled after checking ${openCount + closedCount + needsReviewCount} stops.`,
        error: null,
      })
      return
    }

    const parts = [
      `${openCount} opened`,
      ...(closedCount > 0 ? [`${closedCount} closed`] : []),
      ...(needsReviewCount > 0 ? [`${needsReviewCount} needs manual check`] : []),
    ]
    setBulkHoursState({
      running: false,
      completed: queue.length,
      total: queue.length,
      openCount,
      closedCount,
      needsReviewCount,
      currentLabel: '',
      message: `Checked ${queue.length} stop${queue.length === 1 ? '' : 's'} (${parts.join(', ')}). Tap any stop to verify irregular/monthly closure rules.`,
      error: null,
    })
  }

  const handleCheckSingleStopHours = async (
    day: ItineraryDay,
    stop: ItineraryStop,
  ) => {
    setCheckingSingleStopId(stop.id)
    try {
      const res = await checkStopOperatingHours(
        {
          placeId: stop.googlePlaceId,
          title: stop.title,
          japaneseName: stop.japaneseName,
          location: getStopLocationLabel(stop),
          lat: stop.lat,
          lng: stop.lng,
          existing: stop.operatingHours,
        },
        day.date,
        { forceRefresh: true },
      )
      updateStop(day.id, stop.id, (curr) => ({
        ...curr,
        googlePlaceId: res.resolvedPlaceId || curr.googlePlaceId,
        operatingHours: res.operatingHours,
      }))
    } finally {
      setCheckingSingleStopId((curr) => (curr === stop.id ? null : curr))
    }
  }

  const handleBulkCrawlPhotos = async (
    scope: 'day-missing' | 'day-all' | 'trip-missing' | 'trip-all',
  ) => {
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

    const targetDays =
      scope === 'day-missing' || scope === 'day-all'
        ? activeDay
          ? [activeDay]
          : []
        : days
    const onlyMissing = scope === 'day-missing' || scope === 'trip-missing'

    const queue: { dayId: string; stop: ItineraryStop }[] = []
    for (const day of targetDays) {
      for (const stop of day.stops) {
        if (!onlyMissing || getStopPhotos(stop).length === 0) {
          queue.push({ dayId: day.id, stop })
        }
      }
    }

    if (queue.length === 0) {
      setBulkPhotoState({
        running: false,
        completed: 0,
        total: 0,
        updated: 0,
        currentLabel: '',
        message: 'Every stop in that selection already has a header photo!',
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
      currentLabel: queue[0].stop.title,
      message: null,
      error: null,
    })

    for (let i = 0; i < queue.length; i += 1) {
      if (controller.signal.aborted) break
      const { dayId, stop } = queue[i]
      setBulkPhotoState((prev) =>
        prev
          ? {
              ...prev,
              completed: i,
              currentLabel: stop.title,
            }
          : null,
      )

      const res = await googleFetchPlacePhotos(
        {
          placeId: stop.googlePlaceId,
          title: stop.title,
          japaneseName: stop.japaneseName,
          location: getStopLocationLabel(stop),
          lat: stop.lat,
          lng: stop.lng,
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
        updateStop(dayId, stop.id, (curr) => ({
          ...curr,
          googlePlaceId: res.placeId || curr.googlePlaceId,
          ...buildStopPhotoFields(
            [
              {
                url: finalUrl,
                alt: curr.headerImageAlt || curr.title,
                attribution,
              },
            ],
            curr.title,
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
        message: `Cancelled. Updated ${updated} stop photo${updated === 1 ? '' : 's'} so far.`,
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
          ? `Crawled Google Maps and updated ${updated} of ${queue.length} stop photo${queue.length === 1 ? '' : 's'}. Click "Update Main Site" to save and publish them.`
          : null,
      error:
        updated === 0
          ? firstError || 'Could not find Google Maps photos for those stops.'
          : null,
    })
  }

  const runDialogHoursCheck = useCallback(
    async (
      target: {
        placeId?: string
        title: string
        japaneseName?: string
        location: string
        lat: number | null
        lng: number | null
        existing?: StopOperatingHours
      },
      forceRefresh = false,
    ) => {
      if (!activeDay) return
      dialogHoursAbortRef.current?.abort()
      const controller = new AbortController()
      dialogHoursAbortRef.current = controller
      setDialogHoursChecking(true)
      setDialogHoursNote(null)
      try {
        const res = await checkStopOperatingHours(
          {
            placeId: target.placeId,
            title: target.title,
            japaneseName: target.japaneseName,
            location: target.location,
            lat: target.lat ?? undefined,
            lng: target.lng ?? undefined,
            existing: target.existing,
          },
          activeDay.date,
          { forceRefresh, signal: controller.signal },
        )
        if (controller.signal.aborted) return
        setStopDialog((prev) =>
          prev
            ? {
                ...prev,
                googlePlaceId: res.resolvedPlaceId || prev.googlePlaceId,
                operatingHours: res.operatingHours,
              }
            : null,
        )
        setDialogHoursNote(
          res.warning || `Checked via ${res.sourceLabel}.`,
        )
      } finally {
        if (!controller.signal.aborted) {
          setDialogHoursChecking(false)
        }
      }
    },
    [activeDay],
  )

  const openAddStopDialog = () => {
    dialogHoursAbortRef.current?.abort()
    setDialogHoursChecking(false)
    setDialogHoursNote(null)
    setStopDialog({
      mode: 'add',
      title: '',
      japaneseName: '',
      location: '',
      purpose: '',
      lat: null,
      lng: null,
      googlePlaceId: undefined,
      neighborhood: activeDay?.region ?? '',
      headerPhotos: [],
      description: '',
      operatingHours: undefined,
    })
  }

  const openEditStopDialog = (stop: ItineraryStop) => {
    dialogHoursAbortRef.current?.abort()
    setDialogHoursChecking(false)
    setDialogHoursNote(null)
    const isLastStop =
      activeDay !== null &&
      activeDay.stops.length > 0 &&
      activeDay.stops[activeDay.stops.length - 1].id === stop.id
    const hasStopTransit = Boolean(stop.transitToNext)
    const hasEndAccTransit = Boolean(
      isLastStop &&
        dayAccommodations?.endAccommodation &&
        activeDay?.endAccommodationTransit,
    )
    setStopDialog({
      mode: 'edit',
      stopId: stop.id,
      title: stop.title,
      japaneseName: stop.japaneseName,
      location: getStopLocationLabel(stop),
      purpose: stop.purpose ?? '',
      lat: stop.lat,
      lng: stop.lng,
      googlePlaceId: stop.googlePlaceId,
      neighborhood: stop.neighborhood,
      headerPhotos: getStopPhotos(stop),
      description: stop.summary,
      operatingHours: stop.operatingHours ? { ...stop.operatingHours } : undefined,
      setOffTarget: hasStopTransit
        ? 'stop'
        : hasEndAccTransit
          ? 'end-acc'
          : undefined,
      setOffTime: hasStopTransit
        ? stop.transitToNext?.setOffTime
        : hasEndAccTransit
          ? activeDay?.endAccommodationTransit?.setOffTime
          : undefined,
    })
  }

  const handleSelectDialogLocation = (place: LocationSuggestion) => {
    const nextTitle = stopDialog?.title.trim() ? stopDialog.title : place.name
    setStopDialog((prev) =>
      prev
        ? {
            ...prev,
            location: place.fullLabel,
            lat: place.lat,
            lng: place.lng,
            googlePlaceId: place.googlePlaceId,
            neighborhood: place.subtitle || place.name,
            title: prev.title.trim() ? prev.title : place.name,
          }
        : null,
    )
    // Automatically check operating hours whenever the user picks a place
    void runDialogHoursCheck(
      {
        placeId: place.googlePlaceId,
        title: nextTitle,
        japaneseName: stopDialog?.japaneseName,
        location: place.fullLabel,
        lat: place.lat,
        lng: place.lng,
        existing: undefined,
      },
      false,
    )
  }

  const recalculateTransitBetween = async (
    dayId: string,
    fromStop: ItineraryStop,
    toStop: ItineraryStop,
    mode: SimpleTransitMode,
  ) => {
    setCalculatingTransitStopId(fromStop.id)
    try {
      const calc = await calculateTransitDuration(fromStop, toStop, mode)
      updateStop(dayId, fromStop.id, (s) => ({
        ...s,
        transitToNext: {
          mode: calc.mode,
          duration: calc.duration,
          distanceKm: calc.distanceKm,
          label: calc.label,
          ...(s.transitToNext?.setOffTime
            ? { setOffTime: s.transitToNext.setOffTime }
            : {}),
        },
      }))
    } finally {
      setCalculatingTransitStopId((curr) =>
        curr === fromStop.id ? null : curr,
      )
      setOpenTransitPickerStopId((curr) =>
        curr === fromStop.id ? null : curr,
      )
    }
  }

  const handleSaveStopDialog = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeDay || !stopDialog) return

    const cleanTitle = stopDialog.title.trim()
    const rawLocation = stopDialog.location.trim()
    const parsedDirect =
      stopDialog.lat === null || stopDialog.lng === null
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
    const cleanPurpose = stopDialog.purpose.trim()
    const cleanDesc = isRichTextEmpty(stopDialog.description)
      ? ''
      : sanitizeRichTextHtml(stopDialog.description)
    if (!cleanTitle && !cleanLocation) return

    const purposeMeta = getStopPurpose(cleanPurpose)
    const fallbackCity = findCuratedCityByName(activeDay.region)
    const lastStop = activeDay.stops[activeDay.stops.length - 1]
    const resolvedLat =
      stopDialog.lat ??
      resolvedPaste?.lat ??
      lastStop?.lat ??
      fallbackCity?.lat ??
      43.0621
    const resolvedLng =
      stopDialog.lng ??
      resolvedPaste?.lng ??
      lastStop?.lng ??
      fallbackCity?.lng ??
      141.3544
    const finalTitle = cleanTitle || cleanLocation.split(',')[0] || 'New Stop'
    const photoFields = buildStopPhotoFields(stopDialog.headerPhotos, finalTitle)

    // Normalize operatingHours and sync evaluated status against activeDay
    let normalizedOperatingHours: StopOperatingHours | undefined
    if (stopDialog.operatingHours) {
      const oh = stopDialog.operatingHours
      const resolvedStatus = resolveStopVisitDayStatus(
        { operatingHours: oh },
        activeDay,
      )
      const activeSeasonalWarning =
        !resolvedStatus && !oh.manualOverride && oh.seasonalWarning?.trim()
          ? oh.seasonalWarning.trim()
          : undefined
      const cleaned: StopOperatingHours = {
        ...(resolvedStatus
          ? { status: resolvedStatus.status }
          : !activeSeasonalWarning && oh.status
            ? { status: oh.status }
            : {}),
        ...(oh.manualOverride ? { manualOverride: true } : {}),
        ...(oh.hoursSummary?.trim() ? { hoursSummary: oh.hoursSummary.trim() } : {}),
        ...(oh.closedRule?.trim() ? { closedRule: oh.closedRule.trim() } : {}),
        ...(oh.weekdayDescriptions && oh.weekdayDescriptions.length > 0
          ? { weekdayDescriptions: oh.weekdayDescriptions }
          : {}),
        ...(oh.notes?.trim() ? { notes: oh.notes.trim() } : {}),
        ...(oh.websiteUrl?.trim() ? { websiteUrl: oh.websiteUrl.trim() } : {}),
        ...(oh.source?.trim() ? { source: oh.source.trim() } : {}),
        ...(oh.verifiedAt?.trim() ? { verifiedAt: oh.verifiedAt.trim() } : {}),
        ...(typeof oh.googleScheduleCapturedMonth === 'number'
          ? { googleScheduleCapturedMonth: oh.googleScheduleCapturedMonth }
          : {}),
        ...(activeSeasonalWarning ? { seasonalWarning: activeSeasonalWarning } : {}),
      }
      if (Object.keys(cleaned).length > 0) {
        normalizedOperatingHours = cleaned
      }
    }

    if (stopDialog.mode === 'add') {
      const newStop: ItineraryStop = {
        id: `stop-${Date.now()}`,
        dayId: activeDay.id,
        time: '',
        duration: '',
        title: finalTitle,
        location: cleanLocation,
        purpose: cleanPurpose || undefined,
        japaneseName: '',
        category: purposeMeta?.category ?? 'sightseeing',
        neighborhood: stopDialog.neighborhood || cleanLocation || activeDay.region,
        address: cleanLocation,
        googlePlaceId: stopDialog.googlePlaceId,
        lat: resolvedLat,
        lng: resolvedLng,
        ...photoFields,
        summary: cleanDesc,
        familyTip: '',
        bookingStatus: 'walk-in',
        tags: [],
        ...(normalizedOperatingHours ? { operatingHours: normalizedOperatingHours } : {}),
      }
      const wasEmpty = activeDay.stops.length === 0
      updateDay(activeDay.id, (d) => ({
        ...d,
        stops: [...d.stops, newStop],
      }))

      if (dayAccommodations) {
        if (wasEmpty && dayAccommodations.startAccommodation) {
          void recalculateAccommodationTransit(
            activeDay.id,
            'start',
            dayAccommodations.startAccommodation,
            newStop,
            normalizeSimpleMode(
              activeDay.startAccommodationTransit?.mode ??
                dayAccommodations.startAccommodation.defaultTransitMode ??
                'train',
            ),
          )
        }
        if (dayAccommodations.endAccommodation) {
          void recalculateAccommodationTransit(
            activeDay.id,
            'end',
            dayAccommodations.endAccommodation,
            newStop,
            normalizeSimpleMode(
              activeDay.endAccommodationTransit?.mode ??
                dayAccommodations.endAccommodation.defaultTransitMode ??
                'train',
            ),
          )
        }
      }
    } else if (stopDialog.stopId) {
      const idx = activeDay.stops.findIndex((s) => s.id === stopDialog.stopId)
      const existing = idx >= 0 ? activeDay.stops[idx] : null
      if (existing) {
        const unchangedLegacyLoc =
          !existing.location && cleanLocation === getStopLocationLabel(existing)
        const cleanSetOffTime = stopDialog.setOffTime?.trim() || undefined
        let nextTransitToNext = existing.transitToNext
        if (stopDialog.setOffTarget === 'stop' && existing.transitToNext) {
          const updatedTransit: TransitLeg = { ...existing.transitToNext }
          if (cleanSetOffTime) {
            updatedTransit.setOffTime = cleanSetOffTime
          } else {
            delete updatedTransit.setOffTime
          }
          nextTransitToNext = updatedTransit
        }
        const updatedStop: ItineraryStop = {
          ...existing,
          title: finalTitle,
          location: unchangedLegacyLoc ? existing.location : cleanLocation,
          purpose: cleanPurpose || undefined,
          category: purposeMeta?.category ?? existing.category,
          address: cleanLocation,
          googlePlaceId: stopDialog.googlePlaceId,
          neighborhood: stopDialog.neighborhood || cleanLocation || existing.neighborhood,
          lat: resolvedLat,
          lng: resolvedLng,
          ...photoFields,
          summary: cleanDesc,
          operatingHours: normalizedOperatingHours,
          transitToNext: nextTransitToNext,
        }
        updateStop(activeDay.id, existing.id, () => updatedStop)

        if (stopDialog.setOffTarget === 'end-acc') {
          updateDay(activeDay.id, (d) => {
            if (!d.endAccommodationTransit) return d
            const updatedEndTransit: TransitLeg = { ...d.endAccommodationTransit }
            if (cleanSetOffTime) {
              updatedEndTransit.setOffTime = cleanSetOffTime
            } else {
              delete updatedEndTransit.setOffTime
            }
            return { ...d, endAccommodationTransit: updatedEndTransit }
          })
        }

        // Recalculate adjacent transit durations if coordinates changed
        const coordsChanged =
          existing.lat !== resolvedLat || existing.lng !== resolvedLng
        if (coordsChanged) {
          const nextStop = activeDay.stops[idx + 1]
          if (updatedStop.transitToNext && nextStop) {
            void recalculateTransitBetween(
              activeDay.id,
              updatedStop,
              nextStop,
              normalizeSimpleMode(updatedStop.transitToNext.mode),
            )
          }
          const prevStop = idx > 0 ? activeDay.stops[idx - 1] : null
          if (prevStop?.transitToNext) {
            void recalculateTransitBetween(
              activeDay.id,
              prevStop,
              updatedStop,
              normalizeSimpleMode(prevStop.transitToNext.mode),
            )
          }
          if (idx === 0 && dayAccommodations?.startAccommodation) {
            void recalculateAccommodationTransit(
              activeDay.id,
              'start',
              dayAccommodations.startAccommodation,
              updatedStop,
              normalizeSimpleMode(
                activeDay.startAccommodationTransit?.mode ??
                  dayAccommodations.startAccommodation.defaultTransitMode ??
                  'train',
              ),
            )
          }
          if (
            idx === activeDay.stops.length - 1 &&
            dayAccommodations?.endAccommodation
          ) {
            void recalculateAccommodationTransit(
              activeDay.id,
              'end',
              dayAccommodations.endAccommodation,
              updatedStop,
              normalizeSimpleMode(
                activeDay.endAccommodationTransit?.mode ??
                  dayAccommodations.endAccommodation.defaultTransitMode ??
                  'train',
              ),
            )
          }
        }
      }
    }

    dialogHoursAbortRef.current?.abort()
    setStopDialog(null)
  }

  const handleMoveStop = (dayId: string, idx: number, delta: -1 | 1) => {
    const day = days.find((d) => d.id === dayId)
    if (!day) return
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= day.stops.length) return
    const nextStops = [...day.stops]
    const [moved] = nextStops.splice(idx, 1)
    nextStops.splice(targetIdx, 0, moved)

    updateDay(dayId, (d) => ({ ...d, stops: nextStops }))

    const res = resolveDayAccommodations(day, accommodations, days)
    if (nextStops[0]?.id !== day.stops[0]?.id && res.startAccommodation) {
      void recalculateAccommodationTransit(
        dayId,
        'start',
        res.startAccommodation,
        nextStops[0],
        normalizeSimpleMode(
          day.startAccommodationTransit?.mode ??
            res.startAccommodation.defaultTransitMode ??
            'train',
        ),
      )
    }
    const prevLast = day.stops[day.stops.length - 1]
    const nextLast = nextStops[nextStops.length - 1]
    if (nextLast?.id !== prevLast?.id && res.endAccommodation) {
      void recalculateAccommodationTransit(
        dayId,
        'end',
        res.endAccommodation,
        nextLast,
        normalizeSimpleMode(
          day.endAccommodationTransit?.mode ??
            res.endAccommodation.defaultTransitMode ??
            'train',
        ),
      )
    }
  }

  const handleDeleteStop = (dayId: string, stop: ItineraryStop) => {
    const confirmed = window.confirm(`Delete stop "${stop.title}"?`)
    if (!confirmed) return
    const day = days.find((d) => d.id === dayId)
    const nextStops = day ? day.stops.filter((s) => s.id !== stop.id) : []

    updateDay(dayId, (d) => ({
      ...d,
      stops: d.stops.filter((s) => s.id !== stop.id),
      startAccommodationTransit:
        nextStops.length === 0 ? undefined : d.startAccommodationTransit,
      endAccommodationTransit:
        nextStops.length === 0 ? undefined : d.endAccommodationTransit,
    }))

    if (day && nextStops.length > 0) {
      const res = resolveDayAccommodations(day, accommodations, days)
      if (day.stops[0]?.id === stop.id && res.startAccommodation) {
        void recalculateAccommodationTransit(
          dayId,
          'start',
          res.startAccommodation,
          nextStops[0],
          normalizeSimpleMode(
            day.startAccommodationTransit?.mode ??
              res.startAccommodation.defaultTransitMode ??
              'train',
          ),
        )
      }
      if (
        day.stops[day.stops.length - 1]?.id === stop.id &&
        res.endAccommodation
      ) {
        void recalculateAccommodationTransit(
          dayId,
          'end',
          res.endAccommodation,
          nextStops[nextStops.length - 1],
          normalizeSimpleMode(
            day.endAccommodationTransit?.mode ??
              res.endAccommodation.defaultTransitMode ??
              'train',
          ),
        )
      }
    }
  }

  const handleRemoveTransit = (dayId: string, stopId: string) => {
    updateStop(dayId, stopId, (s) => ({
      ...s,
      transitToNext: undefined,
    }))
  }

  const handleSetStopSetOffTime = (
    dayId: string,
    stopId: string,
    nextTime: string | undefined,
  ) => {
    const cleanTime = nextTime?.trim() || undefined
    updateStop(dayId, stopId, (s) => {
      if (!s.transitToNext) return s
      const updatedLeg: TransitLeg = { ...s.transitToNext }
      if (cleanTime) {
        updatedLeg.setOffTime = cleanTime
      } else {
        delete updatedLeg.setOffTime
      }
      return { ...s, transitToNext: updatedLeg }
    })
  }

  const handleSetAccommodationSetOffTime = (
    dayId: string,
    side: 'start' | 'end',
    fallbackMode: SimpleTransitMode,
    nextTime: string | undefined,
  ) => {
    const cleanTime = nextTime?.trim() || undefined
    updateDay(dayId, (d) => {
      const current =
        side === 'start'
          ? d.startAccommodationTransit
          : d.endAccommodationTransit
      if (!current) {
        if (!cleanTime) return d
        const baseLeg: TransitLeg = {
          mode: fallbackMode,
          duration: '',
          label: TRANSIT_MODE_LABEL[fallbackMode],
          setOffTime: cleanTime,
        }
        return side === 'start'
          ? { ...d, startAccommodationTransit: baseLeg }
          : { ...d, endAccommodationTransit: baseLeg }
      }
      const updatedLeg: TransitLeg = { ...current }
      if (cleanTime) {
        updatedLeg.setOffTime = cleanTime
      } else {
        delete updatedLeg.setOffTime
      }
      return side === 'start'
        ? { ...d, startAccommodationTransit: updatedLeg }
        : { ...d, endAccommodationTransit: updatedLeg }
    })
  }

  const handleDownloadDayPdf = async (day: ItineraryDay) => {
    if (downloadingPdfDayId) return
    setDownloadingPdfDayId(day.id)
    setPdfFeedback(null)
    if (pdfFeedbackTimerRef.current !== null) {
      window.clearTimeout(pdfFeedbackTimerRef.current)
      pdfFeedbackTimerRef.current = null
    }
    try {
      const result = await downloadDayItineraryPdf(day, bundle)
      const optCount = result.nearbyOptionalVisits.length
      const stopsText = `${result.stopCount} planned ${result.stopCount === 1 ? 'stop' : 'stops'}`
      const optText =
        optCount > 0
          ? `${optCount} nearby optional ${optCount === 1 ? 'stop' : 'stops'} included`
          : 'no nearby optional stops detected'
      setPdfFeedback({
        dayId: day.id,
        kind: 'success',
        message: `Downloaded Day ${day.dayNumber} itinerary PDF (${stopsText} · ${optText}).`,
      })
      pdfFeedbackTimerRef.current = window.setTimeout(() => {
        setPdfFeedback((curr) => (curr?.dayId === day.id ? null : curr))
      }, 6000)
    } catch (err) {
      setPdfFeedback({
        dayId: day.id,
        kind: 'error',
        message:
          err instanceof Error
            ? `Could not create PDF: ${err.message}`
            : 'Could not create the day itinerary PDF. Please try again.',
      })
    } finally {
      setDownloadingPdfDayId((curr) => (curr === day.id ? null : curr))
    }
  }

  const isDownloadingActiveDayPdf = Boolean(
    activeDay && downloadingPdfDayId === activeDay.id,
  )
  const activeDayPdfFeedback =
    activeDay && pdfFeedback?.dayId === activeDay.id ? pdfFeedback : null

  return (
    <div className="space-y-5">
      {/* Day Selector Dropdown */}
      <section className="relative z-20 rounded-2xl border border-[#E5E9F0] bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              Itinerary Days ({days.length})
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Select a day to edit its date, city, title, stops, and transit.
            </p>
          </div>
          <button
            id="admin-add-day-btn"
            type="button"
            onClick={handleAddDay}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#1E7A6E]/30 bg-[#EDF7F5] px-3.5 py-2 text-xs font-bold text-[#155E55] transition-colors hover:bg-[#DEF0EC] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Day</span>
          </button>
        </div>

        <AdminDayDropdown
          days={days}
          activeDay={activeDay}
          onSelectDay={(dayId) => {
            setSelectedDayId(dayId)
            setOpenTransitPickerStopId(null)
          }}
        />
      </section>

      {activeDay && (
        <>
          {/* Day Details Card — Only Date, Region/City, Day Title, and Auto-Populated Historical Weather */}
          <section className={CARD_CLS}>
            <div className="flex flex-col gap-3 border-b border-[#F1F5F9] pb-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex shrink-0 whitespace-nowrap rounded-lg bg-[#1E7A6E] px-2.5 py-1 font-mono-code text-xs font-bold text-white">
                  DAY {activeDay.dayNumber}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-balance text-[#111827]">
                    {formatNoOrphans(activeDay.title || 'Untitled Day', {
                      mode: 'title',
                    })}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {formatDayDisplayDate(activeDay)} · {activeDay.region}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-1.5">
                <button
                  id="admin-download-day-pdf-btn"
                  type="button"
                  disabled={Boolean(downloadingPdfDayId)}
                  onClick={() => void handleDownloadDayPdf(activeDay)}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1B365D] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#142847] active:scale-[0.99] disabled:cursor-wait disabled:opacity-60 sm:w-auto"
                  title="Download a simplified PDF for this day including nearby optional stops"
                >
                  {isDownloadingActiveDayPdf ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <FileDown className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {isDownloadingActiveDayPdf
                      ? 'Preparing PDF…'
                      : "Download Day's Itinerary"}
                  </span>
                  <span className="rounded-md bg-white/18 px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-white">
                    PDF
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeDayIndex <= 0}
                    onClick={() => handleMoveDay(activeDayIndex, -1)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] hover:bg-slate-50 disabled:opacity-40 sm:min-h-[44px] sm:flex-initial"
                    title="Move day earlier"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    <span>Earlier</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeDayIndex >= days.length - 1}
                    onClick={() => handleMoveDay(activeDayIndex, 1)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] hover:bg-slate-50 disabled:opacity-40 sm:min-h-[44px] sm:flex-initial"
                    title="Move day later"
                  >
                    <span>Later</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={days.length <= 1}
                    onClick={() => handleDeleteDay(activeDay)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50/60 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100/70 disabled:opacity-40 sm:min-h-[44px] sm:flex-initial"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete Day</span>
                  </button>
                </div>
              </div>
            </div>

            {activeDayPdfFeedback && (
              <div
                role="status"
                className={`mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  activeDayPdfFeedback.kind === 'success'
                    ? 'border-[#BFE0DA] bg-[#EDF7F5] text-[#155E55]'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <span>{activeDayPdfFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setPdfFeedback(null)}
                  aria-label="Dismiss PDF status message"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Pick Date */}
              <div>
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

              {/* Region / City */}
              <div>
                <label
                  htmlFor={`day-city-${activeDay.id}`}
                  className={LABEL_CLS}
                >
                  Region / City
                </label>
                <CityAutocomplete
                  id={`day-city-${activeDay.id}`}
                  value={activeDay.region}
                  onChangeText={(text) => {
                    lastAppliedWeatherRef.current = ''
                    updateDay(activeDay.id, (d) => ({ ...d, region: text }))
                  }}
                  onSelectCity={(city) => handleSelectCity(activeDay, city)}
                />
              </div>

              {/* Day Title */}
              <div>
                <label
                  htmlFor={`day-title-${activeDay.id}`}
                  className={LABEL_CLS}
                >
                  Day Title
                </label>
                <input
                  id={`day-title-${activeDay.id}`}
                  type="text"
                  value={activeDay.title}
                  onChange={(e) =>
                    updateDay(activeDay.id, (d) => ({
                      ...d,
                      title: e.target.value,
                    }))
                  }
                  placeholder="e.g. Arrival at Tokyo"
                  className={INPUT_CLS}
                />
              </div>

              {/* Weather Hint — Auto-populated from historical data based on date & city */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold tracking-wide text-[#475569] uppercase">
                    Weather Hint
                  </label>
                  {weatherLoading && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Loading historical weather...</span>
                    </span>
                  )}
                </div>

                <div
                  id={`day-weather-${activeDay.id}`}
                  className="flex min-h-[38px] items-center gap-2 rounded-xl border border-[#DCE2EC] bg-[#F1F5F9]/75 px-3 py-2 text-xs font-medium text-[#334155]"
                >
                  <CloudSun className="h-3.5 w-3.5 shrink-0 text-[#3B6E8C]" />
                  <span>
                    {activeDay.weatherHint ||
                      (weatherLoading
                        ? 'Fetching historical weather...'
                        : 'Select a date and city to auto-fill weather')}
                  </span>
                </div>

                {weatherSuggestion && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                    <CloudSun className="h-3 w-3 shrink-0 text-[#3B6E8C]" />
                    <span>
                      {weatherSuggestion.sourceLabel}:{' '}
                      <strong className="text-[#334155]">
                        {weatherSuggestion.hint}
                      </strong>
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Linked Accommodation Strip (managed in Accommodations section) */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <BedDouble className="h-4 w-4 shrink-0 text-[#1B365D]" />
                {dayAccommodations?.headerAccommodation ? (
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#64748B]">
                      Accommodation:
                    </span>
                    <span className="font-bold text-[#111827]">
                      {dayAccommodations.headerAccommodation.name}
                    </span>
                    {dayAccommodations.isCheckoutOnlyDay && (
                      <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                        Check-out morning
                      </span>
                    )}
                    {dayAccommodations.startAccommodation &&
                      dayAccommodations.endAccommodation &&
                      dayAccommodations.startAccommodation.id !==
                        dayAccommodations.endAccommodation.id && (
                        <span className="text-[11px] text-[#64748B]">
                          (Departing {dayAccommodations.startAccommodation.name})
                        </span>
                      )}
                  </div>
                ) : (
                  <span className="text-[#64748B]">
                    No accommodation linked for this date yet.
                  </span>
                )}
              </div>
              {onOpenAccommodations && (
                <button
                  type="button"
                  onClick={onOpenAccommodations}
                  className="shrink-0 text-[11px] font-bold text-[#1B365D] hover:underline"
                >
                  {dayAccommodations?.headerAccommodation
                    ? 'Edit in Bookings →'
                    : 'Add in Bookings →'}
                </button>
              )}
            </div>
          </section>

          {/* Stops & Transit Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111827]">
                  Day {activeDay.dayNumber} Stops ({activeDay.stops.length})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Add stops with a title, map location, header photo, and
                  description, then choose Train, Car, or Walk transit between
                  accommodation and stops.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div ref={bulkHoursMenuRef} className="relative">
                  <button
                    type="button"
                    disabled={Boolean(bulkHoursState?.running)}
                    onClick={() => setBulkHoursMenuOpen((prev) => !prev)}
                    className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-2 text-xs font-semibold text-[#1B365D] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    {bulkHoursState?.running ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CalendarClock className="h-3.5 w-3.5 text-[#1E7A6E]" />
                    )}
                    <span>Check Opening Hours</span>
                  </button>

                  {bulkHoursMenuOpen && (
                    <div className="absolute left-0 z-30 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DCE2EC] bg-white p-1.5 shadow-xl">
                      <div className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                        Check Against Day of Visit
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleBulkCheckHours('day-missing')}
                        className="flex min-h-[2.5rem] w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#111827] hover:bg-slate-100"
                      >
                        <span>Check unchecked on Day {activeDay.dayNumber}</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {
                            activeDay.stops.filter(
                              (s) => !resolveStopVisitDayStatus(s, activeDay),
                            ).length
                          }
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkCheckHours('trip-missing')}
                        className="flex min-h-[2.5rem] w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#111827] hover:bg-slate-100"
                      >
                        <span>Check all unchecked in trip</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {days.reduce(
                            (sum, d) =>
                              sum +
                              d.stops.filter(
                                (s) => !resolveStopVisitDayStatus(s, d),
                              ).length,
                            0,
                          )}
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#F1F5F9]" />
                      <button
                        type="button"
                        onClick={() => void handleBulkCheckHours('day-all')}
                        className="flex min-h-[2.5rem] w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#475569] hover:bg-slate-100"
                      >
                        <span>Re-check all Day {activeDay.dayNumber} stops</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {activeDay.stops.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkCheckHours('trip-all')}
                        className="flex min-h-[2.5rem] w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#475569] hover:bg-slate-100"
                      >
                        <span>Re-check every stop in trip</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {days.reduce((sum, d) => sum + d.stops.length, 0)}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <div ref={bulkMenuRef} className="relative">
                  <button
                    type="button"
                    disabled={Boolean(bulkPhotoState?.running)}
                    onClick={() => setBulkCrawlMenuOpen((prev) => !prev)}
                    className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-2 text-xs font-semibold text-[#1B365D] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    {bulkPhotoState?.running ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[#1E7A6E]" />
                    )}
                    <span>Crawl Google Maps Photos</span>
                  </button>

                  {bulkCrawlMenuOpen && (
                    <div className="absolute left-0 z-30 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DCE2EC] bg-white p-1.5 shadow-xl">
                      <div className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                        Auto-Pick Best Landscape Photo
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleBulkCrawlPhotos('day-missing')}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#111827] hover:bg-slate-100"
                      >
                        <span>Fill missing on Day {activeDay.dayNumber}</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {
                            activeDay.stops.filter(
                              (s) => getStopPhotos(s).length === 0,
                            ).length
                          }
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkCrawlPhotos('trip-missing')}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#111827] hover:bg-slate-100"
                      >
                        <span>Fill all missing across trip</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {days.reduce(
                            (sum, d) =>
                              sum +
                              d.stops.filter(
                                (s) => getStopPhotos(s).length === 0,
                              ).length,
                            0,
                          )}
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#F1F5F9]" />
                      <button
                        type="button"
                        onClick={() => void handleBulkCrawlPhotos('day-all')}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#475569] hover:bg-slate-100"
                      >
                        <span>Refresh all Day {activeDay.dayNumber} photos</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {activeDay.stops.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkCrawlPhotos('trip-all')}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#475569] hover:bg-slate-100"
                      >
                        <span>Refresh every stop in trip</span>
                        <span className="font-mono-code text-[10px] text-[#64748B]">
                          {days.reduce((sum, d) => sum + d.stops.length, 0)}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  id="admin-add-stop-btn"
                  type="button"
                  onClick={openAddStopDialog}
                  className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#176158]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Stop</span>
                </button>
              </div>
            </div>

            {bulkHoursState && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  bulkHoursState.error
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : bulkHoursState.running
                      ? 'border-sky-200 bg-sky-50 text-sky-900'
                      : bulkHoursState.closedCount > 0
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {bulkHoursState.running ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
                  ) : (
                    <CalendarClock className="h-4 w-4 shrink-0" />
                  )}
                  <span className="min-w-0">
                    {bulkHoursState.running
                      ? `Checking operating hours (${bulkHoursState.completed + 1} / ${bulkHoursState.total}): ${bulkHoursState.currentLabel}...`
                      : bulkHoursState.error || bulkHoursState.message}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {bulkHoursState.running ? (
                    <button
                      type="button"
                      onClick={() => bulkHoursAbortRef.current?.abort()}
                      className="rounded-lg border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setBulkHoursState(null)}
                      className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
                      aria-label="Dismiss opening hours check status"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {bulkPhotoState && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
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

            {activeDay.stops.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                <p className="text-sm font-semibold text-[#334155]">
                  No stops on Day {activeDay.dayNumber} yet
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Tap Add Stop to enter a title, pick a location, and write a
                  description.
                </p>
                <button
                  type="button"
                  onClick={openAddStopDialog}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142947]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Stop</span>
                </button>
              </div>
            ) : (
              <div className="space-y-0">
                {/* Start of Day: Accommodation Card + Transit to First Stop */}
                {dayAccommodations?.startAccommodation && (() => {
                  const startAcc = dayAccommodations.startAccommodation
                  const firstStop = activeDay.stops[0]
                  const startTransit = activeDay.startAccommodationTransit
                  const startHasCoords = Boolean(
                    getAccommodationCoords(startAcc, days),
                  )
                  const startAccStop = accommodationToVirtualStop(
                    startAcc,
                    activeDay.id,
                    days,
                  )
                  const activeStartMode = normalizeSimpleMode(
                    startTransit?.mode ?? startAcc.defaultTransitMode ?? 'train',
                  )
                  const startLocLabel = getAccommodationLocationLabel(startAcc)

                  return (
                    <div>
                      <div className="rounded-2xl border border-[#1B365D]/20 bg-[#F8FAFC] px-4 py-3 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1B365D]/12 text-[#1B365D]">
                              <BedDouble className="h-3.5 w-3.5" />
                            </span>
                            <span className="rounded-md bg-[#1B365D] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                              {dayAccommodations.isStartCheckout
                                ? 'Start · Check-out'
                                : 'Start · Stay'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleDayAccommodation(
                                activeDay,
                                'start',
                                false,
                              )
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] transition-colors hover:bg-slate-200/70 hover:text-[#111827]"
                            title="Hide start-of-day accommodation for this day"
                          >
                            <EyeOff className="h-3 w-3" />
                            <span>Hide</span>
                          </button>
                        </div>
                        <div className="mt-1.5 text-sm leading-snug font-bold text-balance text-[#111827]">
                          {formatNoOrphans(startAcc.name, { mode: 'title' })}
                        </div>
                        {startLocLabel && (
                          <div className="mt-0.5 flex items-start gap-1 text-[11px] text-[#64748B]">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#1E7A6E]" />
                            <span className="min-w-0 break-words text-pretty">
                              {formatNoOrphans(startLocLabel, { mode: 'body' })}
                            </span>
                          </div>
                        )}
                        {(() => {
                          const startPhotos = getAccommodationPhotos(startAcc)
                          const cover = startPhotos[0]
                          if (!cover || !resolveStopImageUrl(cover.url)) {
                            return null
                          }
                          return (
                            <div className="relative mt-2 overflow-hidden rounded-xl border border-[#E5E9F0] bg-slate-100">
                              <StopPhotoImg
                                rawUrl={cover.url}
                                alt={cover.alt?.trim() || startAcc.name}
                                loading="lazy"
                                className="aspect-[16/9] max-h-36 w-full object-cover"
                              />
                              {startPhotos.length > 1 && (
                                <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white backdrop-blur-xs">
                                  {startPhotos.length} photos
                                </span>
                              )}
                            </div>
                          )
                        })()}
                      </div>

                      {/* Transit Connector: Start Accommodation -> First Stop */}
                      <div className="relative flex flex-col items-center py-2.5">
                        <div
                          className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 border-l-2 border-dashed border-[#CBD5E1]"
                          aria-hidden="true"
                        />
                        {startHasCoords ? (
                          <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-1.5 shadow-2xs">
                            <div className="flex items-center gap-1">
                              {TRANSIT_OPTIONS.map((opt) => {
                                const Icon = opt.icon
                                const selected = activeStartMode === opt.mode
                                return (
                                  <button
                                    key={opt.mode}
                                    type="button"
                                    disabled={calculatingAccTransit.start}
                                    onClick={() =>
                                      void recalculateAccommodationTransit(
                                        activeDay.id,
                                        'start',
                                        startAcc,
                                        firstStop,
                                        opt.mode,
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                      selected
                                        ? 'bg-[#1B365D] text-white shadow-2xs'
                                        : 'text-[#475569] hover:bg-slate-100'
                                    }`}
                                  >
                                    <Icon className="h-3 w-3" />
                                    <span>{opt.label}</span>
                                  </button>
                                )
                              })}
                            </div>

                            <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" />

                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {calculatingAccTransit.start ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  <span>Calculating...</span>
                                </span>
                              ) : startTransit ? (
                                <>
                                  <span className="font-mono-code text-xs font-bold text-[#1E7A6E]">
                                    {startTransit.duration}
                                  </span>
                                  {typeof startTransit.distanceKm ===
                                    'number' &&
                                    startTransit.distanceKm > 0 && (
                                      <span className="text-[11px] text-[#64748B]">
                                        ({formatDistanceKm(startTransit.distanceKm)})
                                      </span>
                                    )}
                                </>
                              ) : (
                                <span className="text-[11px] text-[#64748B]">
                                  Choose transit mode
                                </span>
                              )}

                              <a
                                href={buildGoogleMapsDirectionsUrl(
                                  startAccStop,
                                  firstStop,
                                  activeStartMode,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#1B365D] hover:bg-slate-100"
                                title="Open directions in Google Maps"
                              >
                                <span>Maps</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>

                            <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" />

                            <SetOffTimeControl
                              id={`set-off-start-${activeDay.id}`}
                              value={startTransit?.setOffTime}
                              onChange={(nextTime) =>
                                handleSetAccommodationSetOffTime(
                                  activeDay.id,
                                  'start',
                                  activeStartMode,
                                  nextTime,
                                )
                              }
                              ariaLabel={`Set off time from ${startAcc.name}`}
                            />
                          </div>
                        ) : (
                          <div className="relative z-10 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
                            Select accommodation from map dropdown to calculate
                            transit time.
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })()}

                {/* Optional Start-of-Day Accommodation Toggle when hidden / not checked in yet */}
                {dayAccommodations &&
                  !dayAccommodations.startAccommodation &&
                  dayAccommodations.availableStartAccommodation && (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 px-3.5 py-2 text-[11px]">
                      <div className="flex min-w-0 items-center gap-1.5 text-[#64748B]">
                        <BedDouble className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                        <span>
                          {!dayAccommodations.defaultShowStart
                            ? 'Check-in day — starts directly at Stop 1'
                            : 'Start-of-day accommodation hidden'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleDayAccommodation(activeDay, 'start', true)
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCE2EC] bg-[#FAFBFD] px-2.5 py-1 font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                        <span>
                          Start from{' '}
                          {dayAccommodations.availableStartAccommodation.name}
                        </span>
                      </button>
                    </div>
                  )}

                {activeDay.stops.map((stop, idx) => {
                  const nextStop = activeDay.stops[idx + 1]
                  const locLabel = getStopLocationLabel(stop)
                  const purposeMeta = getStopPurpose(stop.purpose)
                  const PurposeIcon = purposeMeta?.icon
                  const transit = stop.transitToNext
                  const isPickerOpen = openTransitPickerStopId === stop.id
                  const isCalculating = calculatingTransitStopId === stop.id
                  const activeMode = transit
                    ? normalizeSimpleMode(transit.mode)
                    : null
                  const visitDayStatus = resolveStopVisitDayStatus(
                    stop,
                    activeDay,
                  )
                  const isHoursExpanded = expandedHoursStopId === stop.id
                  const isCheckingHours = checkingSingleStopId === stop.id

                  return (
                    <div key={stop.id}>
                      {/* Stop Card */}
                      <div className="rounded-2xl border border-[#E5E9F0] bg-white px-4 py-3.5 shadow-2xs transition-colors hover:border-slate-300">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1B365D] font-display text-xs font-bold text-white">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 flex-1 text-sm leading-snug font-bold text-balance text-[#111827]">
                            {formatNoOrphans(stop.title || 'Untitled Stop', {
                              mode: 'title',
                            })}
                          </span>
                        </div>

                        {locLabel && (
                          <div className="mt-1.5 flex items-start gap-1.5 text-xs text-[#475569]">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#1E7A6E]" />
                            <span className="min-w-0 break-words text-pretty">
                              {formatNoOrphans(locLabel, { mode: 'body' })}
                            </span>
                          </div>
                        )}

                        {(() => {
                          const photos = getStopPhotos(stop)
                          const cover = photos[0]
                          if (!cover || !resolveStopImageUrl(cover.url)) return null
                          return (
                            <div className="mt-2.5">
                              <div className="relative overflow-hidden rounded-xl border border-[#E5E9F0] bg-slate-100">
                                <StopPhotoImg
                                  rawUrl={cover.url}
                                  alt={cover.alt?.trim() || stop.title}
                                  loading="lazy"
                                  className="aspect-[16/9] max-h-44 w-full object-cover"
                                />
                                {photos.length > 1 && (
                                  <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white backdrop-blur-xs">
                                    {photos.length} photos
                                  </span>
                                )}
                                {cover?.attribution?.trim() && (
                                  <span className="pointer-events-none absolute right-2 bottom-2 max-w-[85%] truncate rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/95">
                                    {cover.attribution.trim()}
                                  </span>
                                )}
                              </div>
                              {photos.length > 1 && (
                                <div className="mt-1.5 flex items-center justify-center gap-1">
                                  {photos.map((_, pIdx) => (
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
                          )
                        })()}

                        {!isRichTextEmpty(stop.summary) && (
                          <div
                            className="overview-richtext stop-richtext admin-richtext admin-stop-richtext mt-2"
                            dangerouslySetInnerHTML={{
                              __html: formatRichTextForDisplay(stop.summary),
                            }}
                          />
                        )}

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

                            {visitDayStatus ? (
                              <VisitDayStatusBadge
                                resolved={visitDayStatus}
                                variant="admin"
                                expanded={isHoursExpanded}
                                onToggle={() =>
                                  setExpandedHoursStopId((curr) =>
                                    curr === stop.id ? null : stop.id,
                                  )
                                }
                              />
                            ) : stop.operatingHours?.seasonalWarning ? (
                              <button
                                type="button"
                                onClick={() => openEditStopDialog(stop)}
                                title={stop.operatingHours.seasonalWarning}
                                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                                <span>Verify seasonal hours</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isCheckingHours}
                                onClick={() =>
                                  void handleCheckSingleStopHours(
                                    activeDay,
                                    stop,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] transition-colors hover:border-[#1E7A6E] hover:text-[#1E7A6E] disabled:opacity-50"
                              >
                                {isCheckingHours ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <CalendarClock className="h-3 w-3" />
                                )}
                                <span>
                                  {isCheckingHours
                                    ? 'Checking...'
                                    : 'Check hours'}
                                </span>
                              </button>
                            )}
                          </div>

                          <div className="ml-auto flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                handleMoveStop(activeDay.id, idx, -1)
                              }
                              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827] disabled:opacity-30"
                              title="Move stop up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeDay.stops.length - 1}
                              onClick={() =>
                                handleMoveStop(activeDay.id, idx, 1)
                              }
                              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827] disabled:opacity-30"
                              title="Move stop down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditStopDialog(stop)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E9F0] bg-[#FAFBFD] px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:bg-slate-100"
                              title="Edit stop"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteStop(activeDay.id, stop)
                              }
                              className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                              title="Delete stop"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {visitDayStatus && isHoursExpanded && (
                          <VisitDayStatusDetails
                            resolved={visitDayStatus}
                            variant="admin"
                          />
                        )}
                      </div>

                      {/* Between 2 stops: Add Transit button or calculated Transit connector */}
                      {nextStop && (
                        <div className="relative flex flex-col items-center py-2.5">
                          <div
                            className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 border-l-2 border-dashed border-[#CBD5E1]"
                            aria-hidden="true"
                          />

                          {transit ? (
                            <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-1.5 shadow-2xs">
                              <div className="flex items-center gap-1">
                                {TRANSIT_OPTIONS.map((opt) => {
                                  const Icon = opt.icon
                                  const selected = activeMode === opt.mode
                                  return (
                                    <button
                                      key={opt.mode}
                                      type="button"
                                      disabled={isCalculating}
                                      onClick={() =>
                                        void recalculateTransitBetween(
                                          activeDay.id,
                                          stop,
                                          nextStop,
                                          opt.mode,
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                        selected
                                          ? 'bg-[#1B365D] text-white shadow-2xs'
                                          : 'text-[#475569] hover:bg-slate-100'
                                      }`}
                                    >
                                      <Icon className="h-3 w-3" />
                                      <span>{opt.label}</span>
                                    </button>
                                  )
                                })}
                              </div>

                              <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" />

                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                {isCalculating ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    <span>Calculating...</span>
                                  </span>
                                ) : (
                                  <>
                                    <span className="font-mono-code text-xs font-bold text-[#1E7A6E]">
                                      {transit.duration}
                                    </span>
                                    {transit.label &&
                                      !/^(Train|Car|Walk)\s*·/.test(
                                        transit.label,
                                      ) && (
                                        <span className="text-[11px] font-medium text-pretty text-[#334155]">
                                          ·{' '}
                                          {formatNoOrphans(transit.label, {
                                            mode: 'body',
                                          })}
                                        </span>
                                      )}
                                  </>
                                )}

                                {!isCalculating &&
                                  typeof transit.distanceKm === 'number' &&
                                  transit.distanceKm > 0 && (
                                    <span className="text-[11px] text-[#64748B]">
                                      ({formatDistanceKm(transit.distanceKm)})
                                    </span>
                                  )}

                                <a
                                  href={buildGoogleMapsDirectionsUrl(
                                    stop,
                                    nextStop,
                                    transit.mode,
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#1B365D] hover:bg-slate-100"
                                  title="Open directions in Google Maps"
                                >
                                  <span>Maps</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveTransit(activeDay.id, stop.id)
                                  }
                                  className="rounded-lg p-1 text-[#94A3B8] hover:bg-red-50 hover:text-red-600"
                                  title="Remove transit"
                                  aria-label="Remove transit"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" />

                              <SetOffTimeControl
                                id={`set-off-stop-${stop.id}`}
                                value={transit.setOffTime}
                                onChange={(nextTime) =>
                                  handleSetStopSetOffTime(
                                    activeDay.id,
                                    stop.id,
                                    nextTime,
                                  )
                                }
                                ariaLabel={`Set off time from ${stop.title}`}
                              />
                            </div>
                          ) : isPickerOpen ? (
                            <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#1B365D]/25 bg-white px-3 py-1.5 shadow-sm">
                              <span className="mr-1 text-[11px] font-semibold text-[#475569]">
                                Choose transit:
                              </span>
                              {TRANSIT_OPTIONS.map((opt) => {
                                const Icon = opt.icon
                                return (
                                  <button
                                    key={opt.mode}
                                    type="button"
                                    disabled={isCalculating}
                                    onClick={() =>
                                      void recalculateTransitBetween(
                                        activeDay.id,
                                        stop,
                                        nextStop,
                                        opt.mode,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-[#FAFBFD] px-2.5 py-1 text-xs font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white disabled:opacity-50"
                                  >
                                    {isCalculating ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Icon className="h-3.5 w-3.5" />
                                    )}
                                    <span>{opt.label}</span>
                                  </button>
                                )
                              })}
                              <button
                                type="button"
                                onClick={() => setOpenTransitPickerStopId(null)}
                                className="rounded-lg p-1 text-[#94A3B8] hover:bg-slate-100 hover:text-[#334155]"
                                aria-label="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              id={`add-transit-btn-${stop.id}`}
                              type="button"
                              onClick={() =>
                                setOpenTransitPickerStopId(stop.id)
                              }
                              className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white px-3 py-1 text-[11px] font-semibold text-[#1B365D] shadow-2xs transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Add Transit</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}

                {/* End of Day: Transit from Last Stop + Accommodation Card */}
                {dayAccommodations?.endAccommodation && (() => {
                  const endAcc = dayAccommodations.endAccommodation
                  const lastStop = activeDay.stops[activeDay.stops.length - 1]
                  const endTransit = activeDay.endAccommodationTransit
                  const endHasCoords = Boolean(
                    getAccommodationCoords(endAcc, days),
                  )
                  const endAccStop = accommodationToVirtualStop(
                    endAcc,
                    activeDay.id,
                    days,
                  )
                  const activeEndMode = normalizeSimpleMode(
                    endTransit?.mode ?? endAcc.defaultTransitMode ?? 'train',
                  )
                  const endLocLabel = getAccommodationLocationLabel(endAcc)

                  return (
                    <div>
                      {/* Transit Connector: Last Stop -> End Accommodation */}
                      <div className="relative flex flex-col items-center py-2.5">
                        <div
                          className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 border-l-2 border-dashed border-[#CBD5E1]"
                          aria-hidden="true"
                        />
                        {endHasCoords ? (
                          <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 rounded-xl border border-[#DCE2EC] bg-white px-3 py-1.5 shadow-2xs">
                            <div className="flex items-center gap-1">
                              {TRANSIT_OPTIONS.map((opt) => {
                                const Icon = opt.icon
                                const selected = activeEndMode === opt.mode
                                return (
                                  <button
                                    key={opt.mode}
                                    type="button"
                                    disabled={calculatingAccTransit.end}
                                    onClick={() =>
                                      void recalculateAccommodationTransit(
                                        activeDay.id,
                                        'end',
                                        endAcc,
                                        lastStop,
                                        opt.mode,
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                      selected
                                        ? 'bg-[#1B365D] text-white shadow-2xs'
                                        : 'text-[#475569] hover:bg-slate-100'
                                    }`}
                                  >
                                    <Icon className="h-3 w-3" />
                                    <span>{opt.label}</span>
                                  </button>
                                )
                              })}
                            </div>

                            <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" />

                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              {calculatingAccTransit.end ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  <span>Calculating...</span>
                                </span>
                              ) : endTransit ? (
                                <>
                                  <span className="font-mono-code text-xs font-bold text-[#1E7A6E]">
                                    {endTransit.duration}
                                  </span>
                                  {typeof endTransit.distanceKm === 'number' &&
                                    endTransit.distanceKm > 0 && (
                                      <span className="text-[11px] text-[#64748B]">
                                        ({formatDistanceKm(endTransit.distanceKm)})
                                      </span>
                                    )}
                                </>
                              ) : (
                                <span className="text-[11px] text-[#64748B]">
                                  Choose transit mode
                                </span>
                              )}

                              <a
                                href={buildGoogleMapsDirectionsUrl(
                                  lastStop,
                                  endAccStop,
                                  activeEndMode,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#1B365D] hover:bg-slate-100"
                                title="Open directions in Google Maps"
                              >
                                <span>Maps</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>

                            <span className="hidden h-4 w-px bg-[#E2E8F0] sm:inline-block" />

                            <SetOffTimeControl
                              id={`set-off-end-${activeDay.id}`}
                              value={endTransit?.setOffTime}
                              onChange={(nextTime) =>
                                handleSetAccommodationSetOffTime(
                                  activeDay.id,
                                  'end',
                                  activeEndMode,
                                  nextTime,
                                )
                              }
                              ariaLabel={`Set off time from ${lastStop.title} to ${endAcc.name}`}
                            />
                          </div>
                        ) : (
                          <div className="relative z-10 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
                            Select accommodation from map dropdown to calculate
                            transit time.
                          </div>
                        )}
                      </div>

                      <div className="rounded-2xl border border-[#1E7A6E]/25 bg-[#F8FAFC] px-4 py-3 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1E7A6E]/12 text-[#1E7A6E]">
                              <BedDouble className="h-3.5 w-3.5" />
                            </span>
                            <span className="rounded-md bg-[#1E7A6E] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                              {dayAccommodations.isEndCheckin
                                ? 'End · Check-in'
                                : 'End · Stay'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleDayAccommodation(
                                activeDay,
                                'end',
                                false,
                              )
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] transition-colors hover:bg-slate-200/70 hover:text-[#111827]"
                            title="Hide end-of-day accommodation for this day"
                          >
                            <EyeOff className="h-3 w-3" />
                            <span>Hide</span>
                          </button>
                        </div>
                        <div className="mt-1.5 text-sm leading-snug font-bold text-balance text-[#111827]">
                          {formatNoOrphans(endAcc.name, { mode: 'title' })}
                        </div>
                        {endLocLabel && (
                          <div className="mt-0.5 flex items-start gap-1 text-[11px] text-[#64748B]">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#1E7A6E]" />
                            <span className="min-w-0 break-words text-pretty">
                              {formatNoOrphans(endLocLabel, { mode: 'body' })}
                            </span>
                          </div>
                        )}
                        {(() => {
                          const endPhotos = getAccommodationPhotos(endAcc)
                          const cover = endPhotos[0]
                          if (!cover || !resolveStopImageUrl(cover.url)) {
                            return null
                          }
                          return (
                            <div className="relative mt-2 overflow-hidden rounded-xl border border-[#E5E9F0] bg-slate-100">
                              <StopPhotoImg
                                rawUrl={cover.url}
                                alt={cover.alt?.trim() || endAcc.name}
                                loading="lazy"
                                className="aspect-[16/9] max-h-36 w-full object-cover"
                              />
                              {endPhotos.length > 1 && (
                                <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white backdrop-blur-xs">
                                  {endPhotos.length} photos
                                </span>
                              )}
                            </div>
                          )
                        })()}
                      </div>
                    </div>
                  )
                })()}

                {/* Optional End-of-Day Accommodation Toggle when manually hidden */}
                {dayAccommodations &&
                  !dayAccommodations.endAccommodation &&
                  dayAccommodations.availableEndAccommodation && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 px-3.5 py-2 text-[11px]">
                      <div className="flex min-w-0 items-center gap-1.5 text-[#64748B]">
                        <BedDouble className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                        <span>End-of-day accommodation hidden</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleDayAccommodation(activeDay, 'end', true)
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCE2EC] bg-[#FAFBFD] px-2.5 py-1 font-semibold text-[#1E7A6E] transition-colors hover:border-[#1E7A6E] hover:bg-[#1E7A6E] hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                        <span>
                          End at{' '}
                          {dayAccommodations.availableEndAccommodation.name}
                        </span>
                      </button>
                    </div>
                  )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Add / Edit Stop Dialog Box (Title, Location, Purpose, Description) */}
      {stopDialog && activeDay && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F172A]/50 p-3 backdrop-blur-xs sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setStopDialog(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="stop-dialog-title"
            className="my-auto w-full max-w-2xl rounded-2xl border border-[#E5E9F0] bg-white p-4 shadow-2xl sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h3
                  id="stop-dialog-title"
                  className="text-base font-bold text-[#111827]"
                >
                  {stopDialog.mode === 'add'
                    ? `Add Stop to Day ${activeDay.dayNumber}`
                    : 'Edit Stop'}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Enter a title, pick a location &amp; purpose, and add a
                  description.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStopDialog(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStopDialog} className="mt-4 space-y-4">
              <div>
                <label htmlFor="stop-dialog-title-input" className={LABEL_CLS}>
                  Title
                </label>
                <input
                  id="stop-dialog-title-input"
                  type="text"
                  autoFocus
                  required
                  value={stopDialog.title}
                  onChange={(e) =>
                    setStopDialog((prev) =>
                      prev ? { ...prev, title: e.target.value } : null,
                    )
                  }
                  placeholder="e.g. Senso-ji Temple"
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label
                  htmlFor="stop-dialog-location-input"
                  className={LABEL_CLS}
                >
                  Location
                </label>
                <LocationAutocomplete
                  id="stop-dialog-location-input"
                  value={stopDialog.location}
                  hasCoordinates={
                    stopDialog.lat !== null && stopDialog.lng !== null
                  }
                  biasCity={activeDay.region}
                  onChangeText={(text) =>
                    setStopDialog((prev) =>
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
                  htmlFor="stop-dialog-purpose-select"
                  className={LABEL_CLS}
                >
                  Purpose
                </label>
                <PurposeDropdown
                  id="stop-dialog-purpose-select"
                  value={stopDialog.purpose}
                  onChange={(nextPurpose) =>
                    setStopDialog((prev) =>
                      prev ? { ...prev, purpose: nextPurpose } : null,
                    )
                  }
                />
              </div>

              {stopDialog.mode === 'edit' && stopDialog.setOffTarget && (
                <div>
                  <label
                    htmlFor="stop-dialog-set-off-time"
                    className={LABEL_CLS}
                  >
                    Set Off Time (Optional)
                  </label>
                  <SetOffTimeControl
                    id="stop-dialog-set-off-time"
                    variant="field"
                    value={stopDialog.setOffTime}
                    onChange={(nextTime) =>
                      setStopDialog((prev) =>
                        prev ? { ...prev, setOffTime: nextTime } : null,
                      )
                    }
                    ariaLabel="Optional set off time leaving this stop"
                  />
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Shown on the main itinerary transit pill (e.g. &ldquo;Set off 8.30am by Car&rdquo;).
                  </p>
                </div>
              )}

              <StopOperatingHoursField
                dayNumber={activeDay.dayNumber}
                dayDate={activeDay.date}
                dayWeekday={activeDay.weekday}
                title={stopDialog.title}
                location={stopDialog.location}
                value={stopDialog.operatingHours}
                checking={dialogHoursChecking}
                checkNote={dialogHoursNote}
                onChange={(nextOh) =>
                  setStopDialog((prev) =>
                    prev ? { ...prev, operatingHours: nextOh } : null,
                  )
                }
                onAutoCheck={() =>
                  void runDialogHoursCheck(
                    {
                      placeId: stopDialog.googlePlaceId,
                      title: stopDialog.title,
                      japaneseName: stopDialog.japaneseName,
                      location: stopDialog.location,
                      lat: stopDialog.lat,
                      lng: stopDialog.lng,
                      existing: stopDialog.operatingHours,
                    },
                    true,
                  )
                }
              />

              <StopPhotoPicker
                key={`photo-${stopDialog.stopId ?? 'new-stop'}`}
                title={stopDialog.title}
                japaneseName={stopDialog.japaneseName}
                location={stopDialog.location}
                lat={stopDialog.lat}
                lng={stopDialog.lng}
                googlePlaceId={stopDialog.googlePlaceId}
                photos={stopDialog.headerPhotos}
                onChangePhotos={({ photos, resolvedPlaceId }) =>
                  setStopDialog((prev) =>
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
                        setStopDialog(null)
                        onOpenPublish()
                      }
                    : undefined
                }
              />

              <div>
                <label htmlFor="stop-dialog-desc-input" className={LABEL_CLS}>
                  Description
                </label>
                <RichTextEditor
                  key={stopDialog.stopId ?? 'new-stop'}
                  id="stop-dialog-desc-input"
                  value={stopDialog.description}
                  onChange={(nextHtml) =>
                    setStopDialog((prev) =>
                      prev ? { ...prev, description: nextHtml } : null,
                    )
                  }
                  placeholder="Notes, highlights, or what to do at this stop..."
                  ariaLabel="Stop description editor"
                  minHeightClass="min-h-[160px] sm:min-h-[200px]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3.5">
                <button
                  type="button"
                  onClick={() => setStopDialog(null)}
                  className="rounded-xl border border-[#DCE2EC] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  id="stop-dialog-save-btn"
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158]"
                >
                  {stopDialog.mode === 'add' ? 'Add Stop' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
