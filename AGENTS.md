# AGENTS.md — Hokkaido 2027 (`Ilovesupermarts/2027hokkaido`)

> **Shared instructions for every AI coding agent on this project (Claude Code, Gemini CLI/Code Assist, others).** This is the single source of truth: `CLAUDE.md` and `GEMINI.md` just import this file. Keep it up to date in the same PR as any change (see §7).
>
> **Project:** a client-side React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Leaflet family travel itinerary web app with a companion **Admin Studio** (`admin.html`), statically deployed to GitHub Pages. `README.md` is outdated (it still describes the original 8-day winter prototype); rely on this file and the code.

---

## 1. Non-Negotiable Rules & Invariants

### 1.1 Device Viewing Priority Rule

**Every change to the app (main site and Admin Studio) MUST be designed, optimised, and verified in this order of priority:**

1. **Mobile phone — portrait** (primary; e.g. 390×844)
2. **Tablet — landscape** (e.g. iPad 1180×820 / 1366×1024)
3. **Desktop** (e.g. 1280×800 and wider)

- **Design phone portrait first.** Unprefixed Tailwind classes are the phone-portrait layout; add `sm:` / `md:` / `lg:` / `landscape:` variants to adapt upward. Never build for desktop and then squeeze it down.
- **When priorities conflict, the higher-priority device wins.** Don't make phone portrait worse (smaller tap targets, hidden actions, extra scrolling, cramped text) to improve tablet or desktop.
- **Tablets are touch devices.** A landscape tablet is usually ≥1024px wide, so it gets the `lg:` / desktop (`DESKTOP_MEDIA_QUERY`) layout. Anything aimed at desktop must still work by touch: no hover-only controls or information, tap targets of at least ~44×44px, and swipe / pinch gestures where they fit.
- **Phone portrait essentials:** primary actions within thumb reach and never only behind hover; no horizontal page overflow; respect safe areas and `dvh` viewport units; readable at the Large / XL reader font sizes; one-handed use.
- **Verify on all three**, in priority order, before calling UI work done (e.g. Playwright `devices['iPhone 13']`, an iPad-landscape viewport with touch, then a desktop viewport). If a device was not checked, say so.

### 1.2 Universal Location Input Rule

**Every input field that asks for a physical location, address, branch, station, airport, hotel, or place MUST use `LocationAutocomplete` (`src/admin/components/LocationAutocomplete.tsx`).**

- **Never** use a plain `<input type="text">` for location fields (stops, accommodations, car rental pick-up/drop-off branches, Shinkansen/train stations, airports, meeting points, or any future booking/itinerary location field).
- Store optional coordinates (`lat`, `lng`) and `googlePlaceId` alongside the location text in `src/types/itinerary.ts` so:
  - `LocationAutocomplete` displays the pinned checkmark (`hasCoordinates`) once a suggestion or Google Maps link/coordinates are selected.
  - Editing the text manually clears stale coordinates/place IDs until a new suggestion is selected.
  - Main-app views link directly to the pinned Google Maps place (`query_place_id` / coordinates) when available.
- Pass a relevant `biasCity` (e.g., the itinerary day's region matching the booking/stop date, falling back to `'Hokkaido'`).
- Ensure parent card/section containers around `LocationAutocomplete` do **not** set `overflow-hidden`, which would clip the absolute-positioned suggestion dropdown (`z-50`). Use `rounded-t-*` on headers instead.

### 1.3 Booking Privacy: Family Passcode + Client-Side Encryption (end-to-end)

- The GitHub repo is PUBLIC and Drive "Anyone with the link" is not privacy, so booking data is encrypted in the browser. **Booking details and files must NEVER be published unencrypted.** GitHub and Google Drive only ever hold ciphertext.
- **Crypto (`src/utils/familyLock.ts`, WebCrypto only):** family passcode (normalised: NFKC, lowercase, collapsed spaces) → PBKDF2-SHA256 (600k iterations, random 16-byte salt) → KEK that AES-GCM-wraps a random AES-GCM-256 *trip data key*. Only non-secret metadata is published in `ItineraryBundle.familyLock` (salt, iterations, wrapped key + IV, `keyId`, key-check verifier, optional `organiserName`). The passcode is never stored or published. Random 12-byte IV per encryption. Files use the `HK27\x01` + IV + ciphertext format.
- **Sensitive fields** (`src/utils/bookingSecrets.ts`): accommodation `confirmationNumber` / `bookingNotes` / `bookingScreenshots` / `cost` / `costCurrency`, car rental & Shinkansen `confirmationNumber` / `notes` / `screenshots` / `cost` / `costCurrency` (plus legacy car rental `price`). Once `familyLock` exists, `sealBookingSecrets()` strips them into the encrypted `bundle.bookingSecrets` envelope (re-using the ciphertext when unchanged so `noChanges` still works) and writes the public hint `AccommodationInfo.privateFileCount`. Hotel names, locations, dates and header photos stay public.
- **Draft shapes:** sealed (published) vs opened (Admin draft: plaintext fields + `bookingSecrets.openedJson`, LOCAL ONLY). `bundlesHaveSameContent()` compares via `toComparableBundle()` (opened-but-unchanged == sealed) with key-order-insensitive JSON.
- **Booking files:** `BookingScreenshotUploader` encrypts images (after the cropper) and PDFs (original + rendered fallback JPEG pages, `pdfRender.ts`, max `MAX_PDF_PAGES` = 15) on-device and uploads `application/octet-stream` blobs via `uploadLockedBookingFile()` (`src/utils/bookingFileLocking.ts`). Attachments are marked `StopPhoto.encrypted: true` + `mimeType`; `url`/`pdfPages` are Drive `/file/d/<id>/view` URLs. Uploading requires the passcode to be set & unlocked on the device. Header photos (`headerPhotos[]`) remain public in `public/stop-photos/`.
- **Viewing:** `src/utils/encryptedFiles.ts` registers locked files by URL; `StopPhotoImg` (thumbnails, `PhotoLightbox`, PDF fallback pages) and `pdfSource.loadPdfBytes()` (native `PdfNativeDocument`, selectable text) download ciphertext via `files/<id>?alt=media&key=` with the published **Drive viewer key** (`ItineraryBundle.pdfViewerApiKey`, field name kept for compatibility; `src/utils/driveViewerKey.ts`; admin falls back to its OAuth token), decrypt in the browser and show short-lived `blob:` URLs revoked on unmount. Locked files never get "Drive" links or the Drive `/preview` iframe.
- **Main app:** `useFamilyBookingLock()` (`src/hooks/`) restores a remembered key, decrypts the envelope and returns `viewBundle`. Bookings tab shows `FamilyPasscodeCard`; timeline hotel buttons show a locked "Booking Files" button opening `FamilyPasscodeDialog` (`src/components/FamilyPasscodeScreen.tsx`). The unwrapped key is remembered as a NON-EXTRACTABLE `CryptoKey` in IndexedDB (`hokkaido2027-family-lock`); "Lock bookings on this device" forgets it.
- **Admin:** Publish & Sync → `FamilyPasscodeCard` (`src/admin/components/`): set up, unlock on this device, change passcode (re-wrap, same `keyId`, unlocked phones keep working), full re-lock (new key, re-encrypt/re-upload every file, revoke old files), and "Lock existing booking files" migration (download via OAuth/viewer key → encrypt → re-upload → `revokeGoogleDriveFilePublicAccess()` removes the `anyoneWithLink` permission and trashes, or deletes, the old file).
- **Publish guard:** `publishItineraryToGithub()` seals before uploading anything; it THROWS if a passcode is set and any booking attachment is unencrypted (`isUnencryptedBookingAttachment`), or plaintext edits exist on a device without the key; `assertBundleSafeToPublish()` re-checks the final JSON (no plaintext secrets, no `openedJson`). The legacy `data:image/...` guard (`isLocalOnlyBookingAttachment`) still applies. Without a passcode, publishing is allowed but Admin nudges (`bookingsNotLocked`).
- `index.html` / `admin.html` carry `<meta name="robots" content="noindex, nofollow">`.

### 1.4 Do NOT Re-Add Intentionally Removed Features

- Stop `tags`, `familyTip` display, search/category filter bar, mobile quick day strip, and the old Trip Info Hub tabs (Flights / Rail / Packing / Phrases / Budget) were deliberately removed in PRs #1, #3, and #5 for a clean, senior-friendly UX.
- Stop `time` and `duration` are hidden by default unless `stop.showTime === true` (opt-in checkbox in Admin Studio, PR #4).

### 1.5 Backwards-Compatible Schema Validation

- `isValidItineraryBundle()` in `src/data/store.ts` still checks `Array.isArray(...)` for `days`, `flights`, `accommodations`, `transitGuide`, `packingList`, `phrases`, and `budgetBreakdown`. Keep those legacy arrays in `src/data/itinerary-data.json` unless you update the validator simultaneously.

### 1.6 Render-Time-Only Orphan & Hyphenation Protection

- `src/utils/typography.ts` (`formatNoOrphans`, `formatRichTextForDisplay`) injects Unicode Word Joiners (`\u2060`) and NBSPs (`\u00A0`) to prevent orphaned words, split hyphenated compounds (`Shikisai-no-oka`), or single orphaned CJK glyphs.
- Apply **only at render time** so editable text stored in JSON remains clean. Never process `<code>`, `<pre>`, `<kbd>`, or URL link text.

### 1.7 Data Safety & Cross-Device Conflict Protection

- Preserve `GithubConflictError` detection (`baseRemoteUpdatedAt`), empty-commit prevention (`noChanges`), local backup recovery (`ITINERARY_BACKUP_KEY`), and `trySaveLocalItineraryBundle` quota handling (`QuotaExceededError` when many base64 stop photos are queued before GitHub publish).

### 1.8 TypeScript & Linting Standards

- `tsconfig.app.json` enforces `verbatimModuleSyntax: true` (use `import type`), `erasableSyntaxOnly: true` (no TS `enum` or constructor parameter properties), `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`.
- `.oxlintrc.json` enforces `react/rules-of-hooks: "error"` and `react/only-export-components: "warn"`.
- oxlint also warns on `react(set-state-in-effect)`: set state from event handlers/callbacks (or timers) rather than synchronously inside `useEffect`. Keep lint output free of warnings.
- Always verify changes with `npm run lint` and `npm run build` (`tsc -b && vite build`).

---

## 2. Deployment, URLs & Toolchain

- **Repo:** `Ilovesupermarts/2027hokkaido` (default branch: `main`)
- **Live Main Site:** `https://ilovesupermarts.github.io/2027hokkaido/`
- **Live Admin Studio:** `https://ilovesupermarts.github.io/2027hokkaido/admin.html`
- **Base Path:** `base: '/2027hokkaido/'` (`vite.config.ts`)
- **Multi-page Entries:** `index.html` → `src/main.tsx` (`App`) and `admin.html` → `src/admin.tsx` (`AdminApp`)
- **Stack:** React 19.3.1, TypeScript ~7.0.2, Vite 8.4.0, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), Leaflet 1.9.4, `lucide-react` 1.85.0, `oxlint` 1.94.0
- **Scripts:** `npm run dev` | `npm run lint` | `npm run build` (`tsc -b && vite build`) | `npm run preview`
- **Build constant:** `__APP_BUILD_TIME__` (ISO build time, `vite.config.ts` `define`, declared in `src/vite-env.d.ts`) → shown as "App version …" in the Bookings tab to spot stale cached copies.
- **CI/CD:** `.github/workflows/deploy.yml` runs `npm ci && npm run build` on Node 22 on every push to `main` and deploys `./dist` to GitHub Pages.
- **Fonts (`index.html` / `admin.html`):** `Plus Jakarta Sans` (`--font-display`), `Fraunces` + `Shippori Mincho` (`--font-editorial`), `Inter` (`--font-sans`), `JetBrains Mono` (`--font-mono`), `Noto Sans JP` (`--font-jp`).

---

## 3. Current Trip Data State (`src/data/itinerary-data.json`)

- **Trip:** **Hokkaido 2027** — Early Summer Shinkansen, Coastal Seafood & Furano Flower Circuit (`18 Jun – 26 Jun 2027`, 9 days: Tokyo → Hakodate → Lake Toya & Niseko → Yoichi & Otaru → Sapporo West → Furano & Biei → Chitose → Tokyo).
- **Theme:** `themeSeasonMode: "autumn"` (overriding `'auto'`, which would detect `'summer'` from June dates).
- **Overview:** `overviewTitle` + HTML rich text (`overviewContent`).
- **Quick Info (4 cards):** Haneda T3 → T-CAT, T-CAT → Hotel Villa Fontaine Tokyo-Hatchobori, Hotel → Tokyo Station, Inside Tokyo Station → Boarding the Hayabusa.
- **Days (9 days, 39 stops, every stop has `operatingHours`; stop photos live in `public/stop-photos/`):**
  - Day 1 (18 Jun Fri, Tokyo): 2 stops · 3 photos
  - Day 2 (19 Jun Sat, Hakodate): 6 stops · 27 photos
  - Day 3 (20 Jun Sun, Hakodate): 6 stops · 31 photos
  - Day 4 (21 Jun Mon, Lake Toya & Niseko): 6 stops · 33 photos
  - Day 5 (22 Jun Tue, Yoichi & Otaru): 5 stops · 35 photos
  - Day 6 (23 Jun Wed, Sapporo West & Furano): 5 stops · 32 photos
  - Day 7 (24 Jun Thu, Furano): 5 stops · 31 photos
  - Day 8 (25 Jun Fri, Chitose & Tokyo): 3 stops · 8 photos
  - Day 9 (26 Jun Sat, Tokyo ➔ Home): 1 stop · 0 photos
- **Accommodations (5 stays, 22 header photos). Booking details are LOCKED** (`familyLock` + `bookingSecrets` are published; `pdfViewerApiKey` / Drive viewer key is set). Public hint `privateFileCount`: Mikasa Taiko Bettei Hatago = 2 files, Henn na Hotel Tokyo Haneda = 1 file. The two old plaintext screenshots (Villa Fontaine, Hokke Club Hakodate) were migrated and their old Drive links now return 404.
  1. `Hotel Villa Fontaine Tokyo Hatchobori` (18–19 Jun, 4 photos)
  2. `HOTEL Hokke Club Hakodate` (19–21 Jun, 3 photos)
  3. `GRAND PARK OTARU` (21–23 Jun, 4 photos)
  4. `Mikasa Tennen Onsen Taikonoyu Sparesort Hotel Taiko Bettei Hatago` (23–25 Jun, 7 photos)
  5. `Henn na Hotel Tokyo Haneda` (25–26 Jun, 4 photos)
- **Car Rentals & Shinkansen Bookings:** `carRentals: []`, `shinkansenBookings: []` (full Admin & Main App UI implemented; ready for user entries).
- **Intro Showcase Assets:** `Image/1796258169157.jpg` (always shown first via `FIRST_INTRO_IMAGE_FILENAME`), `Image/1796258604582.jpg`, `public/intro-title.txt` (`7D6N HOKKAIDO / SUMMER SPLENDOUR`), `public/intro-subtext.txt`.

---

## 4. Architecture & File Map

### Main App (`src/App.tsx` & `src/components/`)
- `src/App.tsx`: Root shell wiring `useItineraryBundle()`, Sanzo Wada palette (`resolveActivePalette` + `applySeasonalThemeToDocument`), reader font size (`loadReaderFontSize` + `applyReaderFontSizeToDocument`), `InkWashBackground`, `IntroShowcase`, scroll-docking lock (`isItineraryDocked`), responsive orientation defaults (desktop `>=1024px` split; mobile portrait → `timeline`; mobile landscape → `split`), horizontal swipe navigation (`useTimelineSwipe`), `Header`, `DaySelectorBar`, `ItineraryMap`, active panel (`OverviewPanel` / `BookingsPanel` / `QuickInfoPanel` / `OptionalVisitsPanel` / `TimelinePanel`), `MobileBottomNav`, and `PhotoLightbox` (`inert` screen lock).
- `src/components/Header.tsx` & `FontSizePopover.tsx`: Trip header + senior-friendly Normal (100%) / Large (118%) / XL (135%) font size adjuster.
- `src/components/DaySelectorBar.tsx`: Desktop tabs + Sanzo Wada-themed mobile dropdown (`Overview`, `Bookings`, `Quick Info`, `Optional Visits`, `All N Days`, `Day 1..N`).
- `src/components/IntroShowcase.tsx`: Full-screen dynamic scroll-driven photo & text intro loaded from `/Image/*` and `public/intro-*.txt`.
- `src/components/InkWashBackground.tsx`: Suminagashi watercolor/ink animated canvas driven by `InkScrollBridge`; pauses while intro covers or lightbox is open.
- `src/components/OverviewPanel.tsx`: Sanitized, orphan-protected trip overview + day jump cards.
- `src/components/BookingsPanel.tsx`: Filterable (`All` / `Accommodation` / `Car Rental` / `Shinkansen`) booking cards with copyable confirmation numbers, formatted cost badges (`S$` / `¥`) + currency-grouped Total Cost summary, pinned Google Maps links and booking-file galleries (`StopPhotoImg`, tap-to-zoom `PhotoLightbox`). When locked it shows `FamilyPasscodeCard` instead; when unlocked it shows "Lock bookings on this device" and an "App version <build time>" line (`src/utils/appVersion.ts`, `__APP_BUILD_TIME__` from `vite.config.ts`). Locked tiles show `LockedFileTileLoading` ("Opening private file…") / `LockedFileTileError`. No "Drive" link for locked files.
- `src/components/QuickInfoPanel.tsx` & `QuickInfoRichText.tsx`: Rich text cards with one-tap `CopyChip` (from `<code>` or inline `` `backtick` ``) and `CopyableBlockquote` (from `<blockquote>`).
- `src/components/OptionalVisitsPanel.tsx`: Keeps non-itinerary spots (dining, shopping, cafes, backup ideas) in mind with `By Purpose` / `By City / Town` grouping toggle, group filter chips, grouped section headers, shared `StopHeaderPhoto` carousels, Google Maps links, and live map pin sync (without route polylines).
- `src/components/StopHeaderPhoto.tsx`: Shared swipeable multi-photo carousel (up to 8 photos) with arrows, dots, and lightbox trigger, used by `TimelinePanel` and `OptionalVisitsPanel`.
- `src/components/TimelinePanel.tsx`: Day headers, optional `DayFlight` cards, automatic start/end-of-day accommodation cards (with `AccommodationBookingFilesButton`: opens files, or a 🔒 "Booking Files (n)" button → `onRequestBookingUnlock` when locked), stop cards (up to 8 swipeable photos via `StopHeaderPhoto`), purpose badge, `VisitDayStatusBadge` (open/closed on the visit day), rich text description, opt-in start time, "Locate on Map", and transit connector pills (`TransitConnectorPill`, supporting optional `setOffTime` rendered as `Set off 8.30am by Car …` with a bold, underlined, palette-contrasting time) with Google Maps directions links.
- `src/components/VisitDayStatusBadge.tsx`: "Opened / Closed during day of visit" badge + `VisitDayStatusDetails` (hours summary, notes, source, website) for a stop's `operatingHours`.
- `src/components/ItineraryMap.tsx`: Leaflet map with Esri basemaps (`Esri Street`, `Esri Topo`, `Satellite`), numbered stop pins, square hotel pins, distinct violet diamond Bookmark pins (`.hokkaido-optional-pin`, `#6D28D9`) overlaying Optional Visits on every day/overview map (without skewing day `fitBounds`, toggleable via `Optional` toolbar button), Optional Visits pin-only mode (no route lines), live icon-only **My Location** button (`navigator.geolocation.watchPosition`) inline in the top-right map toolbar with pulsing GPS blue dot (`.hokkaido-user-loc`), accuracy ring, hide button, and plain-English error notices, real transit-mode polylines (Google Routes / precomputed Shinkansen + Seikan Tunnel pill / BRouter rail / OSM foot / OSRM car / curved flight arcs), no `+`/`-` zoom buttons (pinch/scroll zoom only), hover-only marker/route tooltips on fine-pointer devices, a unified top-right frosted map toolbar (`My Location` icon, `Fit Route`/`Fit Pins`, `Routes`, `Optional`, basemap style; top-left status pill desktop-only), and a wide floating bottom info card (full-width minus margins on phone portrait, `max-w-[500px]` on `lg+`, single-row compact pill in phone Split mode) for stops, accommodations, and optional visits (showing distance to the nearest planned stop and live distance from the user when location is active).
- `src/components/PhotoLightbox.tsx`: Portal-rendered full-screen gallery viewer with a calm deep backdrop (`bg-[#0a0f14]/92`), minimal top bar (`index / total` counter + 44px frosted Close button), borderless dynamically sized center stage (`ResizeObserver`, side arrows on `sm+`), one unified frosted bottom control pill (`Prev | ZoomOut % ZoomIn | Next` on `< sm`; `ZoomOut % ZoomIn` on `sm+`, 44px touch targets), quiet borderless attribution caption, double-rAF swipe crossfade, pinch/wheel/double-tap zoom, keyboard arrows/Esc, and tap-outside-photo dismissal. Locked images show "Opening private file…" then a `LockedFileError` box with **Try again** on failure (never preloaded as plain images). Items with `document` render `PdfDocumentViewer.tsx`; its `[data-lightbox-pan="true"]` scroll area is exempt from the lightbox's swipe/scroll-lock handlers.
- `src/components/PdfDocumentViewer.tsx` (+ lazy `PdfNativeDocument.tsx`, `pdfTextLayer.css`): Native pdf.js rendering with a selectable text layer, falling back to page images, then the Drive `/preview` iframe (unlocked legacy files only). **No top bar / no file name.** Fills the lightbox center stage (`h-full`) cleanly below the lightbox top bar; a floating pill in the document's top-right corner (`data-testid="pdf-zoom-pill"`, `top-3 right-3`) holds the zoom % and a 44px **Fit page to screen** button; the whole pill shows when the PDF opens and on every zoom, then fades out together after 1s (`ZOOM_LABEL_HIDE_MS`) and is not tappable while hidden. Mouse users also get −/+ while moving the mouse. Zoom 1 = page width (100%); "fit page" lets zoom go below 1 (whole page) and toggles back to width. Pinch, double-tap, Ctrl/⌘+wheel and +/−/0 keys still work.
- `src/components/LockedFileError.tsx`: `LockedFileError` (big readable message + 44px Try again), `LockedFileTileError`, `LockedFileTileLoading`.
- `src/components/FamilyPasscodeScreen.tsx`: Senior-friendly passcode form / Bookings-tab card / timeline modal.
- `src/components/StopPhotoImg.tsx`: Decrypts locked booking files to `blob:` URLs; otherwise `<img>` with `referrerPolicy="no-referrer"` + automatic fallback (`raw.githubusercontent.com` for repo-relative `stop-photos/*`; `lh3.googleusercontent.com/d/<ID>=w1600` for Google Drive thumbnails).
- `src/components/MobileBottomNav.tsx`: Mobile `Timeline` / `Split` / `Map` switcher.

### Admin Studio (`src/admin/`)
- `src/admin/AdminApp.tsx`: Sticky command bar (`View Main Site`, `Update Main Site & Publish`), 7-section navigation (`AdminSectionDropdown` in Deep Navy `#1B365D` on `< lg` compact viewports; sticky vertical sidebar with ≥44px touch targets on `lg+`), `beforeunload` dirty guard, startup remote check, `GithubConflictError` resolution banner, preserved backup recovery banner, family-lock banners ("locked on this device" / "not protected yet"), auto-opening of sealed drafts once the device has the key, and re-opening the published (sealed) bundle after publish.
- `src/admin/ui.ts`: Shared Tailwind classes (`CARD_CLS`, `INPUT_CLS`, `LABEL_CLS`, `TEXTAREA_CLS`, `DAY_ACCENT_SWATCHES`).
- `src/admin/sections/OverviewSection.tsx`: `overviewTitle` + `RichTextEditor` for `overviewContent`.
- `src/admin/sections/QuickInfoSection.tsx`: Quick Info card CRUD & reorder with `RichTextEditor` (`enableCopyQuote={true}`).
- `src/admin/sections/BookingsSection.tsx`: 3-tab hub delegating to:
  - `AccommodationsSection.tsx`: Hotels/ryokans with `LocationAutocomplete`, `FormattedDatePicker`, `StopPhotoPicker` (up to 8 header photos), confirmation #, `BookingCostField` (`S$` / `¥`), inline `Room 1` / `Room 2` / … rows with `+ Add Room`, automatic + on-demand PDF room-type & summed-cost autofill (`bookingPdfReader.ts` / `bookingPdfParser.ts`), default transit mode, and `BookingScreenshotUploader` (up to 6 Drive screenshots/PDFs).
  - `CarRentalBookingsSubSection.tsx`: Rental bookings with `LocationAutocomplete` for pick-up & drop-off branches, company/extras chips, dates/times, `BookingCostField` (`S$` / `¥`), and `BookingScreenshotUploader`.
  - `ShinkansenBookingsSubSection.tsx`: Train bookings with `LocationAutocomplete` for From/To stations, swap button, train/station/ticket-type chips, car/seat/confirmation #, `BookingCostField` (`S$` / `¥`), and `BookingScreenshotUploader`.
- `src/admin/sections/DaysStopsSection.tsx`: Whole-trip date shifting, day selector (`AdminDayDropdown` in Pine Teal `#1E7A6E` with prev/next steppers), day CRUD & reorder, **Download Day's Itinerary** simplified PDF export (`dayItineraryPdf.ts`, auto-detecting nearby optional visits), `CityAutocomplete`, historical weather hints, per-day start/end accommodation overrides + transit times, stop add/edit dialog (`LocationAutocomplete`, `PurposeDropdown`, optional `SetOffTimeControl`, opt-in `showTime`, `RichTextEditor`, `StopPhotoPicker`, `StopOperatingHoursField`), and between-stop & accommodation transit calculation with inline `SetOffTimeControl`.
- `src/admin/sections/OptionalVisitsSection.tsx`: Optional Visits manager with Add/Edit dialog modeled after Add Stop (`LocationAutocomplete`, `CityAutocomplete` + one-tap trip city chips auto-inferred from location, `PurposeDropdown`, `StopPhotoPicker`, `RichTextEditor`) plus `By Purpose` / `By City / Town` grouping and group filter chips.
- `src/admin/components/StopOperatingHoursField.tsx`: Checks a stop's opening hours for its visit date (Google Places `regularOpeningHours` + OpenStreetMap Overpass `opening_hours` + official website schedule parsing), with cross-season "Seasonal check needed" warning instead of false Closed flags, manual open/closed override, closed-rule text, notes and source.
- `src/admin/sections/ThemeSection.tsx`: Sanzo Wada seasonal palette selector (`auto` / `winter` / `spring` / `summer` / `autumn`).
- `src/admin/sections/PublishSettingsSection.tsx`: **Family Passcode** card first (`src/admin/components/FamilyPasscodeCard.tsx`), then GitHub Direct Publish (PAT), Google Maps Engine (optional API key), Google Drive OAuth (Client ID + folder) with the published **Drive Viewer Key** (`#publish-drive-viewer-key`), and JSON Export / Import / Reset.
- `src/admin/components/BookingScreenshotUploader.tsx`: "Lock & Upload" (requires the passcode to be set and unlocked on the device; images go through `ImageCropModal`, PDFs are rendered to fallback pages and emit `onPdfFilesUploaded`), Paste, Drive Link (legacy, unlocked until migrated), Locked / Not locked badges, and a 44px **Delete** per file (confirm → removed from the booking and deleted from Drive, incl. PDF page images; publish afterwards).
- `src/admin/components/`: `AdminSectionDropdown.tsx`, `AdminDayDropdown.tsx`, `BookingCostField.tsx` (`S$` / `¥` currency dropdown beside cost input), `LocationAutocomplete.tsx`, `StopPhotoPicker.tsx`, `BookingScreenshotUploader.tsx`, `ImageCropModal.tsx`, `FamilyPasscodeCard.tsx`, `StopOperatingHoursField.tsx`, `RichTextEditor.tsx`, `CityAutocomplete.tsx`, `PurposeDropdown.tsx` (preset purpose groups incl. `Flowers & Gardens` + `Others` option opening a portaled Custom Purpose modal, shared by Days & Stops and Optional Visits), `FormattedDatePicker.tsx`, `SetOffTimeControl.tsx`.

### Data, Types, Theme, Hooks & Utilities
- `src/types/itinerary.ts`: All TypeScript interfaces (incl. `TransitLeg.setOffTime`, `BookingCurrency`, booking `cost`/`costCurrency`, `OptionalVisit`, `StopOperatingHours` with `googleScheduleCapturedMonth` & `seasonalWarning`).
- `src/data/itinerary-data.json` & `src/data/itinerary.ts`: Bundled itinerary JSON.
- `src/data/store.ts`: `localStorage` override/backup/remote-timestamp store + `useItineraryBundle()` cross-tab hook.
- `src/data/routes.ts`: ~9,832 lines of precomputed polyline coordinates (including Tohoku/Hokkaido Shinkansen + Seikan Undersea Tunnel `d8-s4->d8-s5`). **Avoid reading this file in full unless editing route geometry.**
- `src/data/categories.ts`, `src/data/purposes.ts`, `src/data/introContent.ts`.
- `src/theme/haishokuTheme.ts` (4 Sanzo Wada seasonal palettes + `:root` CSS vars + `resolveSetOffTimeColor` for high-contrast set-off time coloring), `src/theme/fontSize.ts`, `src/theme/inkScrollBridge.ts`.
- `src/hooks/useTimelineSwipe.ts`: Horizontal touch swipe day/tab switcher.
- `src/hooks/useFamilyBookingLock.ts`: Main-app family passcode unlock state + decrypted `viewBundle`.
- `src/utils/`:
  - `githubPublish.ts`: GitHub Contents API read/write, sequential `public/stop-photos/*` upload (for stops, accommodations, and optional visits), booking seal + privacy guards, `GithubConflictError`.
  - `familyLock.ts`, `bookingSecrets.ts`, `bookingCost.ts` (`S$` / `¥` currency formatting, legacy car rental `price` resolution, and per-currency totals), `bookingPdfParser.ts` (pure hotel PDF room-type & summed-cost parser across single multi-room PDFs and multiple PDFs), `bookingPdfReader.ts` (lazily-imported pdf.js line extractor for uploaded/encrypted PDFs), `encryptedFiles.ts`, `bookingFileLocking.ts`, `driveViewerKey.ts`: family passcode encryption (see rule 2) and booking helpers.
  - `googleDrive.ts`: Google Identity Services (`accounts.google.com/gsi/client`) implicit OAuth2 (`drive.file` scope), folder lookup/creation (`Hokkaido 2027 — Booking Screenshots`), multipart/resumable upload, `anyone` reader permission, `downloadGoogleDriveFile`, `revokeGoogleDriveFilePublicAccess`, `deleteGoogleDriveFile`, URL builders/parsers. All upload/share/delete calls go through `fetchDriveWithRetry` (up to 5 tries with backoff on 5xx / 429 / rate-limit 403 — Drive often returns 500 when sharing right after upload); a failed share deletes the half-uploaded file.
  - `encryptedFiles.ts`: Registry of locked files by URL, Drive download (viewer key with explicit `referrerPolicy`, admin OAuth fallback, 30s timeout + one retry), in-browser decryption, `useDecryptedObjectUrl` (blob URLs revoked on unmount; re-renders when files get registered), plain-English errors (incl. Google's "Permission denied on the service" = missing Referer).
  - `pdfSource.ts`: PDF bytes for the native viewer (in-memory upload copy → decrypted locked file → Drive API with viewer key); `setPdfViewerApiKey` is an alias of `setDriveViewerApiKey` and is called during render in `App` / `AdminApp` so it is ready before any download starts.
  - `openingHours.ts`: Visit-day open/closed evaluation (`resolveStopVisitDayStatus`, `evaluateClosedRuleForDate` — weekdays, nth weekday e.g. "3rd Tue" / "第3火曜" / `Tu[3] off`, seasonal parenthetical & prefix rules e.g. `3月～11月：無休` / `Closed Mon (Dec-Feb)`, date-range rules, holiday-substitution caveat stripping, strict `closedRule` precedence over `weekdayDescriptions`), official-site schedule parser/fetcher (`parseOfficialWebsiteSchedule`, `fetchOfficialWebsiteSchedule`), cross-season guard (`areMonthsDifferentSeason`), `checkStopOperatingHours` (Google Places + OSM Overpass + official site), `buildOfficialHoursSearchUrl`.
  - `optionalVisits.ts`: `groupOptionalVisits` (by Purpose or City/Town in trip route order), `inferCityFromPlace`, `extractTripCities`, `optionalVisitToVirtualStop`, `findNearbyOptionalVisitsForDay` (proximity detection against a day's planned stops, accommodations, local route corridors, and city fallback).
  - `dayItineraryPdf.ts` & `simplePdfWriter.ts`: Client-side simplified A4 day itinerary PDF generator (high-DPI Canvas rendering with full English + Japanese typography, zero external PDF dependencies, clickable Google Maps URI link annotations, public-only accommodation info, opt-in stop times, transit legs, and an automatically detected **Optional Stops Nearby** section).
  - `googleMaps.ts`: Google Maps URL/coordinate/share-snippet parser, Places API New (`autocomplete`, `searchText`, `placeDetails`, `placePhotos`), Routes API (`computeRoutes` + polyline decoder).
  - `routing.ts`: Mode-specific route fetcher & cache (Google Routes, precomputed Shinkansen, BRouter rail, OSM foot, OSRM driving), `FASTEST_RAIL_CORRIDORS`, Google Maps place & directions URL builders.
  - `stopImages.ts`: `MAX_STOP_PHOTOS = 8`, `MAX_BOOKING_SCREENSHOTS = 6`, in-memory preview cache, fallback URLs, JPEG canvas compression, `getOptionalVisitPhotos`.
  - `accommodations.ts`: Date bounds, night counts, virtual stop conversion, `resolveDayAccommodations()` (check-in/out day start/end logic + overrides), and `parseAccommodationRooms()` / `serializeAccommodationRooms()` (`Room 1`, `Room 2`, … stored inside encrypted `bookingNotes`).
  - `appVersion.ts` (build-time stamp), `quickInfo.ts`, `sanitizeHtml.ts`, `typography.ts`, `weatherAndCities.ts`, `wikimediaPhotos.ts`, `dates.ts`, `clipboard.ts`.

---

## 5. `localStorage` Keys, Custom Events & External APIs

### `localStorage` Keys
1. `hokkaido2027_itinerary_bundle_v1` — Local instant-preview override (`store.ts`).
2. `hokkaido2027_itinerary_bundle_v1_backup` — Preserved unpublished draft backup (`store.ts`).
3. `hokkaido2027_base_remote_ts_v1` — Last synced remote `updatedAt` for conflict checks (`store.ts`).
4. `hokkaido2027_github_publish_cfg_v1` — GitHub publish repo & PAT (`githubPublish.ts`, `stopImages.ts`).
5. `hokkaido2027_google_maps_api_key_v1` — Optional Google Maps API key (`googleMaps.ts`).
6. `hokkaido2027_gdrive_cfg_v1` — Google Drive OAuth Client ID, folderName, folderId (`googleDrive.ts`).
7. `hokkaido-reader-font-size` — `'normal' | 'large' | 'xlarge'` (`fontSize.ts`).

### Custom Window Events
- `hokkaido2027:itinerary-updated`
- `hokkaido2027:gmaps-key-changed`
- `hokkaido2027:gdrive-config-changed`
- `hokkaido2027:family-lock-changed`

(IndexedDB `hokkaido2027-family-lock` → store `keys` → `trip-data-key`: the remembered non-extractable trip key. Never the passcode.)

### External APIs (100% Client-Side, No Backend)
- **GitHub REST API** (`api.github.com/repos/.../contents/...`) — Fine-grained PAT (`Contents: Read and write`)
- **Google Drive API v3 + GIS** (`accounts.google.com/gsi/client`, `googleapis.com/drive/v3/files`, `googleapis.com/upload/drive/v3/files`) — OAuth2 `drive.file` scope
- **Google Maps Places API (New) & Routes API** (`places.googleapis.com/v1/...` incl. `regularOpeningHours`, `routes.googleapis.com/directions/v2:computeRoutes`) — Optional API key
- **Drive viewer key** (published `pdfViewerApiKey`): browser key restricted to **Google Drive API** + website `https://ilovesupermarts.github.io/*`. GitHub secret scanning flags it ("Google API Key"); that alert is expected — close it as "Won't fix" once the key's restrictions are confirmed. Never reuse the Maps key here.
- **OpenStreetMap Overpass** (opening hours lookups in `openingHours.ts`) — Free, no key
- **Official website schedule readers** (`r.jina.ai` with fallback to `api.allorigins.win/raw` in `openingHours.ts`) — Free, no key, best-effort 7s timeout for seasonal/monthly `定休日` parsing
- **Esri ArcGIS** (`geocode.arcgis.com`, `server.arcgisonline.com` basemap tiles) — Free, no key
- **OpenStreetMap / Routing** (`photon.komoot.io`, `nominatim.openstreetmap.org`, `router.project-osrm.org`, `routing.openstreetmap.de/routed-foot`, `brouter.de/brouter`) — Free, no key
- **Open-Meteo** (`geocoding-api.open-meteo.com`, `archive-api.open-meteo.com`) — Free, no key
- **Wikimedia Commons** (`commons.wikimedia.org/w/api.php`) — Free, no key

---

## 6. Key Development History & Subtle Watch-Outs

- **Merged PRs #1–#54** (deploys on every push to `main`; "Update itinerary via Admin Studio" commits are data-only publishes from the Admin Studio):
  - `#39–#40` Full-screen `PhotoLightbox` with swipe fade, `inert` lock, tap-outside close
  - `#41` Quick Info rich text cards & one-tap copy chips
  - `#42` Bookings hub (Accommodation, Car Rental, Shinkansen) + screenshots
  - `#43` `LocationAutocomplete` everywhere + `AGENTS.md` universal rule
  - `#44` Direct-to-Google-Drive booking screenshot uploads
  - `#45` Admin image cropper, maximized booking lightbox & pinch-to-zoom
  - `#46` Booking PDFs: upload, native selectable-text viewer, touch-first lightbox
  - `#47` **Family passcode + end-to-end encryption** of booking details & files (Option A); publish guard; migration; robots `noindex`
  - `#48` Fix blank locked files on family devices (registration race, viewer key set during render), readable errors + Try again, Admin per-file Delete
  - `#49` Retry Google Drive's temporary errors (500 on sharing) when uploading/sharing/deleting
  - `#50` "Opening private file…" tile state, 30s download timeout, decode-error handling, "App version" line
  - `#51` PDF viewer: top bar removed, floating zoom % pill, fit-page-to-screen shortcut
  - `#52` Fit-page button fades in/out together with the zoom %
  - `#53` Stop operating hours checked against the visit day + `VisitDayStatusBadge`
  - `#54` `AGENTS.md` as the shared source of truth for AI coding agents
  - `feat/optional-visits` **Optional Visits** section in both Admin Studio and Main Site (Add Stop-style dialog, sort/filter by Purpose or City/Town under headers, pin-only map sync)
  - Cross-season operating-hours fix: official-website seasonal schedule parsing (`定休日` / `営業時間`), strict `closedRule` precedence over Google `weekdayDescriptions`, and cross-season guard (`googleScheduleCapturedMonth` / `seasonalWarning`) so winter Google Maps closures never falsely mark June visits as Closed
  - `feat/admin-dropdown-menus` Custom-themed Admin Studio dropdown menus (`AdminSectionDropdown` in Deep Navy `#1B365D` on `< lg` compact viewports; `AdminDayDropdown` in Pine Teal `#1E7A6E` with prev/next steppers on all viewports) replacing the stacked mobile nav grid and wrapped Itinerary Days button strip
  - `fix/map-info-card-ui` Replaced narrow Leaflet popups and duplicate bottom stepper with a wide floating bottom info card (just narrower than screen width on phone portrait) that keeps the place name and Stop `#` pin unobstructed, removed `+`/`-` zoom buttons, hid redundant mobile top-left status pill, unified the top-right map toolbar, and gated marker tooltips to fine-pointer hover devices
  - `feat/map-optional-pins-and-location` Pinned Optional Visits onto day and overview maps with distinct violet diamond Bookmark icons (toggleable via toolbar `Optional` button, showing distance to the nearest planned stop and live user distance in the bottom info card) + added a dedicated **My Location** button with pulsing GPS blue dot, accuracy ring, and plain-English error handling
  - `feat/purpose-flowers-and-custom-others` Added `Flowers & Gardens` (`flowers-gardens`, `Flower2` icon) to `STOP_PURPOSES` and an `Others` option in `PurposeDropdown` that opens a portaled Custom Purpose modal (with capture-phase Escape handling and inline edit button) for both Days & Stops and Optional Visits
  - `fix/map-card-photo-scroll` Made the map floating bottom info card bodies (Stop, Accommodation, Optional Visit) vertically scrollable (`overflow-y-auto overscroll-contain touch-pan-y`) with compact single-line Optional Visit eyebrow, proximity pills inside the scrollable area, taller unclipped cover photos, and no nested `.popup-richtext` scroll trap so photos are never blocked behind the card footer on short mobile screens
  - `fix/simplify-lightbox-ui` Simplified `PhotoLightbox` by removing the white Polaroid border, dangling corner close button, and 3 stacked heavy dark pills; replaced with a calm deep backdrop (`bg-[#0a0f14]/92`), a minimal top bar (`index / total` + 44px frosted Close button), a dynamically measured borderless center stage (`ResizeObserver`, consistent across default/maximized/PDF views), one unified frosted bottom control pill (`Prev | ZoomOut % ZoomIn | Next` on `< sm`, `ZoomOut % ZoomIn` on `sm+`), and quiet borderless attribution text
  - `feat/booking-cost-field` Added optional cost + `S$` / `¥` currency dropdown (`BookingCostField`, `bookingCost.ts`) across Accommodation, Car Rental, and Shinkansen bookings (encrypted inside `bookingSecrets` when locked), with formatted per-entry cost badges and currency-grouped Total Cost summaries in the main app's Bookings tab
  - `feat/accommodation-rooms-list` Replaced Admin Studio's `Room / Check-in Notes` textarea with inline `Room 1` / `Room 2` / `Room 3` rows (label beside input) and a `+ Add Room` button below (stored inside encrypted `bookingNotes` via `parseAccommodationRooms` / `serializeAccommodationRooms`, displayed as structured room rows on both Admin and Main App cards), plus client-side PDF room-type & summed-cost autofill (`bookingPdfParser.ts`, `bookingPdfReader.ts`) running automatically on PDF upload and on-demand for existing uploaded PDFs
  - `fix/pdf-autofill-parsing` Made `bookingPdfReader.ts` and `bookingPdfParser.ts` column-aware (splitting wide horizontal gaps into positioned table cells) so Trip.com multi-column PDFs (`Rooms` / `Nights` → `2 / 1`, `Price details` beside `Twin Room`, `Hotel Villa …` excluded as a property name) and Rakuten Travel Japanese 4-column/2-column tables (`部屋タイプ | ツインルーム | 食事条件 …`, `お支払い金額（税込・サ込）`) extract clean room types, accurate room counts, and summed totals, and automatically translate Japanese room types into English (`translateJapaneseRoomTypeToEnglish`)
  - `fix/bilingual-room-dedup` Deduplicated bilingual room names (`Non-Smoking Twin Room (禁煙ツインルーム)`, `Twin Room / ツインルーム`, `禁煙ツインルーム (Non-Smoking Twin Room)`), balanced bracket removal when stripping Japanese smoking tags, and collapsed repeated room-type phrases so room text is never duplicated
  - `feat/download-day-itinerary-pdf` Added a per-day **Download Day's Itinerary** PDF button in Admin Studio (`DaysStopsSection.tsx`) backed by a client-side A4 PDF generator (`dayItineraryPdf.ts`, `simplePdfWriter.ts`) with crisp English + Japanese rendering, clickable Google Maps links, public-only accommodation details, opt-in stop times, transit connectors, and automatic nearby Optional Visits detection (`findNearbyOptionalVisitsForDay` in `optionalVisits.ts`) listed under an **Optional Stops Nearby** section
  - `feat/stop-set-off-time` Added optional `TransitLeg.setOffTime` (`"HH:mm"`) with `SetOffTimeControl` in Admin Studio (inline on start-accommodation, stop-to-stop, and end-accommodation transit connectors, plus in the Edit Stop dialog, preserved across transit recalculations), formatted as `"Set off 8.30am by Car …"` (or `"on Foot"`) in `TimelinePanel.tsx` (`TransitConnectorPill`) with a bold, underlined time colored by a theme-palette accent distinct from the day's transit-mode color (`resolveSetOffTimeColor`), and reflected in `dayItineraryPdf.ts`
  - `fix/title-layout-empty-space` Eliminated large right-side empty spaces beside left-aligned titles across Main Site and Admin Studio by switching base & rich-text headings (`src/index.css`) from `text-wrap: balance` to `text-wrap: wrap` and removing `text-balance` from left-aligned headings/titles (while keeping `formatNoOrphans` orphan protection, guarded against chaining 3+ NBSP-bound words in `src/utils/typography.ts`), moving `Focus Day` into the `TimelinePanel.tsx` day-header eyebrow row, giving Accommodation/Car Rental/Shinkansen titles full width above badges and confirmation buttons in `BookingsPanel.tsx`, and expanding the Admin Studio day-header title wrapper in `DaysStopsSection.tsx`
  - `fix/day-header-tidy-layout` Reworked the `TimelinePanel.tsx` Day Header Card to eliminate ragged empty rows on long day titles and long hotel names: fixed the `flex-wrap` bug that stranded the bed icon alone above long hotel names, unified accommodation and weather into a single left-aligned metadata footer, replaced the dangling `•` eyebrow bullet with compact dates (`23 Jun 2027, Wed`) + tinted region pills (`OverviewPanel.tsx` too), extracted short trailing parenthetical day-title notes (e.g. `No Repacking!`) into crisp pills (`splitDayTitleNote`), tightened editorial line-heights across day/booking/quick-info/overview headings, and top-aligned pins/icons beside multi-line titles across Stop, Optional Visit, Quick Info, and Admin cards
- **Watch-outs:**
  - Google Places `regularOpeningHours` only reflects **today's** season (e.g. December winter Monday closures or `CLOSED_TEMPORARILY`), not the future trip month (June 2027). Always let `closedRule` take strict precedence over `weekdayDescriptions`, and never flag `Closed` solely from a cross-season Google snapshot.
  - Newly committed `public/stop-photos/*.jpg` files take ~45–60s to propagate on GitHub Pages; `StopPhotoImg` masks this via `localStopPhotoPreviewCache` and `raw.githubusercontent.com` fallback.
  - Phones may keep showing a cached older copy of the site after a deploy: ask the person to refresh and check the "App version" line at the bottom of the Bookings tab.
  - Legacy (unlocked) Google Drive thumbnails use `https://drive.google.com/thumbnail?id=<ID>&sz=w1600` with `referrerPolicy="no-referrer"` and fallback to `https://lh3.googleusercontent.com/d/<ID>=w1600`. Locked files never use these URLs; they are downloaded via the Drive API and decrypted.
  - Locked files must be **registered** (`registerBundleEncryptedAttachments`) before components render them — `useFamilyBookingLock` does this inside its `useMemo`; `StopPhotoImg` also re-renders on registry changes. Don't move registration back into a post-render effect.
  - Leaflet map relies on `isVisible`, `fitTrigger`, `locateTrigger`, and window `resize` events to avoid blank tiles when switching mobile views or changing font size.
  - While `IntroShowcase` is above `#itinerary`, all left-hand panels receive `scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}` so upward swipes smoothly dock the itinerary at the top of the viewport.
  - The sandbox used by AI agents usually can't reach Google or the live site: test Drive/GitHub/opening-hours flows with Playwright `page.route` mocks and say clearly what could not be tested for real.

---

## 7. Working Agreement for AI Agents (Claude Code, Gemini, others)

- **This file (`AGENTS.md`) is the single shared source of truth.** `CLAUDE.md` (Claude Code) and `GEMINI.md` (Gemini CLI) only import it. When you add, change or remove a feature, rule, file, `localStorage` key, event, external API or data-model field, **update this file in the same change/PR** — including §3 (data state), §4 (file map) and §6 (history). Don't put project knowledge only in `CLAUDE.md` or `GEMINI.md`.
- Work on a feature branch, keep PRs focused, and describe testing honestly (what was checked on phone portrait / tablet landscape / desktop, and what couldn't be tested).
- Before finishing: `npm run lint` and `npm run build` must pass; verify UI per the Device Viewing Priority Rule.
- Never commit secrets (GitHub PAT, Drive OAuth client secrets, the family passcode). The only key that is *meant* to be published is the restricted Drive viewer key.
- The owner and family are not technical (several are seniors): explain changes in plain language, keep UI text large and friendly, and avoid hover-only or tiny controls.
