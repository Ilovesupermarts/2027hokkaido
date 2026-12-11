# Project Rules

## Universal Location Input Rule

**Every input field that asks for a physical location, address, branch, station, airport, hotel, or place MUST use `LocationAutocomplete` (`src/admin/components/LocationAutocomplete.tsx`).**

- **Never** use a plain `<input type="text">` for location fields (stops, accommodations, car rental pick-up/drop-off branches, Shinkansen/train stations, airports, meeting points, or any future booking/itinerary location field).
- Store optional coordinates (`lat`, `lng`) and `googlePlaceId` alongside the location text in `src/types/itinerary.ts` so:
  - `LocationAutocomplete` displays the pinned checkmark (`hasCoordinates`) once a suggestion or Google Maps link/coordinates are selected.
  - Editing the text manually clears stale coordinates/place IDs until a new suggestion is selected.
  - Main-app views link directly to the pinned Google Maps place (`query_place_id` / coordinates) when available.
- Pass a relevant `biasCity` (e.g., the itinerary day's region matching the booking/stop date, falling back to `'Hokkaido'`).
- Ensure parent card/section containers around `LocationAutocomplete` do **not** set `overflow-hidden`, which would clip the absolute-positioned suggestion dropdown (`z-50`). Use `rounded-t-*` on headers instead.
