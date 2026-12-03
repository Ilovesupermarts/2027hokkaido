import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { DaySelectorBar, type MobileViewMode } from './components/DaySelectorBar'
import { Header } from './components/Header'
import { InkWashBackground } from './components/InkWashBackground'
import { IntroShowcase } from './components/IntroShowcase'
import { ItineraryMap } from './components/ItineraryMap'
import { MobileBottomNav } from './components/MobileBottomNav'
import { OverviewPanel } from './components/OverviewPanel'
import { TimelinePanel } from './components/TimelinePanel'
import { INTRO_PHOTOS } from './data/introContent'
import { deriveShortDateRange, useItineraryBundle } from './data/store'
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

export function App() {
  const { bundle } = useItineraryBundle()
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
  const [mobileView, setMobileView] = useState<MobileViewMode>('timeline')
  const [fitTrigger, setFitTrigger] = useState(0)
  const [locateTrigger, setLocateTrigger] = useState(0)
  const [isIntroCovering, setIsIntroCovering] = useState(hasIntroPhotos)
  const [isItineraryDocked, setIsItineraryDocked] = useState(!hasIntroPhotos)
  const isItineraryDockedRef = useRef(!hasIntroPhotos)
  const itineraryTouchStartYRef = useRef<number | null>(null)
  const itineraryTouchWasPartialRef = useRef(false)
  const hasFittedOnEnterRef = useRef(false)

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
      if (isItineraryDockedRef.current || e.touches.length !== 1) {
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

      if (!wasPartial || startY === null || e.changedTouches.length === 0) {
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

  const effectiveSelectedDayId = useMemo(() => {
    if (selectedDayId === 'overview') return 'overview'
    if (selectedDayId === 'all') return 'all'
    if (itineraryDays.some((d) => d.id === selectedDayId)) return selectedDayId
    return 'overview'
  }, [selectedDayId, itineraryDays])

  const isFullTripScope =
    effectiveSelectedDayId === 'overview' || effectiveSelectedDayId === 'all'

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

  const handleSelectDay = useCallback(
    (dayId: string) => {
      setSelectedDayId(dayId)
      setSelectedStopId(null)
      if (dayId === 'overview') {
        setMobileView((prev) => (prev === 'map' ? 'timeline' : prev))
      }
      setFitTrigger((n) => n + 1)
      scrollBridge.nudgeSwirl(0.75)
    },
    [scrollBridge],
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

  return (
    <div className="relative w-full bg-transparent">
      <InkWashBackground
        palette={activePalette}
        scrollBridge={scrollBridge}
        dayBiasIndex={activeDayBiasIndex}
        paused={isIntroCovering}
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
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          <section
            className={`order-1 lg:order-2 lg:block lg:h-auto lg:min-h-0 lg:flex-1 lg:border-b-0 ${
              mobileView === 'split'
                ? 'block h-[37%] min-h-[200px] shrink-0 border-b border-[var(--wada-border-strong)]'
                : mobileView === 'map'
                  ? 'block min-h-0 flex-1'
                  : 'hidden'
            }`}
          >
            <ItineraryMap
              visibleDays={visibleDays}
              allDays={itineraryDays}
              accommodations={bundle.accommodations}
              selectedDayId={effectiveSelectedDayId}
              selectedStopId={selectedStopId}
              hoveredStopId={hoveredStopId}
              pinNumberMap={pinNumberMap}
              pinColorMap={pinColorMap}
              dayColorMap={dayColorMap}
              activePalette={activePalette}
              fitTrigger={fitTrigger}
              locateTrigger={locateTrigger}
              onSelectStopFromMap={handleSelectStopFromMap}
              onHoverStop={setHoveredStopId}
              isVisible={showMobileMap}
              compactMobile={mobileView === 'split'}
            />
          </section>

          <aside
            className={`order-2 flex min-h-0 flex-col bg-transparent lg:order-1 lg:flex lg:w-[48%] lg:flex-none lg:border-r lg:border-[var(--wada-border-strong)] xl:w-[45%] ${
              showMobileTimeline ? 'flex flex-1' : 'hidden'
            }`}
          >
            {effectiveSelectedDayId === 'overview' ? (
              <OverviewPanel
                bundle={bundle}
                activePalette={activePalette}
                scrollBridge={scrollBridge}
                onSelectDay={handleSelectDay}
                scrollLocked={!isItineraryDocked}
              />
            ) : (
              <TimelinePanel
                visibleDays={visibleDays}
                allDays={itineraryDays}
                accommodations={bundle.accommodations}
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
                scrollLocked={!isItineraryDocked}
              />
            )}
          </aside>
        </div>

        <MobileBottomNav
          mobileView={mobileView}
          onSelectView={handleMobileViewSelect}
          activePalette={activePalette}
        />
      </main>
    </div>
  )
}

export default App
