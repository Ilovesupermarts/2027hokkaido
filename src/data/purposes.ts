import {
  Aperture,
  BedDouble,
  Building2,
  CakeSlice,
  Camera,
  Car,
  Coffee,
  Compass,
  Landmark,
  Mountain,
  PawPrint,
  ShoppingBag,
  Snowflake,
  Soup,
  Store,
  Tag,
  Ticket,
  TrainFront,
  Trees,
  Utensils,
  UtensilsCrossed,
  Waves,
  type LucideIcon,
} from 'lucide-react'
import type { StopCategory } from '../types/itinerary'

export type StopPurposeGroup =
  | 'Food & Drink'
  | 'Sightseeing & Culture'
  | 'Nature & Activities'
  | 'Shopping & Stops'
  | 'Stay & Travel'

export interface StopPurposeOption {
  id: string
  label: string
  group: StopPurposeGroup
  category: StopCategory
  icon: LucideIcon
  /** Subtle Sanzo-Wada-friendly pill tint for display on cards */
  bgColor: string
  textColor: string
  borderColor: string
}

const FOOD_STYLE = {
  bgColor: 'rgba(184, 72, 64, 0.11)',
  textColor: '#9E3730',
  borderColor: 'rgba(184, 72, 64, 0.24)',
}

const SIGHT_STYLE = {
  bgColor: 'rgba(27, 54, 93, 0.10)',
  textColor: '#1B365D',
  borderColor: 'rgba(27, 54, 93, 0.22)',
}

const NATURE_STYLE = {
  bgColor: 'rgba(30, 122, 110, 0.11)',
  textColor: '#176157',
  borderColor: 'rgba(30, 122, 110, 0.24)',
}

const SHOPPING_STYLE = {
  bgColor: 'rgba(186, 112, 24, 0.12)',
  textColor: '#8F530B',
  borderColor: 'rgba(186, 112, 24, 0.26)',
}

const TRAVEL_STYLE = {
  bgColor: 'rgba(15, 118, 146, 0.11)',
  textColor: '#0E5D73',
  borderColor: 'rgba(15, 118, 146, 0.24)',
}

export const STOP_PURPOSES: StopPurposeOption[] = [
  // Food & Drink
  {
    id: 'breakfast',
    label: 'Breakfast',
    group: 'Food & Drink',
    category: 'food',
    icon: Coffee,
    ...FOOD_STYLE,
  },
  {
    id: 'lunch',
    label: 'Lunch',
    group: 'Food & Drink',
    category: 'food',
    icon: Utensils,
    ...FOOD_STYLE,
  },
  {
    id: 'dinner',
    label: 'Dinner',
    group: 'Food & Drink',
    category: 'food',
    icon: UtensilsCrossed,
    ...FOOD_STYLE,
  },
  {
    id: 'cafe-dessert',
    label: 'Cafe & Dessert',
    group: 'Food & Drink',
    category: 'food',
    icon: CakeSlice,
    ...FOOD_STYLE,
  },
  {
    id: 'street-food',
    label: 'Snacks & Street Food',
    group: 'Food & Drink',
    category: 'food',
    icon: Soup,
    ...FOOD_STYLE,
  },
  {
    id: 'farmers-market',
    label: 'Farmers & Morning Market',
    group: 'Food & Drink',
    category: 'food',
    icon: Store,
    ...FOOD_STYLE,
  },

  // Sightseeing & Culture
  {
    id: 'sightseeing',
    label: 'Sightseeing',
    group: 'Sightseeing & Culture',
    category: 'sightseeing',
    icon: Camera,
    ...SIGHT_STYLE,
  },
  {
    id: 'scenic-viewpoint',
    label: 'Scenic Viewpoint & Ropeway',
    group: 'Sightseeing & Culture',
    category: 'sightseeing',
    icon: Mountain,
    ...SIGHT_STYLE,
  },
  {
    id: 'shrine-temple',
    label: 'Shrine & Temple',
    group: 'Sightseeing & Culture',
    category: 'sightseeing',
    icon: Landmark,
    ...SIGHT_STYLE,
  },
  {
    id: 'museum-culture',
    label: 'Museum & Culture',
    group: 'Sightseeing & Culture',
    category: 'sightseeing',
    icon: Building2,
    ...SIGHT_STYLE,
  },
  {
    id: 'photo-spot',
    label: 'Photo Spot',
    group: 'Sightseeing & Culture',
    category: 'sightseeing',
    icon: Aperture,
    ...SIGHT_STYLE,
  },

  // Nature & Activities
  {
    id: 'nature-park',
    label: 'Nature & Park',
    group: 'Nature & Activities',
    category: 'sightseeing',
    icon: Trees,
    ...NATURE_STYLE,
  },
  {
    id: 'snow-winter',
    label: 'Snow & Winter Activity',
    group: 'Nature & Activities',
    category: 'family',
    icon: Snowflake,
    ...NATURE_STYLE,
  },
  {
    id: 'onsen-spa',
    label: 'Onsen & Hot Spring',
    group: 'Nature & Activities',
    category: 'stay',
    icon: Waves,
    ...NATURE_STYLE,
  },
  {
    id: 'zoo-farm-wildlife',
    label: 'Zoo, Farm & Wildlife',
    group: 'Nature & Activities',
    category: 'family',
    icon: PawPrint,
    ...NATURE_STYLE,
  },
  {
    id: 'theme-park-family',
    label: 'Theme Park & Family Fun',
    group: 'Nature & Activities',
    category: 'family',
    icon: Ticket,
    ...NATURE_STYLE,
  },

  // Shopping & Stops
  {
    id: 'shopping',
    label: 'Shopping & Souvenirs',
    group: 'Shopping & Stops',
    category: 'sightseeing',
    icon: ShoppingBag,
    ...SHOPPING_STYLE,
  },
  {
    id: 'road-station',
    label: 'Road Station / Rest Stop',
    group: 'Shopping & Stops',
    category: 'transit',
    icon: Compass,
    ...SHOPPING_STYLE,
  },

  // Stay & Travel
  {
    id: 'hotel-stay',
    label: 'Hotel / Check-in',
    group: 'Stay & Travel',
    category: 'stay',
    icon: BedDouble,
    ...TRAVEL_STYLE,
  },
  {
    id: 'transit-hub',
    label: 'Station / Airport / Transit',
    group: 'Stay & Travel',
    category: 'transit',
    icon: TrainFront,
    ...TRAVEL_STYLE,
  },
  {
    id: 'car-rental',
    label: 'Car Rental / Pickup',
    group: 'Stay & Travel',
    category: 'transit',
    icon: Car,
    ...TRAVEL_STYLE,
  },
]

export const STOP_PURPOSE_GROUPS: StopPurposeGroup[] = [
  'Food & Drink',
  'Sightseeing & Culture',
  'Nature & Activities',
  'Shopping & Stops',
  'Stay & Travel',
]

const PURPOSE_BY_ID = new Map<string, StopPurposeOption>(
  STOP_PURPOSES.map((p) => [p.id, p]),
)

const PURPOSE_BY_LABEL = new Map<string, StopPurposeOption>(
  STOP_PURPOSES.map((p) => [p.label.toLowerCase(), p]),
)

/**
 * Resolves a stored stop purpose ID (or custom string) into display metadata.
 */
export function getStopPurpose(value?: string): StopPurposeOption | null {
  const clean = value?.trim()
  if (!clean) return null

  const byId = PURPOSE_BY_ID.get(clean.toLowerCase())
  if (byId) return byId

  const byLabel = PURPOSE_BY_LABEL.get(clean.toLowerCase())
  if (byLabel) return byLabel

  return {
    id: clean,
    label: clean,
    group: 'Sightseeing & Culture',
    category: 'sightseeing',
    icon: Tag,
    ...SIGHT_STYLE,
  }
}
