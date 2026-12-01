import type { BookingStatus, StopCategory, TransitMode } from '../types/itinerary'

export interface CategoryMeta {
  id: StopCategory
  label: string
  shortLabel: string
  color: string
  bgSoft: string
  textColor: string
  borderColor: string
}

export const CATEGORY_META: Record<StopCategory, CategoryMeta> = {
  sightseeing: {
    id: 'sightseeing',
    label: 'Sightseeing',
    shortLabel: 'Sights',
    color: '#254E7A',
    bgSoft: 'bg-[#254E7A]/10',
    textColor: 'text-[#1E3F63]',
    borderColor: 'border-[#254E7A]/20',
  },
  food: {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Food',
    color: '#C85A32',
    bgSoft: 'bg-[#C85A32]/10',
    textColor: 'text-[#A64522]',
    borderColor: 'border-[#C85A32]/20',
  },
  stay: {
    id: 'stay',
    label: 'Stay & Onsen',
    shortLabel: 'Stay',
    color: '#1E7A6E',
    bgSoft: 'bg-[#1E7A6E]/10',
    textColor: 'text-[#166057]',
    borderColor: 'border-[#1E7A6E]/20',
  },
  transit: {
    id: 'transit',
    label: 'Transit',
    shortLabel: 'Transit',
    color: '#475569',
    bgSoft: 'bg-slate-600/10',
    textColor: 'text-slate-700',
    borderColor: 'border-slate-500/20',
  },
  family: {
    id: 'family',
    label: 'Family Fun',
    shortLabel: 'Family',
    color: '#B47616',
    bgSoft: 'bg-[#B47616]/12',
    textColor: 'text-[#8F5B0B]',
    borderColor: 'border-[#B47616]/25',
  },
}

export const CATEGORY_LIST: CategoryMeta[] = [
  CATEGORY_META.sightseeing,
  CATEGORY_META.food,
  CATEGORY_META.family,
  CATEGORY_META.stay,
  CATEGORY_META.transit,
]

export const BOOKING_META: Record<
  BookingStatus,
  { label: string; className: string }
> = {
  booked: {
    label: 'Booked',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  recommended: {
    label: 'Reserve Ahead',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'walk-in': {
    label: 'Walk-in',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  free: {
    label: 'Free Entry',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
}

export const TRANSIT_MODE_LABEL: Record<TransitMode, string> = {
  walk: 'Walk',
  train: 'JR Rail',
  bus: 'Local Bus',
  drive: 'Scenic Drive',
  ropeway: 'Ropeway',
}
