import { Columns2, Info, List, Map as MapIcon } from 'lucide-react'
import type { MobileViewMode } from './DaySelectorBar'
import type { ActiveTab } from './Header'

interface MobileBottomNavProps {
  activeTab: ActiveTab
  mobileView: MobileViewMode
  onSelectMode: (tab: ActiveTab, view?: MobileViewMode) => void
}

export function MobileBottomNav({
  activeTab,
  mobileView,
  onSelectMode,
}: MobileBottomNavProps) {
  const items: {
    id: string
    label: string
    icon: typeof Columns2
    active: boolean
    onClick: () => void
  }[] = [
    {
      id: 'mobile-tab-split',
      label: 'Split',
      icon: Columns2,
      active: activeTab === 'itinerary' && mobileView === 'split',
      onClick: () => onSelectMode('itinerary', 'split'),
    },
    {
      id: 'mobile-tab-timeline',
      label: 'Timeline',
      icon: List,
      active: activeTab === 'itinerary' && mobileView === 'timeline',
      onClick: () => onSelectMode('itinerary', 'timeline'),
    },
    {
      id: 'mobile-tab-map',
      label: 'Map',
      icon: MapIcon,
      active: activeTab === 'itinerary' && mobileView === 'map',
      onClick: () => onSelectMode('itinerary', 'map'),
    },
    {
      id: 'mobile-tab-info',
      label: 'Info Hub',
      icon: Info,
      active: activeTab === 'info',
      onClick: () => onSelectMode('info'),
    },
  ]

  return (
    <nav
      aria-label="Mobile navigation"
      className="safe-bottom z-40 shrink-0 border-t border-[#E5E9F0] bg-white/98 px-2 pt-1.5 backdrop-blur-md lg:hidden"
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
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                item.active
                  ? 'bg-[#1B365D]/10 text-[#1B365D]'
                  : 'text-[#64748B] active:bg-slate-100'
              }`}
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
