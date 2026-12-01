import {
  CheckCircle2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CATEGORY_LIST } from '../data/categories'
import type { StopCategory } from '../types/itinerary'

interface FilterBarProps {
  searchQuery: string
  onSearchChange: (q: string) => void
  activeCategory: StopCategory | 'all'
  onCategoryChange: (cat: StopCategory | 'all') => void
  categoryCounts: Record<StopCategory | 'all', number>
  onlyMustSee: boolean
  onToggleMustSee: () => void
  onlyKidFavorite: boolean
  onToggleKidFavorite: () => void
  hideCompleted: boolean
  onToggleHideCompleted: () => void
  hasActiveFilters: boolean
  onResetFilters: () => void
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  activeCategory,
  onCategoryChange,
  categoryCounts,
  onlyMustSee,
  onToggleMustSee,
  onlyKidFavorite,
  onToggleKidFavorite,
  hideCompleted,
  onToggleHideCompleted,
  hasActiveFilters,
  onResetFilters,
}: FilterBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const activePillFilterCount =
    (activeCategory !== 'all' ? 1 : 0) +
    (onlyMustSee ? 1 : 0) +
    (onlyKidFavorite ? 1 : 0) +
    (hideCompleted ? 1 : 0)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="shrink-0 border-b border-[#E5E9F0] bg-[#FAFBFD] px-3 py-2 sm:px-5 lg:py-3">
      {/* Search Row */}
      <div className="relative flex items-center gap-1.5 sm:gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] lg:h-4 lg:w-4" />
          <input
            ref={inputRef}
            id="itinerary-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search stops, ramen, onsen..."
            aria-label="Search itinerary stops"
            className="w-full rounded-xl border border-[#DCE2EC] bg-white py-1.5 pr-8 pl-8 text-xs text-[#111827] placeholder:text-[#94A3B8] shadow-2xs transition-colors focus:border-[#1B365D] focus:ring-2 focus:ring-[#1B365D]/12 focus:outline-none lg:py-2 lg:pr-14 lg:pl-9 lg:text-sm"
          />
          {searchQuery ? (
            <button
              id="clear-search-btn"
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono-code text-[10px] text-slate-400 lg:inline-block">
              /
            </kbd>
          )}
        </div>

        {/* Mobile Collapsible Filters Button (< lg) */}
        <button
          id="mobile-toggle-filters-btn"
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          aria-expanded={mobileFiltersOpen}
          className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors lg:hidden ${
            mobileFiltersOpen || activePillFilterCount > 0
              ? 'border-[#1B365D] bg-[#1B365D] text-white'
              : 'border-[#DCE2EC] bg-white text-[#334155]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Filter</span>
          {activePillFilterCount > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-white/25 px-1 font-mono-code text-[10px] font-bold text-white">
              {activePillFilterCount}
            </span>
          )}
        </button>

        {hasActiveFilters && (
          <button
            id="reset-filters-btn"
            type="button"
            onClick={onResetFilters}
            className="flex shrink-0 items-center gap-1 rounded-xl border border-[#DCE2EC] bg-white px-2 py-1.5 text-xs font-semibold text-[#475569] transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[#111827] lg:px-2.5 lg:py-2"
            title="Clear all filters"
            aria-label="Reset filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>

      {/* Category Pills & Quick Toggles (collapsible on mobile portrait, always visible on desktop) */}
      <div className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block`}>
        <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:mt-2.5">
          <button
            id="filter-cat-all"
            type="button"
            onClick={() => onCategoryChange('all')}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all lg:px-3 ${
              activeCategory === 'all'
                ? 'border-[#1B365D] bg-[#1B365D] text-white'
                : 'border-[#DCE2EC] bg-white text-[#475569] hover:border-slate-300 hover:text-[#111827]'
            }`}
          >
            <span>All</span>
            <span
              className={`font-mono-code text-[10px] ${
                activeCategory === 'all' ? 'text-white/80' : 'text-[#94A3B8]'
              }`}
            >
              {categoryCounts.all}
            </span>
          </button>

          {CATEGORY_LIST.map((cat) => {
            const isActive = activeCategory === cat.id
            return (
              <button
                key={cat.id}
                id={`filter-cat-${cat.id}`}
                type="button"
                onClick={() => onCategoryChange(isActive ? 'all' : cat.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all lg:px-3 ${
                  isActive
                    ? 'border-transparent text-white shadow-2xs'
                    : 'border-[#DCE2EC] bg-white text-[#334155] hover:border-slate-300 hover:bg-slate-50'
                }`}
                style={isActive ? { backgroundColor: cat.color } : undefined}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: isActive ? '#FFFFFF' : cat.color }}
                />
                <span>{cat.shortLabel}</span>
                <span
                  className={`font-mono-code text-[10px] ${
                    isActive ? 'text-white/80' : 'text-[#94A3B8]'
                  }`}
                >
                  {categoryCounts[cat.id]}
                </span>
              </button>
            )
          })}
        </div>

        {/* Quick Attribute Toggles */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            id="filter-toggle-must-see"
            type="button"
            onClick={onToggleMustSee}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              onlyMustSee
                ? 'border-[#C85A32]/40 bg-[#C85A32]/10 text-[#A64522]'
                : 'border-transparent bg-slate-100/90 text-[#475569] hover:bg-slate-200/70'
            }`}
          >
            <Star className="h-3 w-3" />
            <span>Must-See</span>
          </button>

          <button
            id="filter-toggle-kid-fav"
            type="button"
            onClick={onToggleKidFavorite}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              onlyKidFavorite
                ? 'border-[#B47616]/40 bg-[#B47616]/12 text-[#8F5B0B]'
                : 'border-transparent bg-slate-100/90 text-[#475569] hover:bg-slate-200/70'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>Kid Favorite</span>
          </button>

          <button
            id="filter-toggle-unvisited"
            type="button"
            onClick={onToggleHideCompleted}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              hideCompleted
                ? 'border-[#1E7A6E]/40 bg-[#1E7A6E]/10 text-[#166057]'
                : 'border-transparent bg-slate-100/90 text-[#475569] hover:bg-slate-200/70'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>Unvisited Only</span>
          </button>
        </div>
      </div>
    </div>
  )
}
