# CLAUDE.md — Hokkaido 2027 (`Ilovesupermarts/2027hokkaido`)

@AGENTS.md

> **Read this first.** This file is the authoritative engineering reference for continuing development on **Hokkaido 2027**, a client-side React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Leaflet family travel itinerary web app with a companion **Admin Studio** (`admin.html`), statically deployed to GitHub Pages.
>
> **Note:** `README.md` is outdated (it still describes the original 8-day winter prototype). Rely on `AGENTS.md`, this file, and the codebase as the source of truth.

---

## 1. Non-Negotiable Rules & Invariants

1. **Universal Location Input Rule (see `AGENTS.md`):**
   - **Every** input field asking for a physical location, address, branch, station, airport, hotel, or place **MUST** use `LocationAutocomplete` (`src/admin/components/LocationAutocomplete.tsx`) — **never** a plain `<input type="text">`.
   - Always store optional coordinates (`lat`, `lng`) and `googlePlaceId` alongside the location text in `src/types/itinerary.ts`.
   - Manual text editing **MUST** clear stale coordinates and `googlePlaceId` until a new suggestion (or pasted Google Maps link/coordinates) is selected so the pinned checkmark (`hasCoordinates`) stays truthful.
   - Main-app views **MUST** link directly to the pinned Google Maps place (`query_place_id` / coordinates) when available.
   - Pass a relevant `biasCity` (e.g., matching itinerary day's `region` for the booking/stop date, falling back to `'Hokkaido'`).
   - Parent card/section containers around `LocationAutocomplete` must **NOT** set `overflow-hidden` (it clips the absolute `z-50` dropdown). Use `rounded-t-*` on headers instead.

2. **Booking Screenshot Privacy Guard:**
   - Stop & accommodation *header photos* (`headerPhotos[]` / `headerImage`) are public scenery/hotel photos and upload to `public/stop-photos/` in GitHub on Publish.
   - *Booking confirmation screenshots* (`AccommodationInfo.bookingScreenshots`, `CarRentalBooking.screenshots`, `ShinkansenBooking.screenshots`) may contain personal reservation info and **MUST NEVER** be committed to the public GitHub repository.
   - They upload directly to the user's Google Drive via `src/utils/googleDrive.ts` as Unlisted (`role: 'reader', type: 'anyone'`). `publishItineraryToGithub()` in `src/utils/githubPublish.ts` enforces this by throwing if any booking screenshot (or rendered PDF page, via `isLocalOnlyBookingAttachment`) still contains a `data:image/...` URI.
   - **Booking PDFs:** the same uploaders accept PDFs (`StopPhoto.kind === 'pdf'`). Admin uploads the original PDF to Drive plus one fallback JPEG per page (rendered with `pdfjs-dist` in `src/utils/pdfRender.ts`; max `MAX_PDF_PAGES` = 15, 1800px wide), storing `url` (PDF thumbnail/Drive link), `pdfPages[]`, `fileName`.
   - **Native PDF viewing:** `PdfDocumentViewer` (inside `PhotoLightbox`) renders the *original* PDF with pdf.js canvas + selectable text layer (`PdfNativeDocument.tsx`, `React.lazy`; styles in `pdfTextLayer.css`). Bytes come from `src/utils/pdfSource.ts`: an in-memory copy right after upload (admin), else the Drive API (`files/<id>?alt=media&key=…`) using the **published** browser key `ItineraryBundle.pdfViewerApiKey` (set in Publish & Sync; must be restricted to Google Drive API + site referrer). Drive download URLs lack CORS, so there is no keyless path. Fallback order: native → page images (amber "Image preview" badge) → Drive `/preview` iframe (pasted links). pdf.js lives only in lazy chunks (`src/utils/pdfjs.ts`).

3. **Do NOT Re-Add Intentionally Removed Features:**
   - Stop `tags`, `familyTip` display, search/category filter bar, mobile quick day strip, and the old Trip Info Hub tabs (Flights / Rail / Packing / Phrases / Budget) were deliberately removed in PRs #1, #3, and #5 for a clean, senior-friendly UX.
   - Stop `time` and `duration` are hidden by default unless `stop.showTime === true` (opt-in checkbox in Admin Studio, PR #4).

4. **Backwards-Compatible Schema Validation:**
   - `isValidItineraryBundle()` in `src/data/store.ts` still checks `Array.isArray(...)` for `days`, `flights`, `accommodations`, `transitGuide`, `packingList`, `phrases`, and `budgetBreakdown`. Keep those legacy arrays in `src/data/itinerary-data.json` unless you update the validator simultaneously.

5. **Render-Time-Only Orphan & Hyphenation Protection:**
   - `src/utils/typography.ts` (`formatNoOrphans`, `formatRichTextForDisplay`) injects Unicode Word Joiners (`\u2060`) and NBSPs (`\u00A0`) to prevent orphaned words, split hyphenated compounds (`Shikisai-no-oka`), or single orphaned CJK glyphs.
   - Apply **only at render time** so editable text stored in JSON remains clean. Never process `<code>`, `<pre>`, `<kbd>`, or URL link text.

6. **Data Safety & Cross-Device Conflict Protection:**
   - Preserve `GithubConflictError` detection (`baseRemoteUpdatedAt`), empty-commit prevention (`noChanges`), local backup recovery (`ITINERARY_BACKUP_KEY`), and `trySaveLocalItineraryBundle` quota handling (`QuotaExceededError` when many base64 stop photos are queued before GitHub publish).

7. **TypeScript & Linting Standards:**
   - `tsconfig.app.json` enforces `verbatimModuleSyntax: true` (use `import type`), `erasableSyntaxOnly: true` (no TS `enum` or constructor parameter properties), `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`.
   - `.oxlintrc.json` enforces `react/rules-of-hooks: "error"` and `react/only-export-components: "warn"`.
   - Always verify changes with `npm run lint` and `npm run build` (`tsc -b && vite build`).

8. **Device Viewing Priority (see `AGENTS.md`):**
   - Optimise every UI change for **(1) mobile phone portrait → (2) tablet landscape → (3) desktop**, in that order. The higher-priority device wins any conflict.
   - Write mobile-first Tailwind (unprefixed classes = phone portrait). Landscape tablets usually reach the `lg:` / `DESKTOP_MEDIA_QUERY` (`>=1024px`) layout but are touch devices, so desktop layouts must also work by touch: no hover-only UI, and tap targets of at least ~44px.
   - Verify on phone portrait, tablet landscape and desktop, in that order, before finishing.

---

## 2. Deployment, URLs & Toolchain

- **Repo:** `Ilovesupermarts/2027hokkaido` (default branch: `main`)
- **Live Main Site:** `https://ilovesupermarts.github.io/2027hokkaido/`
- **Live Admin Studio:** `https://ilovesupermarts.github.io/2027hokkaido/admin.html`
- **Base Path:** `base: '/2027hokkaido/'` (`vite.config.ts`)
- **Multi-page Entries:** `index.html` → `src/main.tsx` (`App`) and `admin.html` → `src/admin.tsx` (`AdminApp`)
- **Stack:** React 19.3.1, TypeScript ~7.0.2, Vite 8.4.0, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), Leaflet 1.9.4, `lucide-react` 1.85.0, `oxlint` 1.94.0
- **Scripts:** `npm run dev` | `npm run lint` | `npm run build` (`tsc -b && vite build`) | `npm run preview`
- **CI/CD:** `.github/workflows/deploy.yml` runs `npm ci && npm run build` on Node 22 on every push to `main` and deploys `./dist` to GitHub Pages.
- **Fonts (`index.html` / `admin.html`):** `Plus Jakarta Sans` (`--font-display`), `Fraunces` + `Shippori Mincho` (`--font-editorial`), `Inter` (`--font-sans`), `JetBrains Mono` (`--font-mono`), `Noto Sans JP` (`--font-jp`).

---

## 3. Current Trip Data State (`src/data/itinerary-data.json`)

- **Trip:** **Hokkaido 2027** — Early Summer Shinkansen, Coastal Seafood & Furano Flower Circuit (`18 Jun – 26 Jun 2027`, 9 days: Tokyo → Hakodate → Lake Toya & Niseko → Yoichi & Otaru → Sapporo West → Furano & Biei → Chitose → Tokyo).
- **Theme:** `themeSeasonMode: "autumn"` (overriding `'auto'`, which would detect `'summer'` from June dates).
- **Overview:** `overviewTitle` + HTML rich text (`overviewContent`).
- **Quick Info (4 cards):** Haneda T3 → T-CAT, T-CAT → Hotel Villa Fontaine Tokyo-Hatchobori, Hotel → Tokyo Station, Inside Tokyo Station → Boarding the Hayabusa.
- **Days (9 days, 38 stops, 195 stop photos in `public/stop-photos/`):**
  - Day 1 (18 Jun Fri, Tokyo): 2 stops · 3 photos
  - Day 2 (19 Jun Sat, Hakodate): 6 stops · 27 photos
  - Day 3 (20 Jun Sun, Hakodate): 6 stops · 31 photos
  - Day 4 (21 Jun Mon, Lake Toya & Niseko): 6 stops · 33 photos
  - Day 5 (22 Jun Tue, Yoichi & Otaru): 5 stops · 35 photos
  - Day 6 (23 Jun Wed, Sapporo West & Furano): 4 stops · 27 photos
  - Day 7 (24 Jun Thu, Furano): 5 stops · 31 photos
  - Day 8 (25 Jun Fri, Chitose & Tokyo): 3 stops · 8 photos
  - Day 9 (26 Jun Sat, Tokyo ➔ Home): 1 stop · 0 photos
- **Accommodations (5 stays, 22 header photos, 1 Google Drive booking screenshot):**
  1. `Hotel Villa Fontaine Tokyo Hatchobori` (18–19 Jun, 4 photos, 1 verified Google Drive booking screenshot from commit `6b19096`)
  2. `HOTEL Hokke Club Hakodate` (19–21 Jun, 3 photos)
  3. `GRAND PARK OTARU` (21–23 Jun, 4 photos)
  4. `Mikasa Tennen Onsen Taikonoyu Sparesort Hotel Taiko Bettei Hatago` (23–25 Jun, 7 photos)
  5. `Henn na Hotel Tokyo Haneda` (25–26 Jun, 4 photos)
- **Car Rentals & Shinkansen Bookings:** `carRentals: []`, `shinkansenBookings: []` (full Admin & Main App UI implemented; ready for user entries).
- **Intro Showcase Assets:** `Image/1796258169157.jpg` (always shown first via `FIRST_INTRO_IMAGE_FILENAME`), `Image/1796258604582.jpg`, `public/intro-title.txt` (`7D6N HOKKAIDO / SUMMER SPLENDOUR`), `public/intro-subtext.txt`.

---

## 4. Architecture & File Map

### Main App (`src/App.tsx` & `src/components/`)
- `src/App.tsx`: Root shell wiring `useItineraryBundle()`, Sanzo Wada palette (`resolveActivePalette` + `applySeasonalThemeToDocument`), reader font size (`loadReaderFontSize` + `applyReaderFontSizeToDocument`), `InkWashBackground`, `IntroShowcase`, scroll-docking lock (`isItineraryDocked`), responsive orientation defaults (desktop `>=1024px` split; mobile portrait → `timeline`; mobile landscape → `split`), horizontal swipe navigation (`useTimelineSwipe`), `Header`, `DaySelectorBar`, `ItineraryMap`, active panel (`OverviewPanel` / `BookingsPanel` / `QuickInfoPanel` / `TimelinePanel`), `MobileBottomNav`, and `PhotoLightbox` (`inert` screen lock).
- `src/components/Header.tsx` & `FontSizePopover.tsx`: Trip header + senior-friendly Normal (100%) / Large (118%) / XL (135%) font size adjuster.
- `src/components/DaySelectorBar.tsx`: Desktop tabs + Sanzo Wada-themed mobile dropdown (`Overview`, `Bookings`, `Quick Info`, `All N Days`, `Day 1..N`).
- `src/components/IntroShowcase.tsx`: Full-screen dynamic scroll-driven photo & text intro loaded from `/Image/*` and `public/intro-*.txt`.
- `src/components/InkWashBackground.tsx`: Suminagashi watercolor/ink animated canvas driven by `InkScrollBridge`; pauses while intro covers or lightbox is open.
- `src/components/OverviewPanel.tsx`: Sanitized, orphan-protected trip overview + day jump cards.
- `src/components/BookingsPanel.tsx`: Filterable (`All` / `Accommodation` / `Car Rental` / `Shinkansen`) booking cards with copyable confirmation numbers, pinned Google Maps links, inline Google Drive screenshot galleries (`StopPhotoImg`) with tap-to-zoom `PhotoLightbox` + direct "Drive" link.
- `src/components/QuickInfoPanel.tsx` & `QuickInfoRichText.tsx`: Rich text cards with one-tap `CopyChip` (from `<code>` or inline `` `backtick` ``) and `CopyableBlockquote` (from `<blockquote>`).
- `src/components/TimelinePanel.tsx`: Day headers, optional `DayFlight` cards, automatic start/end-of-day accommodation cards, stop cards (up to 8 swipeable photos with arrows, dots & lightbox), purpose badge, rich text description, opt-in start time, "Locate on Map", and between-stop transit legs with Google Maps directions links.
- `src/components/ItineraryMap.tsx`: Leaflet map with Esri basemaps (`Esri Street`, `Esri Topo`, `Satellite`), numbered stop pins, square hotel pins, real transit-mode polylines (Google Routes / precomputed Shinkansen + Seikan Tunnel pill / BRouter rail / OSM foot / OSRM car / curved flight arcs), custom HTML popups with lightbox support, Prev/Next stepper, and `Fit Route`.
- `src/components/PhotoLightbox.tsx`: Portal-rendered full-screen viewer with double-rAF swipe crossfade, keyboard arrows/Esc, and tap-outside-photo dismissal. Items with `document` render `PdfDocumentViewer.tsx` (zoomable multi-page PDF viewer); its `[data-lightbox-pan="true"]` scroll area is exempt from the lightbox's swipe/scroll-lock handlers.
- `src/components/StopPhotoImg.tsx`: `<img>` with `referrerPolicy="no-referrer"` + automatic fallback (`raw.githubusercontent.com` for repo-relative `stop-photos/*`; `lh3.googleusercontent.com/d/<ID>=w1600` for Google Drive thumbnails).
- `src/components/MobileBottomNav.tsx`: Mobile `Timeline` / `Split` / `Map` switcher.

### Admin Studio (`src/admin/`)
- `src/admin/AdminApp.tsx`: Sticky command bar (`View Main Site`, `Update Main Site & Publish`), 6-tab sidebar (`Overview`, `Quick Info`, `Bookings`, `Days & Stops`, `Theme Color`, `Publish & Sync`), `beforeunload` dirty guard, startup remote check, `GithubConflictError` resolution banner, and preserved backup recovery banner.
- `src/admin/ui.ts`: Shared Tailwind classes (`CARD_CLS`, `INPUT_CLS`, `LABEL_CLS`, `TEXTAREA_CLS`, `DAY_ACCENT_SWATCHES`).
- `src/admin/sections/OverviewSection.tsx`: `overviewTitle` + `RichTextEditor` for `overviewContent`.
- `src/admin/sections/QuickInfoSection.tsx`: Quick Info card CRUD & reorder with `RichTextEditor` (`enableCopyQuote={true}`).
- `src/admin/sections/BookingsSection.tsx`: 3-tab hub delegating to:
  - `AccommodationsSection.tsx`: Hotels/ryokans with `LocationAutocomplete`, `FormattedDatePicker`, `StopPhotoPicker` (up to 8 header photos), confirmation #, notes, default transit mode, and `BookingScreenshotUploader` (up to 6 Drive screenshots).
  - `CarRentalBookingsSubSection.tsx`: Rental bookings with `LocationAutocomplete` for pick-up & drop-off branches, company/extras chips, dates/times, and `BookingScreenshotUploader`.
  - `ShinkansenBookingsSubSection.tsx`: Train bookings with `LocationAutocomplete` for From/To stations, swap button, train/station/ticket-type chips, car/seat/confirmation #, and `BookingScreenshotUploader`.
- `src/admin/sections/DaysStopsSection.tsx`: Whole-trip date shifting, day CRUD & reorder, `CityAutocomplete`, historical weather hints, per-day start/end accommodation overrides + transit times, stop add/edit dialog (`LocationAutocomplete`, `PurposeDropdown`, opt-in `showTime`, `RichTextEditor`, `StopPhotoPicker`), and between-stop transit calculation.
- `src/admin/sections/ThemeSection.tsx`: Sanzo Wada seasonal palette selector (`auto` / `winter` / `spring` / `summer` / `autumn`).
- `src/admin/sections/PublishSettingsSection.tsx`: Configures GitHub Direct Publish (PAT), Google Maps Engine (optional API key), Google Drive OAuth (Client ID + folder), and JSON Export / Import / Reset.
- `src/admin/components/`: `LocationAutocomplete.tsx`, `StopPhotoPicker.tsx`, `BookingScreenshotUploader.tsx`, `RichTextEditor.tsx`, `CityAutocomplete.tsx`, `PurposeDropdown.tsx`, `FormattedDatePicker.tsx`.

### Data, Types, Theme, Hooks & Utilities
- `src/types/itinerary.ts`: All TypeScript interfaces.
- `src/data/itinerary-data.json` & `src/data/itinerary.ts`: Bundled itinerary JSON.
- `src/data/store.ts`: `localStorage` override/backup/remote-timestamp store + `useItineraryBundle()` cross-tab hook.
- `src/data/routes.ts`: ~9,832 lines of precomputed polyline coordinates (including Tohoku/Hokkaido Shinkansen + Seikan Undersea Tunnel `d8-s4->d8-s5`). **Avoid reading this file in full unless editing route geometry.**
- `src/data/categories.ts`, `src/data/purposes.ts`, `src/data/introContent.ts`.
- `src/theme/haishokuTheme.ts` (4 Sanzo Wada seasonal palettes + `:root` CSS vars), `src/theme/fontSize.ts`, `src/theme/inkScrollBridge.ts`.
- `src/hooks/useTimelineSwipe.ts`: Horizontal touch swipe day/tab switcher.
- `src/utils/`:
  - `githubPublish.ts`: GitHub Contents API read/write, sequential `public/stop-photos/*` upload, booking screenshot privacy guard, `GithubConflictError`.
  - `googleDrive.ts`: Google Identity Services (`accounts.google.com/gsi/client`) implicit OAuth2 (`drive.file` scope), folder lookup/creation (`Hokkaido 2027 — Booking Screenshots`), multipart upload, unlisted `anyone` reader permission, URL builders/parsers.
  - `googleMaps.ts`: Google Maps URL/coordinate/share-snippet parser, Places API New (`autocomplete`, `searchText`, `placeDetails`, `placePhotos`), Routes API (`computeRoutes` + polyline decoder).
  - `routing.ts`: Mode-specific route fetcher & cache (Google Routes, precomputed Shinkansen, BRouter rail, OSM foot, OSRM driving), `FASTEST_RAIL_CORRIDORS`, Google Maps place & directions URL builders.
  - `stopImages.ts`: `MAX_STOP_PHOTOS = 8`, `MAX_BOOKING_SCREENSHOTS = 6`, in-memory preview cache, fallback URLs, JPEG canvas compression.
  - `accommodations.ts`: Date bounds, night counts, virtual stop conversion, `resolveDayAccommodations()` (check-in/out day start/end logic + overrides).
  - `quickInfo.ts`, `sanitizeHtml.ts`, `typography.ts`, `weatherAndCities.ts`, `wikimediaPhotos.ts`, `dates.ts`, `clipboard.ts`.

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

### External APIs (100% Client-Side, No Backend)
- **GitHub REST API** (`api.github.com/repos/.../contents/...`) — Fine-grained PAT (`Contents: Read and write`)
- **Google Drive API v3 + GIS** (`accounts.google.com/gsi/client`, `googleapis.com/drive/v3/files`, `googleapis.com/upload/drive/v3/files`) — OAuth2 `drive.file` scope
- **Google Maps Places API (New) & Routes API** (`places.googleapis.com/v1/...`, `routes.googleapis.com/directions/v2:computeRoutes`) — Optional API key
- **Esri ArcGIS** (`geocode.arcgis.com`, `server.arcgisonline.com` basemap tiles) — Free, no key
- **OpenStreetMap / Routing** (`photon.komoot.io`, `nominatim.openstreetmap.org`, `router.project-osrm.org`, `routing.openstreetmap.de/routed-foot`, `brouter.de/brouter`) — Free, no key
- **Open-Meteo** (`geocoding-api.open-meteo.com`, `archive-api.open-meteo.com`) — Free, no key
- **Wikimedia Commons** (`commons.wikimedia.org/w/api.php`) — Free, no key

---

## 6. Key Development History & Subtle Watch-Outs

- **44 merged PRs (#1–#44)** culminating in:
  - `#39–#40` Full-screen `PhotoLightbox` with swipe fade, `inert` lock, tap-outside close
  - `#41` Quick Info rich text cards & one-tap copy chips
  - `#42` Bookings hub (Accommodation, Car Rental, Shinkansen) + screenshots
  - `#43` `LocationAutocomplete` everywhere + `AGENTS.md` universal rule
  - `#44` Direct-to-Google-Drive unlisted booking screenshot uploads (verified live in commit `6b19096`)
- **Watch-outs:**
  - Newly committed `public/stop-photos/*.jpg` files take ~45–60s to propagate on GitHub Pages; `StopPhotoImg` masks this via `localStopPhotoPreviewCache` and `raw.githubusercontent.com` fallback.
  - Google Drive thumbnails use `https://drive.google.com/thumbnail?id=<ID>&sz=w1600` with `referrerPolicy="no-referrer"` and automatic fallback to `https://lh3.googleusercontent.com/d/<ID>=w1600`.
  - Leaflet map relies on `isVisible`, `fitTrigger`, `locateTrigger`, and window `resize` events to avoid blank tiles when switching mobile views or changing font size.
  - While `IntroShowcase` is above `#itinerary`, all left-hand panels receive `scrollLocked={!isItineraryDocked || isPhotoLightboxOpen}` so upward swipes smoothly dock the itinerary at the top of the viewport.
