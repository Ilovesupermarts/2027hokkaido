import type {
  AccommodationInfo,
  BudgetCategory,
  FlightInfo,
  ItineraryBundle,
  ItineraryDay,
  ItineraryStop,
  PackingItem,
  PhraseItem,
  TransitGuideItem,
  TripMetadata,
} from '../types/itinerary'
import rawData from './itinerary-data.json'

export const DEFAULT_ITINERARY_BUNDLE = rawData as unknown as ItineraryBundle

export const TRIP_METADATA: TripMetadata = DEFAULT_ITINERARY_BUNDLE.tripMetadata
export const ITINERARY_DAYS: ItineraryDay[] = DEFAULT_ITINERARY_BUNDLE.days
export const ALL_STOPS: ItineraryStop[] = ITINERARY_DAYS.flatMap(
  (day) => day.stops,
)
export const FLIGHT_INFO: FlightInfo[] = DEFAULT_ITINERARY_BUNDLE.flights
export const ACCOMMODATIONS: AccommodationInfo[] =
  DEFAULT_ITINERARY_BUNDLE.accommodations
export const TRANSIT_GUIDE: TransitGuideItem[] =
  DEFAULT_ITINERARY_BUNDLE.transitGuide
export const DEFAULT_PACKING_LIST: PackingItem[] =
  DEFAULT_ITINERARY_BUNDLE.packingList
export const USEFUL_PHRASES: PhraseItem[] = DEFAULT_ITINERARY_BUNDLE.phrases
export const BUDGET_BREAKDOWN: BudgetCategory[] =
  DEFAULT_ITINERARY_BUNDLE.budgetBreakdown
