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

## Customizing the Itinerary

All days, stops, coordinates, flights, accommodations, packing list items, and budget figures live in [`src/data/itinerary.ts`](src/data/itinerary.ts). Edit that file and push to `main` to publish updates automatically to GitHub Pages.
