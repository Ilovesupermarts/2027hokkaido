import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { BookingsPanel } from './components/BookingsPanel'
import { DaySelectorBar, type MobileViewMode } from './components/DaySelectorBar'
import { Header } from './components/Header'
import { InkWashBackground } from './components/InkWashBackground'
import { IntroShowcase } from './components/IntroShowcase'
import { ItineraryMap } from './components/ItineraryMap'
import { MobileBottomNav } from './components/MobileBottomNav'
import { OptionalVisitsPanel } from './components/OptionalVisitsPanel'
import { OverviewPanel } from './components/OverviewPanel'
import {
  PhotoLightbox,
  type LightboxPhoto,
  type LightboxVariant,
  type PhotoLightboxState,
} from './components/PhotoLightbox'
import { QuickInfoPanel } from './components/QuickInfoPanel'
import { TimelinePanel } from './components/TimelinePanel'
import { INTRO_PHOTOS } from './data/introContent'
import { deriveShortDateRange, useItineraryBundle } from './data/store'
import {
  useTimelineSwipe,
  type SwipeDirection,
} from './hooks/useTimelineSwipe'
import {
  applyReaderFontSizeToDocument,
  loadReaderFontSize,
  saveReaderFontSize,
  type ReaderFontSize,
} from './theme/fontSize'
import {
  applySeasonalThemeToDocument,
  getSeasonalDayColor,
  resolveActivePalette,
} from './theme/haishokuTheme'
import { createInkScrollBridge } from './theme/inkScrollBridge'
import type { ItineraryStop } from './types/itinerary'
import { setPdfViewerApiKey } from './utils/pdfSource'
import { FamilyPasscodeDialog } from './components/FamilyPasscodeScreen'
import { useFamilyBookingLock } from './hooks/useFamilyBookingLock'
import { bookingAttachmentToLightboxPhoto } from './utils/bookingAttachments'
import {
  groupOptionalVisits,
  hasOptionalVisitCoords,
  optionalVisitToVirtualStop,
  type OptionalVisitGroupBy,
} from './utils/optionalVisits'
import { getBookingScreenshots } from './utils/stopImages'

type ViewportOrientation = 'portrait' | 'landscape'

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)'
const LANDSCAPE_MEDIA_QUERY = '(orientation: landscape)'

function getViewportOrientation(): ViewportOrientation {
  if (typeof window === 'undefined') return 'portrait'
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(LANDSCAPE_MEDIA_QUERY).matches
      ? 'landscape'
      : 'portrait'
  }
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'
}

function getIsDesktopLayout(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches
  }
  return window.innerWidth >= 1024
}

function getDefaultMobileView(
  orientation: ViewportOrientation,
): MobileViewMode {
  return orientation === 'landscape' ? 'split' : 'timeline'
}

export function App() {
  const { bundle } = useItineraryBundle()

  // Published "Drive viewer key": loads locked booking files & native PDFs from Drive
  // Set during render (idempotent) so it is ready before any child starts a download
  setPdfViewerApiKey(bundle.pdfViewerApiKey)

  // Family passcode: private booking details are decrypted into `viewBundle`
  const bookingLock = useFamilyBookingLock(bundle)
  const [unlockForAccommodationId, setUnlockForAccommodationId] = useState<
    string | null
  >(null)
  const itineraryDays = bundle.days
  const shortDateRange = useMemo(() => deriveShortDateRange(bundle), [bundle])
  const itinerarySectionRef = useRef<HTMLElement>(null)
  const hasIntroPhotos = INTRO_PHOTOS.length > 0

  // Sanzo Wada seasonal color theme configured in Admin Studio (or auto-matched to travel dates)
  const { activePalette } = useMemo(
    () => resolveActivePalette(bundle),
    [bundle],
  )

  useEffect(() => {
    applySeasonalThemeToDocument(activePalette)
  }, [activePalette])

  // Reader font size preference for easy reading
  const [fontSize, setFontSize] = useState<ReaderFontSize>(() =>
    loadReaderFontSize(),
  )

  useLayoutEffect(() => {
    applyReaderFontSizeToDocument(fontSize)
    saveReaderFontSize(fontSize)
    const rafId = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'))
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [fontSize])

  const [scrollBridge] = useState(() => createInkScrollBridge())

  const [selectedDayId, setSelectedDayId] = useState<string>('overview')
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null)
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null)
  const [selectionSource, setSelectionSource] = useState<'timeline' | 'map'>(
    'timeline',
  )
  const [isDesktopLayout, setIsDesktopLayout] = useState<boolean>(() =>
    getIsDesktopLayout(),
  )
  const orientationRef = useRef<ViewportOrientation>(getViewportOrientation())
  const [mobileView, setMobileView] = useState<MobileViewMode>(() =>
    getDefaultMobileView(getViewportOrientation()),
  )
  const [fitTrigger, setFitTrigger] = useState(0)
  const [locateTrigger, setLocateTrigger] = useState(0)
  const [isIntroCovering, setIsIntroCovering] = useState(hasIntroPhotos)
  const [isItineraryDocked, setIsItineraryDocked] = useState(!hasIntroPhotos)
  const isItineraryDockedRef = useRef(!hasIntroPhotos)
  const itineraryTouchStartYRef = useRef<number | null>(null)
  const itineraryTouchWasPartialRef = useRef(false)
  const hasFittedOnEnterRef = useRef(false)
  const [photoLightbox, setPhotoLightbox] = useState<PhotoLightboxState | null>(
    null,
  )
  const isPhotoLightboxOpen = photoLightbox !== null
  const isPhotoLightboxOpenRef = useRef(false)

  useEffect(() => {
    isPhotoLightboxOpenRef.current = isPhotoLightboxOpen
  }, [isPhotoLightboxOpen])

  const handleOpenPhotoLightbox = useCallback(
    (
      photos: LightboxPhoto[],
      initialIndex: number,
      title?: string,
      options?: { variant?: LightboxVariant },
    ) => {
      if (photos.length === 0) return
      setPhotoLightbox({
        photos,
        initialIndex,
        title,
        variant: options?.variant,
      })
    },
    [],
  )

  const handleClosePhotoLightbox = useCallback(() => {
    setPhotoLightbox(null)
  }, [])

  const handleRequestBookingUnlock = useCallback((accommodationId: string) => {
    setUnlockForAccommodationId(accommodationId)
  }, [])

  // Keep mobile default view synced with device orientation (portrait -> timeline, landscape -> split)
  // and track desktop breakpoint so Leaflet visibility stays accurate across resizes.
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return
    }

    const landscapeQuery = window.matchMedia(LANDSCAPE_MEDIA_QUERY)
    const desktopQuery = window.matchMedia(DESKTOP_MEDIA_QUERY)

    const syncOrientation = () => {
      const nextOrientation: ViewportOrientation = landscapeQuery.matches
        ? 'landscape'
        : 'portrait'
      if (nextOrientation !== orientationRef.current) {
        orientationRef.current = nextOrientation
        setMobileView(getDefaultMobileView(nextOrientation))
      }
    }

    const syncDesktop = () => {
      setIsDesktopLayout(desktopQuery.matches)
    }

    syncOrientation()
    syncDesktop()

    landscapeQuery.addEventListener('change', syncOrientation)
    desktopQuery.addEventListener('change', syncDesktop)
    window.addEventListener('orientationchange', syncOrientation)

    return () => {
      landscapeQuery.removeEventListener('change', syncOrientation)
      desktopQuery.removeEventListener('change', syncDesktop)
      window.removeEventListener('orientationchange', syncOrientation)
    }
  }, [])

  useEffect(() => {
    document.title = `${bundle.tripMetadata.title} — Travel Itinerary & Map`
  }, [bundle.tripMetadata.title])

  // Track whether the itinerary page is fully docked at the top of the viewport.
  // Until docked, internal scrolling on OverviewPanel / TimelinePanel stays disabled
  // so upward swipes scroll the itinerary page itself to the top.
  useEffect(() => {
    if (!hasIntroPhotos) return
    const updateDocked = () => {
      const el = itinerarySectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const atDocumentBottom =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 4
      const prev = isItineraryDockedRef.current
      const next = prev
        ? rect.top <= 20 || atDocumentBottom
        : rect.top <= 4 || atDocumentBottom
      if (next !== prev) {
        isItineraryDockedRef.current = next
        setIsItineraryDocked(next)
      }
    }

    updateDocked()
    window.addEventListener('scroll', updateDocked, { passive: true })
    window.addEventListener('resize', updateDocked, { passive: true })
    return () => {
      window.removeEventListener('scroll', updateDocked)
      window.removeEventListener('resize', updateDocked)
    }
  }, [hasIntroPhotos])

  // Ensure Leaflet map invalidates & fits cleanly the first time the user scrolls into the itinerary
  useEffect(() => {
    const el = itinerarySectionRef.current
    if (!el || !hasIntroPhotos || typeof IntersectionObserver === 'undefined') {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          window.dispatchEvent(new Event('resize'))
          if (!hasFittedOnEnterRef.current) {
            hasFittedOnEnterRef.current = true
            setFitTrigger((n) => n + 1)
          }
        }
      },
      { threshold: 0.15 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasIntroPhotos])

  const handleEnterItinerary = useCallback(() => {
    itinerarySectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [])

  // When the itinerary page is partially on screen (not yet docked at the top),
  // any upward swipe anywhere on the screen smoothly scrolls the itinerary page to the top.
  useEffect(() => {
    if (!hasIntroPhotos) return

    const onTouchStart = (e: globalThis.TouchEvent) => {
      if (
        isPhotoLightboxOpenRef.current ||
        isItineraryDockedRef.current ||
        e.touches.length !== 1
      ) {
        itineraryTouchStartYRef.current = null
        itineraryTouchWasPartialRef.current = false
        return
      }
      const el = itinerarySectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.top > 4 && rect.top < window.innerHeight - 24) {
        itineraryTouchStartYRef.current = e.touches[0].clientY
        itineraryTouchWasPartialRef.current = true
      } else {
        itineraryTouchStartYRef.current = null
        itineraryTouchWasPartialRef.current = false
      }
    }

    const onTouchEnd = (e: globalThis.TouchEvent) => {
      const startY = itineraryTouchStartYRef.current
      const wasPartial = itineraryTouchWasPartialRef.current
      itineraryTouchStartYRef.current = null
      itineraryTouchWasPartialRef.current = false

      if (
        isPhotoLightboxOpenRef.current ||
        !wasPartial ||
        startY === null ||
        e.changedTouches.length === 0
      ) {
        return
      }

      const endY = e.changedTouches[0].clientY
      const swipedUp = startY - endY > 18
      if (!swipedUp) return

      const el = itinerarySectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.top > 4) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchend', onTouchEnd)
    }
  }, [hasIntroPhotos])

  const [optionalVisitGroupBy, setOptionalVisitGroupBy] =
    useState<OptionalVisitGroupBy>('purpose')
  const [optionalVisitFilterKey, setOptionalVisitFilterKey] =
    useState<string>('all')

  const optionalVisits = useMemo(
    () => bundle.optionalVisits ?? [],
    [bundle.optionalVisits],
  )

  const optionalVisitGroups = useMemo(
    () =>
      groupOptionalVisits(optionalVisits, optionalVisitGroupBy, itineraryDays),
    [optionalVisits, optionalVisitGroupBy, itineraryDays],
  )

  const effectiveOptionalFilterKey = useMemo(() => {
    if (optionalVisitFilterKey === 'all') return 'all'
    return optionalVisitGroups.some((g) => g.key === optionalVisitFilterKey)
      ? optionalVisitFilterKey
      : 'all'
  }, [optionalVisitFilterKey, optionalVisitGroups])

  const effectiveSelectedDayId = useMemo(() => {
    if (selectedDayId === 'overview') return 'overview'
    if (selectedDayId === 'bookings') return 'bookings'
    if (selectedDayId === 'quick-info') return 'quick-info'
    if (selectedDayId === 'optional-visits') return 'optional-visits'
    if (selectedDayId === 'all') return 'all'
    if (itineraryDays.some((d) => d.id === selectedDayId)) return selectedDayId
    return 'overview'
  }, [selectedDayId, itineraryDays])

  const isFullTripScope =
    effectiveSelectedDayId === 'overview' ||
    effectiveSelectedDayId === 'bookings' ||
    effectiveSelectedDayId === 'quick-info' ||
    effectiveSelectedDayId === 'optional-visits' ||
    effectiveSelectedDayId === 'all'

  const dayColorMap = useMemo(() => {
    const map: Record<string, string> = {}
    itineraryDays.forEach((day, idx) => {
      map[day.id] = getSeasonalDayColor(day, idx, activePalette)
    })
    return map
  }, [itineraryDays, activePalette])

  const activeDayBiasIndex = useMemo(() => {
    if (isFullTripScope) return 0
    const idx = itineraryDays.findIndex((d) => d.id === effectiveSelectedDayId)
    return idx >= 0 ? idx + 1 : 0
  }, [isFullTripScope, effectiveSelectedDayId, itineraryDays])

  const visibleDays = useMemo(() => {
    const scopedDays = isFullTripScope
      ? itineraryDays
      : itineraryDays.filter((d) => d.id === effectiveSelectedDayId)

    return scopedDays.map((day) => ({
      day,
      stops: day.stops,
    }))
  }, [itineraryDays, isFullTripScope, effectiveSelectedDayId])

  const {
    optionalVisibleDays,
    optionalPinNumberMap,
    optionalPinColorMap,
  } = useMemo(() => {
    const groupAccentColors = [
      activePalette.tokens.tertiaryDeep,
      activePalette.tokens.primaryDeep,
      activePalette.tokens.secondaryDeep,
      activePalette.tokens.botanicalDeep,
      activePalette.tokens.accent5,
    ]
    const visibleGroups =
      effectiveOptionalFilterKey === 'all'
        ? optionalVisitGroups
        : optionalVisitGroups.filter((g) => g.key === effectiveOptionalFilterKey)

    const stops: ItineraryStop[] = []
    const numbers: Record<string, number> = {}
    const colors: Record<string, string> = {}
    let running = 1

    visibleGroups.forEach((group, idx) => {
      const originalIdx = optionalVisitGroups.findIndex(
        (g) => g.key === group.key,
      )
      const fallbackAccent =
        groupAccentColors[
          (originalIdx >= 0 ? originalIdx : idx) % groupAccentColors.length
        ]
      const groupColor = group.purposeOption?.textColor ?? fallbackAccent

      for (const visit of group.items) {
        colors[visit.id] = groupColor
        if (hasOptionalVisitCoords(visit)) {
          numbers[visit.id] = running++
          stops.push(optionalVisitToVirtualStop(visit))
        }
      }
    })

    const syntheticDays =
      stops.length > 0
        ? [
            {
              day: {
                id: 'optional-visits',
                dayNumber: 0,
                date: '',
                shortDate: '',
                weekday: '',
                region: 'Optional Visits',
                title: 'Optional Visits',
                subtitle: '',
                accentColor: activePalette.tokens.tertiaryDeep,
                weatherHint: '',
                overnightBase: '',
                stops,
              },
              stops,
            },
          ]
        : null

    return {
      optionalVisibleDays: syntheticDays,
      optionalPinNumberMap: numbers,
      optionalPinColorMap: colors,
    }
  }, [
    activePalette.tokens.accent5,
    activePalette.tokens.botanicalDeep,
    activePalette.tokens.primaryDeep,
    activePalette.tokens.secondaryDeep,
    activePalette.tokens.tertiaryDeep,
    effectiveOptionalFilterKey,
    optionalVisitGroups,
  ])

  const { pinNumberMap, pinColorMap } = useMemo(() => {
    const numbers: Record<string, number> = {}
    const colors: Record<string, string> = {}

    if (isFullTripScope) {
      let running = 1
      for (const day of itineraryDays) {
        const dayColor = dayColorMap[day.id] ?? day.accentColor
        for (const stop of day.stops) {
          numbers[stop.id] = running++
          colors[stop.id] = dayColor
        }
      }
    } else {
      for (const day of itineraryDays) {
        const dayColor = dayColorMap[day.id] ?? day.accentColor
        day.stops.forEach((stop, idx) => {
          numbers[stop.id] = idx + 1
          colors[stop.id] = dayColor
        })
      }
    }
    return { pinNumberMap: numbers, pinColorMap: colors }
  }, [itineraryDays, isFullTripScope, dayColorMap])

  const useOptionalVisitsMap =
    effectiveSelectedDayId === 'optional-visits' && optionalVisibleDays !== null
  const mapVisibleDays = useOptionalVisitsMap
    ? optionalVisibleDays
    : visibleDays
  const mapPinNumberMap = useOptionalVisitsMap
    ? optionalPinNumberMap
    : pinNumberMap
  const mapPinColorMap = useOptionalVisitsMap
    ? optionalPinColorMap
    : pinColorMap

  const timelineAsideRef = useRef<HTMLElement>(null)
  const [swipeTransition, setSwipeTransition] = useState<{
    direction: SwipeDirection
    nonce: number
  } | null>(null)

  const orderedDayIds = useMemo(
    () => [
      'overview',
      'bookings',
      'quick-info',
      'optional-visits',
      'all',
      ...itineraryDays.map((d) => d.id),
    ],
    [itineraryDays],
  )

  const currentDayOrderIdx = Math.max(
    0,
    orderedDayIds.indexOf(effectiveSelectedDayId),
  )
  const prevDayId =
    currentDayOrderIdx > 0 ? orderedDayIds[currentDayOrderIdx - 1] : null
  const nextDayId =
    currentDayOrderIdx < orderedDayIds.length - 1
      ? orderedDayIds[currentDayOrderIdx + 1]
      : null

  const getSwipeBadgeMeta = useCallback(
    (dayId: string | null) => {
      if (!dayId) return null
      if (dayId === 'overview') {
        return {
          label: 'Overview',
          color: activePalette.tokens.primaryDeep,
        }
      }
      if (dayId === 'bookings') {
        return {
          label: 'Bookings',
          color: activePalette.tokens.botanicalDeep,
        }
      }
      if (dayId === 'quick-info') {
        return {
          label: 'Quick Info',
          color: activePalette.tokens.secondaryDeep,
        }
      }
      if (dayId === 'optional-visits') {
        return {
          label: 'Optional Visits',
          color: activePalette.tokens.tertiaryDeep,
        }
      }
      if (dayId === 'all') {
        return {
          label: `All ${itineraryDays.length} ${itineraryDays.length === 1 ? 'Day' : 'Days'}`,
          color: activePalette.tokens.ink,
        }
      }
      const day = itineraryDays.find((d) => d.id === dayId)
      if (!day) return null
      return {
        label: `Day ${day.dayNumber}`,
        sublabel: day.shortDate,
        color: dayColorMap[day.id] ?? day.accentColor,
      }
    },
    [
      activePalette.tokens.botanicalDeep,
      activePalette.tokens.ink,
      activePalette.tokens.primaryDeep,
      activePalette.tokens.secondaryDeep,
      activePalette.tokens.tertiaryDeep,
      dayColorMap,
      itineraryDays,
    ],
  )

  const handleSelectDay = useCallback(
    (dayId: string) => {
      setSelectedDayId(dayId)
      setSelectedStopId(null)
      if (
        dayId === 'overview' ||
        dayId === 'bookings' ||
        dayId === 'quick-info' ||
        dayId === 'optional-visits'
      ) {
        setMobileView((prev) =>
          prev === 'map' ? getDefaultMobileView(orientationRef.current) : prev,
        )
      }
      setFitTrigger((n) => n + 1)
      scrollBridge.nudgeSwirl(0.75)
    },
    [scrollBridge],
  )

  const handleChangeOptionalGroupBy = useCallback(
    (next: OptionalVisitGroupBy) => {
      setOptionalVisitGroupBy(next)
      setOptionalVisitFilterKey('all')
      setSelectedStopId(null)
      setFitTrigger((n) => n + 1)
    },
    [],
  )

  const handleChangeOptionalFilterKey = useCallback((nextKey: string) => {
    setOptionalVisitFilterKey(nextKey)
    setSelectedStopId(null)
    setFitTrigger((n) => n + 1)
  }, [])

  const handleTimelineSwipe = useCallback(
    (direction: SwipeDirection) => {
      const targetDayId = direction === 'next' ? nextDayId : prevDayId
      if (!targetDayId) return
      setSwipeTransition((prev) => ({
        direction,
        nonce: (prev?.nonce ?? 0) + 1,
      }))
      handleSelectDay(targetDayId)
    },
    [handleSelectDay, nextDayId, prevDayId],
  )

  const handleSelectStopFromTimeline = useCallback((stop: ItineraryStop) => {
    setSelectionSource('timeline')
    setSelectedStopId(stop.id)
  }, [])

  const handleLocateStopOnMap = useCallback((stop: ItineraryStop) => {
    setSelectionSource('timeline')
    setSelectedStopId(stop.id)
    setMobileView('map')
    setLocateTrigger((n) => n + 1)
  }, [])

  const handleSelectStopFromMap = useCallback((stop: ItineraryStop) => {
    setSelectionSource('map')
    setSelectedStopId(stop.id)
  }, [])

  const handleMobileViewSelect = useCallback(
    (view: MobileViewMode) => {
      setMobileView(view)
      scrollBridge.nudgeSwirl(0.65)
    },
    [scrollBridge],
  )

  const showMobileMap = mobileView === 'map' || mobileView === 'split'
  const showMobileTimeline = mobileView === 'timeline' || mobileView === 'split'

  const timelineSwipe = useTimelineSwipe({
    containerRef: timelineAsideRef,
    enabled:
      !isPhotoLightboxOpen &&
      isItineraryDocked &&
      (isDesktopLayout || showMobileTimeline),
    canGoPrev: prevDayId !== null,
    canGoNext: nextDayId !== null,
    onSwipe: handleTimelineSwipe,
  })

  const pendingSwipeBadge = useMemo(() => {
    if (!timelineSwipe.isDragging || !timelineSwipe.pendingDirection) {
      return null
    }
    const targetId =
      timelineSwipe.pendingDirection === 'next' ? nextDayId : prevDayId
    const meta = getSwipeBadgeMeta(targetId)
    if (!meta) return null
    return {
      ...meta,
      direction: timelineSwipe.pendingDirection,
      ready: timelineSwipe.isReadyToCommit,
    }
  }, [
    getSwipeBadgeMeta,
    nextDayId,
    prevDayId,
    timelineSwipe.isDragging,
    timelineSwipe.isReadyToCommit,
    timelineSwipe.pendingDirection,
  ])

  const swipeAnimClass = useMemo(() => {
    if (!swipeTransition || timelineSwipe.isDragging) return ''
    const suffix = swipeTransition.nonce % 2 === 0 ? 'a' : 'b'
    return swipeTransition.direction === 'next'
      ? `timeline-swipe-from-right-${suffix}`
      : `timeline-swipe-from-left-${suffix}`
  }, [swipeTransition, timelineSwipe.isDragging])

  return (
    <>
      <div
        inert={isPhotoLightboxOpen || unlockForAccommodationId !== null}
        aria-hidden={isPhotoLightboxOpen || unlockForAccommodationId !== null || undefined}
        className={`relative w-full bg-transparent ${
          isPhotoLightboxOpen ? 'pointer-events-none select-none' : ''
        }`}
      >
        <InkWashBackground
          palette={activePalette}
          scrollBridge={scrollBridge}
          dayBiasIndex={activeDayBiasIndex}
          paused={isIntroCovering || isPhotoLightboxOpen}
        />

      {hasIntroPhotos && (
        <IntroShowcase
          scrollBridge={scrollBridge}
          onEnterItinerary={handleEnterItinerary}
          onIntroCoverChange={setIsIntroCovering}
        />
      )}

      <main
        id="itinerary"
        ref={itinerarySectionRef}
        className="relative z-30 flex h-[100dvh] flex-col overflow-hidden bg-transparent"
      >
        <Header
          tripMetadata={bundle.tripMetadata}
          shortDateRange={shortDateRange}
          activePalette={activePalette}
          fontSize={fontSize}
          onFontSizeChange={setFontSize}
        />

        <DaySelectorBar
          days={itineraryDays}
          selectedDayId={effectiveSelectedDayId}
          onSelectDay={handleSelectDay}
          activePalette={activePalette}
          dayColorMap={dayColorMap}
          quickInfoCount={(bundle.quickInfo ?? []).length}
          bookingsCount={
            (bundle.accommodations ?? []).length +
            (bundle.carRentals ?? []).length +
            (bundle.shinkansenBookings ?? []).length
          }
          optionalVisitsCount={optionalVisits.length}
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden max-lg:landscape:flex-row lg:flex-row">
          <section
            className={`order-1 max-lg:landscape:order-2 lg:order-2 lg:block lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink lg:border-b-0 ${
              mobileView === 'split'
                ? 'block h-[37%] min-h-[200px] shrink-0 border-b border-[var(--wada-border-strong)] max-lg:landscape:h-auto max-lg:landscape:min-h-0 max-lg:landscape:flex-1 max-lg:landscape:shrink max-lg:landscape:border-b-0'
                : mobileView === 'map'
                  ? 'block min-h-0 flex-1'
                  : 'hidden'
            }`}
          >
            <ItineraryMap
              visibleDays={mapVisibleDays}
              allDays={itineraryDays}
              accommodations={bundle.accommodations}
              optionalVisits={optionalVisits}
              selectedDayId={effectiveSelectedDayId}
              selectedStopId={selectedStopId}
              hoveredStopId={hoveredStopId}
              pinNumberMap={mapPinNumberMap}
              pinColorMap={mapPinColorMap}
              dayColorMap={dayColorMap}
              activePalette={activePalette}
              fitTrigger={fitTrigger}
              locateTrigger={locateTrigger}
              onSelectStopFromMap={handleSelectStopFromMap}
              onHoverStop={setHoveredStopId}
              onOpenPhotoLightbox={handleOpenPhotoLightbox}
              isVisible={isDesktopLayout || showMobileMap}
              compactMobile={!isDesktopLayout && mobileView === 'split'}
            />
          </section>

          <aside
            ref={timelineAsideRef}
            className={`relative order-2 flex min-h-0 flex-col overflow-x-hidden bg-transparent max-lg:landscape:order-1 lg:order-1 lg:flex lg:w-[48%] lg:flex-none lg:border-r lg:border-[var(--wada-border-strong)] xl:w-[45%] ${
              mobileView === 'split'
                ? 'flex flex-1 max-lg:landscape:w-[48%] max-lg:landscape:flex-none max-lg:landscape:border-r max-lg:landscape:border-[var(--wada-border-strong)]'
                : showMobileTimeline
                  ? 'flex flex-1'
                  : 'hidden'
            }`}
          >
            {pendingSwipeBadge && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 transition-all duration-150 ${
                  pendingSwipeBadge.direction === 'next' ? 'right-2.5' : 'left-2.5'
                } ${pendingSwipeBadge.ready ? 'scale-100 opacity-100' : 'scale-95 opacity-75'}`}
              >
                <div
                  className="washi-bar inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold shadow-md"
                  style={
                    pendingSwipeBadge.ready
                      ? {
                          backgroundColor: pendingSwipeBadge.color,
                          borderColor: pendingSwipeBadge.color,
                          color: '#FFFFFF',
                        }
                      : {
                          color: activePalette.tokens.ink,
                        }
                  }
                >
                  {pendingSwipeBadge.direction === 'prev' && (
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: pendingSwipeBadge.ready
                        ? '#FFFFFF'
                        : pendingSwipeBadge.color,
                    }}
                  />
                  <span>{pendingSwipeBadge.label}</span>
                  {pendingSwipeBadge.sublabel && (
                    <span
                      className={`font-mono-code text-[0.6875rem] font-semibold ${
                        pendingSwipeBadge.ready
                          ? 'text-white/85'
                          : 'text-[var(--wada-ink-muted)]'
                      }`}
                    >
                      {pendingSwipeBadge.sublabel}
                    </span>
                  )}
                  {pendingSwipeBadge.direction === 'next' && (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  )}
                </div>
              </div>
            )}

            <div
              onAnimationEnd={() => setSwipeTransition(null)}
              className={`flex min-h-0 flex-1 flex-col ${
                timelineSwipe.isDragging
                  ? ''
                  : swipeAnimClass || 'transition-transform duration-200 ease-out'
              }`}
              style={
                timelineSwipe.isDragging
                  ? {
                      transform: `translate3d(${timelineSwipe.dragOffsetX}px, 0, 0)`,
                      willChange: 'transform',
                    }
                  : undefined
              }
            >
              {effectiveSelectedDayId === 'overview' ? (
                <OverviewPanel
                  bundle={bundle}
                  activePalette={activePalette}
                  scrollBridge={scrollBridge}
                  onSelectDay={handleSelectDay}
                  scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}
                />
              ) : effectiveSelectedDayId === 'bookings' ? (
                <BookingsPanel
                  bundle={bookingLock.viewBundle}
                  bookingLock={bookingLock}
                  activePalette={activePalette}
                  scrollBridge={scrollBridge}
                  onOpenPhotoLightbox={handleOpenPhotoLightbox}
                  scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}
                />
              ) : effectiveSelectedDayId === 'quick-info' ? (
                <QuickInfoPanel
                  cards={bundle.quickInfo ?? []}
                  activePalette={activePalette}
                  scrollBridge={scrollBridge}
                  scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}
                />
              ) : effectiveSelectedDayId === 'optional-visits' ? (
                <OptionalVisitsPanel
                  visits={optionalVisits}
                  groups={optionalVisitGroups}
                  groupBy={optionalVisitGroupBy}
                  activeGroupKey={effectiveOptionalFilterKey}
                  onChangeGroupBy={handleChangeOptionalGroupBy}
                  onChangeActiveGroupKey={handleChangeOptionalFilterKey}
                  selectedStopId={selectedStopId}
                  hoveredStopId={hoveredStopId}
                  selectionSource={selectionSource}
                  pinNumberMap={optionalPinNumberMap}
                  pinColorMap={optionalPinColorMap}
                  activePalette={activePalette}
                  scrollBridge={scrollBridge}
                  onSelectStop={handleSelectStopFromTimeline}
                  onLocateStopOnMap={handleLocateStopOnMap}
                  onHoverStop={setHoveredStopId}
                  onOpenPhotoLightbox={handleOpenPhotoLightbox}
                  scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}
                />
              ) : (
                <TimelinePanel
                  visibleDays={visibleDays}
                  allDays={itineraryDays}
                  accommodations={bookingLock.viewBundle.accommodations}
                  onRequestBookingUnlock={
                    bookingLock.status === 'locked' ||
                    bookingLock.status === 'checking'
                      ? handleRequestBookingUnlock
                      : undefined
                  }
                  selectedDayId={effectiveSelectedDayId}
                  selectedStopId={selectedStopId}
                  hoveredStopId={hoveredStopId}
                  selectionSource={selectionSource}
                  pinNumberMap={pinNumberMap}
                  pinColorMap={pinColorMap}
                  dayColorMap={dayColorMap}
                  activePalette={activePalette}
                  scrollBridge={scrollBridge}
                  onSelectStop={handleSelectStopFromTimeline}
                  onLocateStopOnMap={handleLocateStopOnMap}
                  onHoverStop={setHoveredStopId}
                  onFocusDayOnMap={handleSelectDay}
                  onOpenPhotoLightbox={handleOpenPhotoLightbox}
                  scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}
                />
              )}
            </div>
          </aside>
        </div>

        <MobileBottomNav
          mobileView={mobileView}
          onSelectView={handleMobileViewSelect}
          activePalette={activePalette}
        />
      </main>
      </div>

      {unlockForAccommodationId && (
        <FamilyPasscodeDialog
          organiserName={bookingLock.organiserName}
          onUnlock={bookingLock.unlock}
          onClose={() => setUnlockForAccommodationId(null)}
          onSuccess={(result) => {
            const accId = unlockForAccommodationId
            setUnlockForAccommodationId(null)
            // Open the stay's booking files straight away
            const acc = result.bundle?.accommodations.find((a) => a.id === accId)
            if (!acc) return
            const shots = getBookingScreenshots(acc.bookingScreenshots, acc.name)
            if (shots.length === 0) return
            handleOpenPhotoLightbox(
              shots.map((s, idx) =>
                bookingAttachmentToLightboxPhoto(
                  s,
                  `${acc.name} booking ${s.kind === 'pdf' ? 'PDF' : 'screenshot'} ${idx + 1}`,
                ),
              ),
              0,
              `${acc.name} — Booking`,
              { variant: 'maximized' },
            )
          }}
        />
      )}

      {photoLightbox && (
        <PhotoLightbox
          photos={photoLightbox.photos}
          initialIndex={photoLightbox.initialIndex}
          title={photoLightbox.title}
          variant={photoLightbox.variant}
          onClose={handleClosePhotoLightbox}
        />
      )}
    </>
  )
}

export default App
