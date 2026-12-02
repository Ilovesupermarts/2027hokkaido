import { useCallback, useEffect, useMemo, useState } from 'react'
import { DaySelectorBar, type MobileViewMode } from './components/DaySelectorBar'
import { FilterBar } from './components/FilterBar'
import { Header, type ActiveTab } from './components/Header'
import { ItineraryMap } from './components/ItineraryMap'
import { MobileBottomNav } from './components/MobileBottomNav'
import { TimelinePanel } from './components/TimelinePanel'
import { TripInfoHub } from './components/TripInfoHub'
import { CATEGORY_META } from './data/categories'
import {
  deriveCircuitRoute,
  deriveShortDateRange,
  useItineraryBundle,
} from './data/store'
import type { DayFlight, ItineraryStop, StopCategory } from './types/itinerary'

const COMPLETED_STORAGE_KEY = 'hokkaido2027_completed_stops_v1'

function loadCompletedStops(): Set<string> {
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((v): v is string => typeof v === 'string'))
      }
    }
  } catch {
    // ignore storage errors
  }
  return new Set()
}

export function App() {
  const { bundle } = useItineraryBundle()
  const itineraryDays = bundle.days
  const allStops = useMemo(
    () => itineraryDays.flatMap((day) => day.stops),
    [itineraryDays],
  )
  const shortDateRange = useMemo(() => deriveShortDateRange(bundle), [bundle])
  const circuitRoute = useMemo(() => deriveCircuitRoute(bundle), [bundle])

  const [activeTab, setActiveTab] = useState<ActiveTab>('itinerary')
  const [selectedDayId, setSelectedDayId] = useState<string>(
    () => itineraryDays[0]?.id ?? 'all',
  )
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null)
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null)
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null)
  const [selectionSource, setSelectionSource] = useState<
    'timeline' | 'map' | 'hub'
  >('timeline')
  // Default mobile portrait to 'split' (map on top + synced timeline below)
  const [mobileView, setMobileView] = useState<MobileViewMode>('split')
  const [fitTrigger, setFitTrigger] = useState(0)

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<StopCategory | 'all'>(
    'all',
  )
  const [onlyMustSee, setOnlyMustSee] = useState(false)
  const [onlyKidFavorite, setOnlyKidFavorite] = useState(false)
  const [hideCompleted, setHideCompleted] = useState(false)

  // Persistent visited stops checklist
  const [completedStopIds, setCompletedStopIds] = useState<Set<string>>(() =>
    loadCompletedStops(),
  )

  // Keep document title aligned with editable trip metadata
  useEffect(() => {
    document.title = `${bundle.tripMetadata.title} — Family Travel Itinerary & Interactive Map`
  }, [bundle.tripMetadata.title])

  // Ensure selectedDayId stays valid if days were edited/deleted in Admin
  const effectiveSelectedDayId = useMemo(() => {
    if (selectedDayId === 'all') return 'all'
    if (itineraryDays.some((d) => d.id === selectedDayId)) return selectedDayId
    return itineraryDays[0]?.id ?? 'all'
  }, [selectedDayId, itineraryDays])

  useEffect(() => {
    try {
      window.localStorage.setItem(
        COMPLETED_STORAGE_KEY,
        JSON.stringify(Array.from(completedStopIds)),
      )
    } catch {
      // ignore storage errors
    }
  }, [completedStopIds])

  const existingStopIdSet = useMemo(
    () => new Set(allStops.map((s) => s.id)),
    [allStops],
  )

  const validCompletedCount = useMemo(() => {
    let count = 0
    for (const id of completedStopIds) {
      if (existingStopIdSet.has(id)) count += 1
    }
    return count
  }, [completedStopIds, existingStopIdSet])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const hasActiveFilters =
    normalizedQuery.length > 0 ||
    activeCategory !== 'all' ||
    onlyMustSee ||
    onlyKidFavorite ||
    hideCompleted

  // Filter predicate (without category) so category pills show live counts for current search/toggles
  const matchesNonCategoryFilters = useCallback(
    (stop: ItineraryStop) => {
      if (onlyMustSee && !stop.mustSee) return false
      if (onlyKidFavorite && !stop.kidFavorite) return false
      if (hideCompleted && completedStopIds.has(stop.id)) return false
      if (normalizedQuery) {
        const haystack = [
          stop.title,
          stop.japaneseName,
          stop.neighborhood,
          stop.address,
          stop.summary,
          stop.familyTip,
          ...stop.tags,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(normalizedQuery)) return false
      }
      return true
    },
    [
      onlyMustSee,
      onlyKidFavorite,
      hideCompleted,
      completedStopIds,
      normalizedQuery,
    ],
  )

  // Per-day matching stop counts (across all filters) for DaySelectorBar badges
  const { stopCountByDay, totalMatchingStops } = useMemo(() => {
    const counts: Record<string, number> = {}
    let total = 0
    for (const day of itineraryDays) {
      const matched = day.stops.filter((stop) => {
        if (!matchesNonCategoryFilters(stop)) return false
        if (activeCategory !== 'all' && stop.category !== activeCategory) {
          return false
        }
        return true
      }).length
      counts[day.id] = matched
      total += matched
    }
    return { stopCountByDay: counts, totalMatchingStops: total }
  }, [itineraryDays, matchesNonCategoryFilters, activeCategory])

  // Category pill counts within currently selected day scope
  const categoryCounts = useMemo(() => {
    const scopedDays =
      effectiveSelectedDayId === 'all'
        ? itineraryDays
        : itineraryDays.filter((d) => d.id === effectiveSelectedDayId)

    const counts: Record<StopCategory | 'all', number> = {
      all: 0,
      sightseeing: 0,
      food: 0,
      stay: 0,
      transit: 0,
      family: 0,
    }

    for (const day of scopedDays) {
      for (const stop of day.stops) {
        if (!matchesNonCategoryFilters(stop)) continue
        counts.all += 1
        counts[stop.category] += 1
      }
    }
    return counts
  }, [itineraryDays, effectiveSelectedDayId, matchesNonCategoryFilters])

  // Visible days & stops rendered in Timeline and Map
  const visibleDays = useMemo(() => {
    const scopedDays =
      effectiveSelectedDayId === 'all'
        ? itineraryDays
        : itineraryDays.filter((d) => d.id === effectiveSelectedDayId)

    return scopedDays.map((day) => ({
      day,
      stops: day.stops.filter((stop) => {
        if (!matchesNonCategoryFilters(stop)) return false
        if (activeCategory !== 'all' && stop.category !== activeCategory) {
          return false
        }
        return true
      }),
    }))
  }, [
    itineraryDays,
    effectiveSelectedDayId,
    matchesNonCategoryFilters,
    activeCategory,
  ])

  // Unified pin numbers and colors so Timeline cards & Map pins match 1:1
  const { pinNumberMap, pinColorMap } = useMemo(() => {
    const numbers: Record<string, number> = {}
    const colors: Record<string, string> = {}

    if (effectiveSelectedDayId === 'all') {
      let running = 1
      for (const day of itineraryDays) {
        for (const stop of day.stops) {
          numbers[stop.id] = running++
          colors[stop.id] = day.accentColor
        }
      }
    } else {
      for (const day of itineraryDays) {
        day.stops.forEach((stop, idx) => {
          numbers[stop.id] = idx + 1
          colors[stop.id] = CATEGORY_META[stop.category].color
        })
      }
    }
    return { pinNumberMap: numbers, pinColorMap: colors }
  }, [itineraryDays, effectiveSelectedDayId])

  const handleSelectDay = useCallback((dayId: string) => {
    setSelectedDayId(dayId)
    setSelectedStopId(null)
    setSelectedFlightId(null)
    setFitTrigger((n) => n + 1)
  }, [])

  const handleSelectStopFromTimeline = useCallback((stop: ItineraryStop) => {
    setSelectionSource('timeline')
    setSelectedStopId(stop.id)
    setSelectedFlightId(null)
  }, [])

  const handleSelectFlightFromTimeline = useCallback((flight: DayFlight) => {
    setSelectedStopId(null)
    setSelectedFlightId(flight.id)
  }, [])

  const handleLocateStopOnMap = useCallback((stop: ItineraryStop) => {
    setSelectionSource('timeline')
    setSelectedStopId(stop.id)
    setSelectedFlightId(null)
    setMobileView('map')
  }, [])

  const handleSelectStopFromMap = useCallback((stop: ItineraryStop) => {
    setSelectionSource('map')
    setSelectedStopId(stop.id)
    setSelectedFlightId(null)
  }, [])

  const handleToggleComplete = useCallback((stopId: string) => {
    setCompletedStopIds((prev) => {
      const next = new Set(prev)
      if (next.has(stopId)) {
        next.delete(stopId)
      } else {
        next.add(stopId)
      }
      return next
    })
  }, [])

  const handleResetFilters = useCallback(() => {
    setSearchQuery('')
    setActiveCategory('all')
    setOnlyMustSee(false)
    setOnlyKidFavorite(false)
    setHideCompleted(false)
  }, [])

  const handleJumpToStopFromHub = useCallback(
    (stopId: string) => {
      const target = allStops.find((s) => s.id === stopId)
      if (!target) return
      setSearchQuery('')
      setActiveCategory('all')
      setOnlyMustSee(false)
      setOnlyKidFavorite(false)
      setHideCompleted(false)
      setSelectedDayId(target.dayId)
      setSelectionSource('hub')
      setSelectedStopId(target.id)
      setActiveTab('itinerary')
      setMobileView('split')
    },
    [allStops],
  )

  const handleMobileNavSelect = useCallback(
    (tab: ActiveTab, view?: MobileViewMode) => {
      setActiveTab(tab)
      if (view) {
        setMobileView(view)
      }
    },
    [],
  )

  const showMobileMap = mobileView === 'map' || mobileView === 'split'
  const showMobileTimeline = mobileView === 'timeline' || mobileView === 'split'

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#F6F7F9]">
      <Header
        tripMetadata={bundle.tripMetadata}
        shortDateRange={shortDateRange}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        completedCount={validCompletedCount}
        totalStops={allStops.length}
      />

      {activeTab === 'info' ? (
        <TripInfoHub
          bundle={bundle}
          circuitRoute={circuitRoute}
          onJumpToStop={handleJumpToStopFromHub}
        />
      ) : (
        <>
          <DaySelectorBar
            days={itineraryDays}
            selectedDayId={effectiveSelectedDayId}
            onSelectDay={handleSelectDay}
            stopCountByDay={stopCountByDay}
            totalMatchingStops={totalMatchingStops}
            isFiltering={hasActiveFilters}
          />

          {/* Main Workspace: Portrait Vertical Split (Map top + Timeline bottom) on Mobile, Side-by-Side (Timeline left + Map right) on Desktop */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
            {/* Map Pane: Top 38% in mobile Split, Full height in mobile Map, Right 52-55% on Desktop */}
            <section
              className={`order-1 lg:order-2 lg:block lg:h-auto lg:min-h-0 lg:flex-1 lg:border-b-0 ${
                mobileView === 'split'
                  ? 'block h-[37%] min-h-[200px] shrink-0 border-b border-[#DCE2EC]'
                  : mobileView === 'map'
                    ? 'block min-h-0 flex-1'
                    : 'hidden'
              }`}
            >
              <ItineraryMap
                visibleDays={visibleDays}
                selectedDayId={effectiveSelectedDayId}
                selectedStopId={selectedStopId}
                selectedFlightId={selectedFlightId}
                hoveredStopId={hoveredStopId}
                pinNumberMap={pinNumberMap}
                pinColorMap={pinColorMap}
                completedStopIds={completedStopIds}
                fitTrigger={fitTrigger}
                onSelectStopFromMap={handleSelectStopFromMap}
                onHoverStop={setHoveredStopId}
                isVisible={activeTab === 'itinerary' && showMobileMap}
                compactMobile={mobileView === 'split'}
              />
            </section>

            {/* Timeline Pane: Bottom 63% in mobile Split, Full height in mobile Timeline, Left 45-48% on Desktop */}
            <aside
              className={`order-2 flex min-h-0 flex-col bg-[#F6F7F9] lg:order-1 lg:flex lg:w-[48%] lg:flex-none lg:border-r lg:border-[#E5E9F0] xl:w-[45%] ${
                showMobileTimeline ? 'flex flex-1' : 'hidden'
              }`}
            >
              <FilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                activeCategory={activeCategory}
                onCategoryChange={setActiveCategory}
                categoryCounts={categoryCounts}
                onlyMustSee={onlyMustSee}
                onToggleMustSee={() => setOnlyMustSee((v) => !v)}
                onlyKidFavorite={onlyKidFavorite}
                onToggleKidFavorite={() => setOnlyKidFavorite((v) => !v)}
                hideCompleted={hideCompleted}
                onToggleHideCompleted={() => setHideCompleted((v) => !v)}
                hasActiveFilters={hasActiveFilters}
                onResetFilters={handleResetFilters}
              />

              <TimelinePanel
                visibleDays={visibleDays}
                selectedDayId={effectiveSelectedDayId}
                selectedStopId={selectedStopId}
                selectedFlightId={selectedFlightId}
                hoveredStopId={hoveredStopId}
                selectionSource={selectionSource}
                pinNumberMap={pinNumberMap}
                pinColorMap={pinColorMap}
                completedStopIds={completedStopIds}
                onSelectStop={handleSelectStopFromTimeline}
                onSelectFlight={handleSelectFlightFromTimeline}
                onLocateStopOnMap={handleLocateStopOnMap}
                onHoverStop={setHoveredStopId}
                onToggleComplete={handleToggleComplete}
                onFocusDayOnMap={handleSelectDay}
                onResetFilters={handleResetFilters}
              />
            </aside>
          </div>
        </>
      )}

      {/* Thumb-friendly Bottom Navigation Bar for Mobile Portrait (< lg) */}
      <MobileBottomNav
        activeTab={activeTab}
        mobileView={mobileView}
        onSelectMode={handleMobileNavSelect}
      />
    </div>
  )
}

export default App
