import { Columns2, List, Map as MapIcon } from 'lucide-react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { MobileViewMode } from './DaySelectorBar'

interface MobileBottomNavProps {
  mobileView: MobileViewMode
  onSelectView: (view: MobileViewMode) => void
  activePalette: SeasonalPalette
}

export function MobileBottomNav({
  mobileView,
  onSelectView,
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
      active: mobileView === 'split',
      accent: tokens.primary,
      soft: tokens.primarySoft,
      onClick: () => onSelectView('split'),
    },
    {
      id: 'mobile-tab-timeline',
      label: 'Timeline',
      icon: List,
      active: mobileView === 'timeline',
      accent: tokens.secondary,
      soft: tokens.secondarySoft,
      onClick: () => onSelectView('timeline'),
    },
    {
      id: 'mobile-tab-map',
      label: 'Map',
      icon: MapIcon,
      active: mobileView === 'map',
      accent: tokens.botanical,
      soft: tokens.botanicalSoft,
      onClick: () => onSelectView('map'),
    },
  ]

  return (
    <nav
      aria-label="Mobile navigation"
      className="washi-bar safe-bottom z-40 shrink-0 border-t px-2 pt-1.5 lg:hidden"
    >
      <div className="grid grid-cols-3 gap-1">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              id={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[0.6875rem] font-semibold transition-all"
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
