import { useCallback, useEffect, useMemo, useState } from 'react'
import { DaySelectorBar, type MobileViewMode } from './components/DaySelectorBar'
import { FilterBar } from './components/FilterBar'
import { Header, type ActiveTab } from './components/Header'
import { ItineraryMap } from './components/ItineraryMap'
import { TimelinePanel } from './components/TimelinePanel'
import { TripInfoHub } from './components/TripInfoHub'
import { CATEGORY_META } from './data/categories'
import { ALL_STOPS, ITINERARY_DAYS } from './data/itinerary'
import type { ItineraryStop, StopCategory } from './types/itinerary'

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
  const [activeTab, setActiveTab] = useState<ActiveTab>('itinerary')
  const [selectedDayId, setSelectedDayId] = useState<string>('day-1')
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null)
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null)
  const [selectionSource, setSelectionSource] = useState<
    'timeline' | 'map' | 'hub'
  >('timeline')
  const [mobileView, setMobileView] = useState<MobileViewMode>('timeline')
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
    [onlyMustSee, onlyKidFavorite, hideCompleted, completedStopIds, normalizedQuery],
  )

  // Per-day matching stop counts (across all filters) for DaySelectorBar badges
  const { stopCountByDay, totalMatchingStops } = useMemo(() => {
    const counts: Record<string, number> = {}
    let total = 0
    for (const day of ITINERARY_DAYS) {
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
  }, [matchesNonCategoryFilters, activeCategory])

  // Category pill counts within currently selected day scope
  const categoryCounts = useMemo(() => {
    const scopedDays =
      selectedDayId === 'all'
        ? ITINERARY_DAYS
        : ITINERARY_DAYS.filter((d) => d.id === selectedDayId)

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
  }, [selectedDayId, matchesNonCategoryFilters])

  // Visible days & stops rendered in Timeline and Map
  const visibleDays = useMemo(() => {
    const scopedDays =
      selectedDayId === 'all'
        ? ITINERARY_DAYS
        : ITINERARY_DAYS.filter((d) => d.id === selectedDayId)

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
  }, [selectedDayId, matchesNonCategoryFilters, activeCategory])

  // Unified pin numbers and colors so Timeline cards & Map pins match 1:1
  const { pinNumberMap, pinColorMap } = useMemo(() => {
    const numbers: Record<string, number> = {}
    const colors: Record<string, string> = {}

    if (selectedDayId === 'all') {
      let running = 1
      for (const day of ITINERARY_DAYS) {
        for (const stop of day.stops) {
          numbers[stop.id] = running++
          colors[stop.id] = day.accentColor
        }
      }
    } else {
      for (const day of ITINERARY_DAYS) {
        day.stops.forEach((stop, idx) => {
          numbers[stop.id] = idx + 1
          colors[stop.id] = CATEGORY_META[stop.category].color
        })
      }
    }
    return { pinNumberMap: numbers, pinColorMap: colors }
  }, [selectedDayId])

  const handleSelectDay = useCallback((dayId: string) => {
    setSelectedDayId(dayId)
    setSelectedStopId(null)
    setFitTrigger((n) => n + 1)
  }, [])

  const handleSelectStopFromTimeline = useCallback((stop: ItineraryStop) => {
    setSelectionSource('timeline')
    setSelectedStopId(stop.id)
  }, [])

  const handleSelectStopFromMap = useCallback((stop: ItineraryStop) => {
    setSelectionSource('map')
    setSelectedStopId(stop.id)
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

  const handleJumpToStopFromHub = useCallback((stopId: string) => {
    const target = ALL_STOPS.find((s) => s.id === stopId)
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
    setMobileView('map')
  }, [])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F7F9]">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        completedCount={completedStopIds.size}
        totalStops={ALL_STOPS.length}
      />

      {activeTab === 'info' ? (
        <TripInfoHub onJumpToStop={handleJumpToStopFromHub} />
      ) : (
        <>
          <DaySelectorBar
            days={ITINERARY_DAYS}
            selectedDayId={selectedDayId}
            onSelectDay={handleSelectDay}
            stopCountByDay={stopCountByDay}
            totalMatchingStops={totalMatchingStops}
            isFiltering={hasActiveFilters}
            mobileView={mobileView}
            onMobileViewChange={setMobileView}
          />

          {/* Main Split Workspace: Timeline (Left) + Synced Leaflet Map (Right) */}
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {/* Left Pane: Filters + Day-by-Day Timeline */}
            <aside
              className={`flex min-h-0 flex-col border-r border-[#E5E9F0] bg-[#F6F7F9] lg:flex lg:w-[48%] xl:w-[45%] ${
                mobileView === 'timeline' ? 'flex w-full' : 'hidden'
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
                selectedDayId={selectedDayId}
                selectedStopId={selectedStopId}
                hoveredStopId={hoveredStopId}
                selectionSource={selectionSource}
                pinNumberMap={pinNumberMap}
                pinColorMap={pinColorMap}
                completedStopIds={completedStopIds}
                onSelectStop={handleSelectStopFromTimeline}
                onHoverStop={setHoveredStopId}
                onToggleComplete={handleToggleComplete}
                onFocusDayOnMap={handleSelectDay}
                onResetFilters={handleResetFilters}
              />
            </aside>

            {/* Right Pane: Interactive Synced Leaflet Map */}
            <section
              className={`min-h-0 flex-1 lg:block ${
                mobileView === 'map' ? 'block w-full' : 'hidden'
              }`}
            >
              <ItineraryMap
                visibleDays={visibleDays}
                selectedDayId={selectedDayId}
                selectedStopId={selectedStopId}
                hoveredStopId={hoveredStopId}
                pinNumberMap={pinNumberMap}
                pinColorMap={pinColorMap}
                completedStopIds={completedStopIds}
                fitTrigger={fitTrigger}
                onSelectStopFromMap={handleSelectStopFromMap}
                onHoverStop={setHoveredStopId}
                isVisible={mobileView === 'map' || activeTab === 'itinerary'}
              />
            </section>
          </div>
        </>
      )}
    </div>
  )
}

export default App
