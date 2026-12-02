import { Columns2, Info, List, Map as MapIcon } from 'lucide-react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { MobileViewMode } from './DaySelectorBar'
import type { ActiveTab } from './Header'

interface MobileBottomNavProps {
  activeTab: ActiveTab
  mobileView: MobileViewMode
  onSelectMode: (tab: ActiveTab, view?: MobileViewMode) => void
  activePalette: SeasonalPalette
}

export function MobileBottomNav({
  activeTab,
  mobileView,
  onSelectMode,
  activePalette,
}: MobileBottomNavProps) {
  const { tokens } = activePalette

  const items: {
    id: string
    label: string
    icon: typeof Columns2
    active: boolean
    accent: string
    soft: string
    onClick: () => void
  }[] = [
    {
      id: 'mobile-tab-split',
      label: 'Split',
      icon: Columns2,
      active: activeTab === 'itinerary' && mobileView === 'split',
      accent: tokens.primary,
      soft: tokens.primarySoft,
      onClick: () => onSelectMode('itinerary', 'split'),
    },
    {
      id: 'mobile-tab-timeline',
      label: 'Timeline',
      icon: List,
      active: activeTab === 'itinerary' && mobileView === 'timeline',
      accent: tokens.secondary,
      soft: tokens.secondarySoft,
      onClick: () => onSelectMode('itinerary', 'timeline'),
    },
    {
      id: 'mobile-tab-map',
      label: 'Map',
      icon: MapIcon,
      active: activeTab === 'itinerary' && mobileView === 'map',
      accent: tokens.botanical,
      soft: tokens.botanicalSoft,
      onClick: () => onSelectMode('itinerary', 'map'),
    },
    {
      id: 'mobile-tab-info',
      label: 'Info Hub',
      icon: Info,
      active: activeTab === 'info',
      accent: tokens.tertiaryDeep,
      soft: tokens.tertiarySoft,
      onClick: () => onSelectMode('info'),
    },
  ]

  return (
    <nav
      aria-label="Mobile navigation"
      className="washi-bar safe-bottom z-40 shrink-0 border-t px-2 pt-1.5 lg:hidden"
    >
      <div className="grid grid-cols-4 gap-1">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              id={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-all"
              style={
                item.active
                  ? {
                      backgroundColor: item.soft,
                      color: item.accent,
                    }
                  : {
                      color: tokens.inkMuted,
                    }
              }
            >
              <Icon
                className="h-4.5 w-4.5"
                strokeWidth={item.active ? 2.4 : 1.9}
              />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
