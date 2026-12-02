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
import type { SeasonalPalette } from '../theme/haishokuTheme'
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
  activePalette: SeasonalPalette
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
  activePalette,
}: FilterBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const { tokens, categoryColors } = activePalette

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
    <div className="washi-bar shrink-0 border-b px-3 py-2 sm:px-5 lg:py-3">
      {/* Search Row */}
      <div className="relative flex items-center gap-1.5 sm:gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wada-ink-muted)] lg:h-4 lg:w-4" />
          <input
            ref={inputRef}
            id="itinerary-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search stops, ramen, onsen..."
            aria-label="Search itinerary stops"
            className="w-full rounded-xl border border-[var(--wada-border)] bg-white/85 py-1.5 pr-8 pl-8 text-xs text-[var(--wada-ink)] placeholder:text-[var(--wada-ink-muted)]/75 shadow-2xs backdrop-blur-sm transition-all focus:border-[var(--wada-primary)] focus:bg-white focus:ring-2 focus:ring-[var(--wada-primary)]/18 focus:outline-none lg:py-2 lg:pr-14 lg:pl-9 lg:text-sm"
          />
          {searchQuery ? (
            <button
              id="clear-search-btn"
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[var(--wada-ink-muted)] hover:bg-black/5 hover:text-[var(--wada-ink)]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-[var(--wada-border)] bg-[var(--wada-paper)] px-1.5 py-0.5 font-mono-code text-[10px] text-[var(--wada-ink-muted)] lg:inline-block">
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
              ? 'border-transparent text-white shadow-xs'
              : 'border-[var(--wada-border)] bg-white/80 text-[var(--wada-ink)]'
          }`}
          style={
            mobileFiltersOpen || activePillFilterCount > 0
              ? { backgroundColor: tokens.primary }
              : undefined
          }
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
            className="flex shrink-0 items-center gap-1 rounded-xl border border-[var(--wada-border)] bg-white/80 px-2 py-1.5 text-xs font-semibold text-[var(--wada-ink-soft)] transition-colors hover:border-[var(--wada-border-strong)] hover:bg-white hover:text-[var(--wada-ink)] lg:px-2.5 lg:py-2"
            title="Clear all filters"
            aria-label="Reset filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>

      {/* Category Pills & Quick Toggles */}
      <div className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block`}>
        <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:mt-2.5">
          <button
            id="filter-cat-all"
            type="button"
            onClick={() => onCategoryChange('all')}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all lg:px-3 ${
              activeCategory === 'all'
                ? 'border-transparent text-white shadow-xs'
                : 'border-[var(--wada-border)] bg-white/75 text-[var(--wada-ink-soft)] hover:border-[var(--wada-border-strong)] hover:bg-white hover:text-[var(--wada-ink)]'
            }`}
            style={
              activeCategory === 'all'
                ? { backgroundColor: tokens.ink }
                : undefined
            }
          >
            <span>All</span>
            <span
              className={`font-mono-code text-[10px] ${
                activeCategory === 'all'
                  ? 'text-white/80'
                  : 'text-[var(--wada-ink-muted)]'
              }`}
            >
              {categoryCounts.all}
            </span>
          </button>

          {CATEGORY_LIST.map((cat) => {
            const isActive = activeCategory === cat.id
            const catStyle = categoryColors[cat.id]
            return (
              <button
                key={cat.id}
                id={`filter-cat-${cat.id}`}
                type="button"
                onClick={() => onCategoryChange(isActive ? 'all' : cat.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all lg:px-3 ${
                  isActive
                    ? 'border-transparent text-white shadow-xs'
                    : 'border-[var(--wada-border)] bg-white/75 text-[var(--wada-ink)] hover:border-[var(--wada-border-strong)] hover:bg-white'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: catStyle.color,
                        boxShadow: `0 4px 12px -4px ${catStyle.color}80`,
                      }
                    : undefined
                }
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: isActive ? '#FFFFFF' : catStyle.color,
                  }}
                />
                <span>{cat.shortLabel}</span>
                <span
                  className={`font-mono-code text-[10px] ${
                    isActive ? 'text-white/85' : 'text-[var(--wada-ink-muted)]'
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
            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all"
            style={
              onlyMustSee
                ? {
                    backgroundColor: tokens.primarySoft,
                    borderColor: `${tokens.primary}55`,
                    color: tokens.primaryDeep,
                  }
                : {
                    backgroundColor: 'rgba(255,255,255,0.62)',
                    borderColor: tokens.border,
                    color: tokens.inkSoft,
                  }
            }
          >
            <Star
              className={`h-3 w-3 ${onlyMustSee ? 'fill-current' : ''}`}
              style={{ color: onlyMustSee ? tokens.primary : tokens.inkMuted }}
            />
            <span>Must-See</span>
          </button>

          <button
            id="filter-toggle-kid-fav"
            type="button"
            onClick={onToggleKidFavorite}
            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all"
            style={
              onlyKidFavorite
                ? {
                    backgroundColor: tokens.tertiarySoft,
                    borderColor: `${tokens.tertiary}60`,
                    color: tokens.tertiaryDeep,
                  }
                : {
                    backgroundColor: 'rgba(255,255,255,0.62)',
                    borderColor: tokens.border,
                    color: tokens.inkSoft,
                  }
            }
          >
            <Sparkles
              className="h-3 w-3"
              style={{
                color: onlyKidFavorite ? tokens.tertiary : tokens.inkMuted,
              }}
            />
            <span>Kid Favorite</span>
          </button>

          <button
            id="filter-toggle-unvisited"
            type="button"
            onClick={onToggleHideCompleted}
            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all"
            style={
              hideCompleted
                ? {
                    backgroundColor: tokens.botanicalSoft,
                    borderColor: `${tokens.botanical}55`,
                    color: tokens.botanicalDeep,
                  }
                : {
                    backgroundColor: 'rgba(255,255,255,0.62)',
                    borderColor: tokens.border,
                    color: tokens.inkSoft,
                  }
            }
          >
            <CheckCircle2
              className="h-3 w-3"
              style={{
                color: hideCompleted ? tokens.botanical : tokens.inkMuted,
              }}
            />
            <span>Unvisited Only</span>
          </button>
        </div>
      </div>
    </div>
  )
}
