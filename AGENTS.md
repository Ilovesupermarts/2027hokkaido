# Project Rules

## Device Viewing Priority Rule

**Every change to the app (main site and Admin Studio) MUST be designed, optimised, and verified in this order of priority:**

1. **Mobile phone — portrait** (primary; e.g. 390×844)
2. **Tablet — landscape** (e.g. iPad 1180×820 / 1366×1024)
3. **Desktop** (e.g. 1280×800 and wider)

- **Design phone portrait first.** Unprefixed Tailwind classes are the phone-portrait layout; add `sm:` / `md:` / `lg:` / `landscape:` variants to adapt upward. Never build for desktop and then squeeze it down.
- **When priorities conflict, the higher-priority device wins.** Don't make phone portrait worse (smaller tap targets, hidden actions, extra scrolling, cramped text) to improve tablet or desktop.
- **Tablets are touch devices.** A landscape tablet is usually ≥1024px wide, so it gets the `lg:` / desktop (`DESKTOP_MEDIA_QUERY`) layout. Anything aimed at desktop must still work by touch: no hover-only controls or information, tap targets of at least ~44×44px, and swipe / pinch gestures where they fit.
- **Phone portrait essentials:** primary actions within thumb reach and never only behind hover; no horizontal page overflow; respect safe areas and `dvh` viewport units; readable at the Large / XL reader font sizes; one-handed use.
- **Verify on all three**, in priority order, before calling UI work done (e.g. Playwright `devices['iPhone 13']`, an iPad-landscape viewport with touch, then a desktop viewport). If a device was not checked, say so.

## Universal Location Input Rule

**Every input field that asks for a physical location, address, branch, station, airport, hotel, or place MUST use `LocationAutocomplete` (`src/admin/components/LocationAutocomplete.tsx`).**

- **Never** use a plain `<input type="text">` for location fields (stops, accommodations, car rental pick-up/drop-off branches, Shinkansen/train stations, airports, meeting points, or any future booking/itinerary location field).
- Store optional coordinates (`lat`, `lng`) and `googlePlaceId` alongside the location text in `src/types/itinerary.ts` so:
  - `LocationAutocomplete` displays the pinned checkmark (`hasCoordinates`) once a suggestion or Google Maps link/coordinates are selected.
  - Editing the text manually clears stale coordinates/place IDs until a new suggestion is selected.
  - Main-app views link directly to the pinned Google Maps place (`query_place_id` / coordinates) when available.
- Pass a relevant `biasCity` (e.g., the itinerary day's region matching the booking/stop date, falling back to `'Hokkaido'`).
- Ensure parent card/section containers around `LocationAutocomplete` do **not** set `overflow-hidden`, which would clip the absolute-positioned suggestion dropdown (`z-50`). Use `rounded-t-*` on headers instead.
