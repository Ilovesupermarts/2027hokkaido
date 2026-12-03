# Hokkaido 2027 — Family Travel Itinerary Web App

An interactive **React + Vite + Tailwind CSS + Leaflet** family travel itinerary app for an 8-day winter trip across Hokkaido (Sapporo, Otaru, Asahikawa, Furano, Biei, Noboribetsu Onsen, Lake Toya, and Hakodate).

**Live Site:** https://ilovesupermarts.github.io/2027hokkaido/

## Features

- **Synced Day-by-Day Timeline & Interactive Map**: Click any stop card to fly to its numbered Leaflet pin and open its details; click any map pin or step with Prev/Next to scroll directly to the matching timeline card. Hovering highlights pins and cards in tandem.
- **Numbered Pins & Route Polylines**: Custom numbered pins color-coded by category (single-day view) or by day (full 8-day Hokkaido circuit overview), connected by white-cased route lines with Esri basemap switching (`Esri Street`, `Esri Topo`, `Satellite`) and a `Fit Route` button.
- **Category Filters, Search & Family Toggles**: Instant full-text search (including Japanese place names and tips, shortcut `/`), category pills with live counts (`Sightseeing`, `Food & Dining`, `Family Fun`, `Stay & Onsen`, `Transit`), plus `Must-See`, `Kid Favorite`, and `Unvisited Only` toggles.
- **Trip Info Hub**: Open-jaw flight overview, station-linked hotels directory with one-tap "Show on Map" & Japanese address copy, JR Rail & Takkyubin luggage guide, interactive `localStorage`-persisted winter packing checklist, JPY/USD budget estimator, family onsen etiquette, and tap-to-copy Japanese phrases.
- **Automated GitHub Pages Deployment**: Built and deployed automatically on pushes to `main` via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Local Development

```bash
npm install
npm run dev
```

## Customizing the Intro Showcase

- **Intro Photos**: Upload any `.jpg`, `.jpeg`, `.png`, `.webp`, or `.avif` photos into the [`Image/`](Image/) folder. `1796258169157.jpg` is always shown first, followed automatically by all other photos in the folder in sorted order.
- **Intro Title**: Edit [`public/intro-title.txt`](public/intro-title.txt) to change the top-positioned intro headline.
- **Intro Sub-text & Description**: Edit [`public/intro-subtext.txt`](public/intro-subtext.txt) — the first line/paragraph displays as the highlighted sub-text, and any following paragraphs display beneath it in smaller scroll-illuminated editorial text.

## Customizing the Itinerary (Admin Studio)

- **Web Admin Page:** https://ilovesupermarts.github.io/2027hokkaido/admin.html (or `/2027hokkaido/admin.html` locally during `npm run dev`)
- Edit the trip start date (with one-click whole-trip date shifting), individual day dates, stops, map coordinates (via interactive map pin picker), flights, accommodations, rail tips, packing checklist, Japanese phrases, and budget.
- Clicking **Update Main Site** immediately updates the main itinerary page in your browser, and when a scoped GitHub Personal Access Token (`Contents: Read and write`) is added under **Publish & Sync**, it commits directly to [`src/data/itinerary-data.json`](src/data/itinerary-data.json) on `main` to automatically redeploy the live GitHub Pages site for everyone.

