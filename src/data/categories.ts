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
    color: '#12354E',
    bgSoft: 'bg-[#12354E]/10',
    textColor: 'text-[#0D273B]',
    borderColor: 'border-[#12354E]/22',
  },
  food: {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Food',
    color: '#D8315B',
    bgSoft: 'bg-[#D8315B]/10',
    textColor: 'text-[#A81E44]',
    borderColor: 'border-[#D8315B]/24',
  },
  stay: {
    id: 'stay',
    label: 'Stay & Onsen',
    shortLabel: 'Stay',
    color: '#1E8E75',
    bgSoft: 'bg-[#1E8E75]/11',
    textColor: 'text-[#146956]',
    borderColor: 'border-[#1E8E75]/24',
  },
  transit: {
    id: 'transit',
    label: 'Transit',
    shortLabel: 'Transit',
    color: '#008AA1',
    bgSoft: 'bg-[#008AA1]/11',
    textColor: 'text-[#006678]',
    borderColor: 'border-[#008AA1]/24',
  },
  family: {
    id: 'family',
    label: 'Family Fun',
    shortLabel: 'Family',
    color: '#D97B1E',
    bgSoft: 'bg-[#E58A2B]/13',
    textColor: 'text-[#9F540D]',
    borderColor: 'border-[#D97B1E]/26',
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
  train: 'Train',
  bus: 'Bus',
  drive: 'Car',
  ropeway: 'Ropeway',
  flight: 'Flight',
}
