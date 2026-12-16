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
  /** Optional 24-hour "HH:mm" departure time (e.g. "08:30"), rendered as "Set off 8.30am by Car...". */
  setOffTime?: string;
}

export interface StopPhoto {
  url: string;
  alt?: string;
  attribution?: string;
  /**
   * Booking attachments only: `'pdf'` marks a PDF document stored in Google Drive.
   * For PDFs, `url` is the Drive inline URL of the original PDF file (its thumbnail
   * and "Drive" link), while `pdfPages` holds the rendered page images.
   * Omitted (or `'image'`) for ordinary photos/screenshots.
   */
  kind?: 'image' | 'pdf';
  /** Booking PDF attachments only: Drive inline URLs of each rendered page image. */
  pdfPages?: string[];
  /** Booking PDF attachments only: original PDF filename (display only). */
  fileName?: string;
  /**
   * Booking attachments only: true when the Drive file(s) behind `url` (and every
   * `pdfPages` entry) hold ciphertext encrypted with the family trip data key
   * (see `src/utils/familyLock.ts`). They are fetched via the Drive API and
   * decrypted in the browser.
   */
  encrypted?: boolean;
  /** Encrypted attachments only: MIME type of the original file (e.g. `image/jpeg`, `application/pdf`). */
  mimeType?: string;
}

export type VisitDayOpenStatus = 'open' | 'closed'

export interface StopOperatingHours {
  /** Evaluated or manually selected status for the stop's visit date. */
  status?: VisitDayOpenStatus
  /** When true, `status` overrides automatic rule evaluation. */
  manualOverride?: boolean
  /** Human-readable opening hours summary (e.g. "09:30–18:00 daily"). */
  hoursSummary?: string
  /**
   * Closure / opening schedule rule evaluated dynamically against the day's date.
   * Supports weekdays ("Closed Wed"), nth-weekday-of-month ("3rd Tue", "1st & 3rd Mon",
   * "第3火曜", "Tu[3] off"), seasonal rules ("Wed (Nov-Apr)"), and date ranges ("Dec 31-Jan 3").
   */
  closedRule?: string
  /** Optional 7-day weekday schedule strings from Google Places API. */
  weekdayDescriptions?: string[]
  /** Optional notes or sub-facility caveats (e.g. "Cafe closed Thu; retail open daily"). */
  notes?: string
  /** Official website URL if found during lookup. */
  websiteUrl?: string
  /** Source label (e.g. "Official website", "Google Maps", "OpenStreetMap", "Manual"). */
  source?: string
  /** Date when hours were last verified (YYYY-MM-DD). */
  verifiedAt?: string
  /**
   * Month (1-12) when Google Maps `weekdayDescriptions` were fetched.
   * Used to prevent current-season Google Maps closures (e.g. winter-only Monday closures
   * seen in Dec) from falsely flagging visits in a different season (e.g. June).
   */
  googleScheduleCapturedMonth?: number
  /**
   * Warning when a closure came only from an off-season Google Maps snapshot
   * and still needs official-website confirmation before marking Closed.
   */
  seasonalWarning?: string
}

export interface ItineraryStop {
  id: string
  dayId: string
  time: string
  duration: string
  showTime?: boolean
  title: string
  location?: string
  purpose?: string
  japaneseName: string
  category: StopCategory
  neighborhood: string
  address: string
  googlePlaceId?: string
  lat: number
  lng: number
  headerImage?: string
  headerImageAlt?: string
  headerImageAttribution?: string
  headerPhotos?: StopPhoto[]
  summary: string
  familyTip: string
  bookingStatus: BookingStatus
  estimatedCostJpy?: string
  mustSee?: boolean
  kidFavorite?: boolean
  tags: string[]
  transitToNext?: TransitLeg
  operatingHours?: StopOperatingHours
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

export type BookingCurrency = 'SGD' | 'JPY';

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
  confirmationNumber?: string;
  bookingNotes?: string;
  bookingScreenshots?: StopPhoto[];
  cost?: string;
  costCurrency?: BookingCurrency;
  /**
   * Public, non-secret hint written when booking details are locked: how many
   * private booking files this stay has, so the timeline can show a locked
   * "Booking Files" button before the family passcode is entered.
   */
  privateFileCount?: number;
  defaultTransitMode?: TransitMode;
  familyPerk: string;
  status: BookingStatus;
  stopId: string;
}

export interface CarRentalBooking {
  id: string;
  company: string;
  vehicleType: string;
  confirmationNumber: string;
  pickupDate: string; // YYYY-MM-DD
  pickupTime: string; // HH:mm
  pickupLocation: string;
  pickupLat?: number;
  pickupLng?: number;
  pickupGooglePlaceId?: string;
  dropoffDate: string; // YYYY-MM-DD
  dropoffTime: string; // HH:mm
  dropoffLocation: string;
  dropoffLat?: number;
  dropoffLng?: number;
  dropoffGooglePlaceId?: string;
  extras?: string;
  cost?: string;
  costCurrency?: BookingCurrency;
  /** @deprecated Legacy free-text price; replaced by `cost` + `costCurrency`. */
  price?: string;
  notes?: string;
  screenshots?: StopPhoto[];
}

export interface ShinkansenBooking {
  id: string;
  trainName: string;
  travelDate: string; // YYYY-MM-DD
  departureTime: string; // HH:mm
  arrivalTime: string; // HH:mm
  fromStation: string;
  fromLat?: number;
  fromLng?: number;
  fromGooglePlaceId?: string;
  toStation: string;
  toLat?: number;
  toLng?: number;
  toGooglePlaceId?: string;
  carNumber?: string;
  seatNumbers?: string;
  confirmationNumber: string;
  ticketType?: string;
  cost?: string;
  costCurrency?: BookingCurrency;
  notes?: string;
  screenshots?: StopPhoto[];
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

/**
 * Published, NON-secret metadata of the family passcode lock (see
 * `src/utils/familyLock.ts`). The passcode itself is never stored anywhere.
 */
export interface FamilyLockInfo {
  version: 1;
  /** Random id of the trip data key — changes only on a "full re-lock". */
  keyId: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  /** base64 PBKDF2 salt. */
  salt: string;
  /** base64 AES-GCM IV used to wrap the trip data key. */
  wrapIv: string;
  /** base64 trip data key, AES-GCM-wrapped with the passcode-derived key. */
  wrappedKey: string;
  /** base64 IV + ciphertext of a known string under the data key (verifier). */
  keyCheckIv: string;
  keyCheck: string;
  /** Shown in "check with …" when a passcode is wrong. */
  organiserName?: string;
  updatedAt: string;
}

/**
 * Encrypted envelope holding every booking's confirmation number, notes and
 * attachment list (AES-GCM with the trip data key).
 */
export interface EncryptedBookingSecrets {
  version: 1;
  keyId: string;
  iv: string;
  ciphertext: string;
  /**
   * LOCAL ONLY — Admin Studio drafts: canonical JSON of the decrypted secrets
   * this envelope was opened into, so unchanged secrets can re-use the same
   * ciphertext. Stripped before publishing; the publish guard refuses it.
   */
  openedJson?: string;
}

export interface OptionalVisit {
  id: string;
  title: string;
  japaneseName?: string;
  location: string;
  /** City or town used for grouping/filtering by location (e.g. "Sapporo", "Hakodate", "Otaru"). */
  city: string;
  purpose?: string;
  category: StopCategory;
  neighborhood?: string;
  googlePlaceId?: string;
  lat?: number;
  lng?: number;
  headerImage?: string;
  headerImageAlt?: string;
  headerImageAttribution?: string;
  headerPhotos?: StopPhoto[];
  summary: string;
}

export interface ItineraryBundle {
  version: number;
  updatedAt: string;
  themeSeasonMode?: ThemeSeasonMode;
  /**
   * "Drive viewer key": browser Google API key (Drive API only, restricted to
   * this site's referrer) published with the itinerary so the main app can fetch
   * locked booking files (and PDFs) from Google Drive. Required to show
   * encrypted booking files. (Field name kept for backwards compatibility.)
   */
  pdfViewerApiKey?: string;
  /** Family passcode lock metadata (non-secret). */
  familyLock?: FamilyLockInfo;
  /** Encrypted booking details (confirmation numbers, notes, attachment lists). */
  bookingSecrets?: EncryptedBookingSecrets;
  overviewTitle?: string;
  overviewContent?: string;
  quickInfo?: QuickInfoCard[];
  optionalVisits?: OptionalVisit[];
  tripMetadata: TripMetadata;
  days: ItineraryDay[];
  flights: FlightInfo[];
  accommodations: AccommodationInfo[];
  carRentals?: CarRentalBooking[];
  shinkansenBookings?: ShinkansenBooking[];
  transitGuide: TransitGuideItem[];
  packingList: PackingItem[];
  phrases: PhraseItem[];
  budgetBreakdown: BudgetCategory[];
}
