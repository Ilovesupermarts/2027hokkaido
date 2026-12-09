export type StopCategory =
  | 'sightseeing'
  | 'food'
  | 'stay'
  | 'transit'
  | 'family';

export type TransitMode = 'walk' | 'train' | 'bus' | 'drive' | 'ropeway' | 'flight';

export type BookingStatus = 'booked' | 'recommended' | 'walk-in' | 'free';

export interface TransitLeg {
  mode: TransitMode;
  duration: string;
  label: string;
  distanceKm?: number;
  notes?: string;
}

export interface StopPhoto {
  url: string;
  alt?: string;
  attribution?: string;
}

export interface ItineraryStop {
  id: string;
  dayId: string;
  time: string;
  duration: string;
  showTime?: boolean;
  title: string;
  location?: string;
  purpose?: string;
  japaneseName: string;
  category: StopCategory;
  neighborhood: string;
  address: string;
  googlePlaceId?: string;
  lat: number;
  lng: number;
  headerImage?: string;
  headerImageAlt?: string;
  headerImageAttribution?: string;
  headerPhotos?: StopPhoto[];
  summary: string;
  familyTip: string;
  bookingStatus: BookingStatus;
  estimatedCostJpy?: string;
  mustSee?: boolean;
  kidFavorite?: boolean;
  tags: string[];
  transitToNext?: TransitLeg;
}

export interface DayFlight {
  id: string;
  flightNumber: string;
  airline?: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  duration?: string;
  notes?: string;
}

export interface ItineraryDay {
  id: string;
  dayNumber: number;
  date: string;
  shortDate: string;
  weekday: string;
  region: string;
  title: string;
  subtitle: string;
  accentColor: string;
  weatherHint: string;
  overnightBase: string;
  showStartAccommodation?: boolean;
  showEndAccommodation?: boolean;
  startAccommodationTransit?: TransitLeg;
  endAccommodationTransit?: TransitLeg;
  flights?: DayFlight[];
  stops: ItineraryStop[];
}

export interface FlightInfo {
  id: string;
  direction: 'Outbound' | 'Return';
  date: string;
  route: string;
  airports: string;
  flightCode: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  notes: string;
}

export interface AccommodationInfo {
  id: string;
  name: string;
  japaneseName: string;
  city: string;
  nights: string;
  dates: string;
  checkIn: string;
  checkOut: string;
  checkInDate?: string;
  checkOutDate?: string;
  location?: string;
  address: string;
  lat?: number;
  lng?: number;
  googlePlaceId?: string;
  headerImage?: string;
  headerImageAlt?: string;
  headerImageAttribution?: string;
  headerPhotos?: StopPhoto[];
  defaultTransitMode?: TransitMode;
  familyPerk: string;
  status: BookingStatus;
  stopId: string;
}

export interface TransitGuideItem {
  id: string;
  title: string;
  badge: string;
  description: string;
  tips: string[];
}

export interface PackingItem {
  id: string;
  category: 'Clothing & Layers' | 'Snow Footwear' | 'Kids Essentials' | 'Documents & Tech' | 'Onsen & Comfort';
  label: string;
  detail: string;
  defaultChecked?: boolean;
}

export interface PhraseItem {
  id: string;
  english: string;
  japanese: string;
  romaji: string;
  context: string;
}

export interface BudgetCategory {
  id: string;
  label: string;
  estimatedJpy: number;
  notes: string;
}

export interface TripMetadata {
  title: string;
  subtitle: string;
  dateRange: string;
  shortDateRange?: string;
  circuitRoute?: string;
  travelers: string;
  season: string;
  currencyNote: string;
  jpyPerUsd: number;
  emergencyContacts: {
    label: string;
    number: string;
    note: string;
  }[];
}

export type ThemeSeasonMode = 'auto' | 'winter' | 'spring' | 'summer' | 'autumn'

export interface QuickInfoCard {
  id: string;
  title: string;
  content: string;
}

export interface ItineraryBundle {
  version: number;
  updatedAt: string;
  themeSeasonMode?: ThemeSeasonMode;
  overviewTitle?: string;
  overviewContent?: string;
  quickInfo?: QuickInfoCard[];
  tripMetadata: TripMetadata;
  days: ItineraryDay[];
  flights: FlightInfo[];
  accommodations: AccommodationInfo[];
  transitGuide: TransitGuideItem[];
  packingList: PackingItem[];
  phrases: PhraseItem[];
  budgetBreakdown: BudgetCategory[];
}
