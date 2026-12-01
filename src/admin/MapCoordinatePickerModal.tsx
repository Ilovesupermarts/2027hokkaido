import L from 'leaflet'
import { Check, Loader2, MapPin, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface MapCoordinatePickerModalProps {
  title: string
  initialLat: number
  initialLng: number
  onConfirm: (lat: number, lng: number) => void
  onClose: () => void
}

interface NominatimHit {
  display_name: string
  lat: string
  lon: string
}

export function MapCoordinatePickerModal({
  title,
  initialLat,
  initialLng,
  onConfirm,
  onClose,
}: MapCoordinatePickerModalProps) {
  const safeLat = Number.isFinite(initialLat) ? initialLat : 43.0621
  const safeLng = Number.isFinite(initialLng) ? initialLng : 141.3544

  const [lat, setLat] = useState<number>(safeLat)
  const [lng, setLng] = useState<number>(safeLng)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<NominatimHit[]>([])
  const [searchError, setSearchError] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [safeLat, safeLng],
      zoom: 13,
      zoomControl: true,
    })

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Esri, OpenStreetMap contributors',
        maxZoom: 19,
        maxNativeZoom: 18,
      },
    ).addTo(map)

    const pinIcon = L.divIcon({
      className: 'hokkaido-pin-wrapper',
      html: `<div class="hokkaido-pin" style="background:#C85A32; --pin-color:#C85A32;">★</div>`,
      iconSize: [32, 38],
      iconAnchor: [16, 38],
    })

    const marker = L.marker([safeLat, safeLng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map)

    marker.on('dragend', () => {
      const pos = marker.getLatLng()
      setLat(Number(pos.lat.toFixed(5)))
      setLng(Number(pos.lng.toFixed(5)))
    })

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(5))
      const nextLng = Number(e.latlng.lng.toFixed(5))
      marker.setLatLng([nextLat, nextLng])
      setLat(nextLat)
      setLng(nextLng)
    })

    mapRef.current = map
    markerRef.current = marker

    const timer = window.setTimeout(() => map.invalidateSize(), 100)

    return () => {
      window.clearTimeout(timer)
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [safeLat, safeLng])

  const moveMarkerTo = (nextLat: number, nextLng: number, zoom = 15) => {
    const roundedLat = Number(nextLat.toFixed(5))
    const roundedLng = Number(nextLng.toFixed(5))
    setLat(roundedLat)
    setLng(roundedLng)
    markerRef.current?.setLatLng([roundedLat, roundedLng])
    mapRef.current?.setView([roundedLat, roundedLng], zoom, { animate: true })
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return
    setSearching(true)
    setSearchError(null)
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
        `${trimmed} Japan`,
      )}`
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) throw new Error(`Lookup returned HTTP ${res.status}`)
      const hits = (await res.json()) as NominatimHit[]
      setResults(hits)
      if (hits.length === 0) {
        setSearchError('No matching locations found. Try a broader place name or click the map directly.')
      }
    } catch {
      setSearchError('Could not reach OpenStreetMap search. You can still click or drag the pin on the map.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Pick stop coordinates on map"
    >
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#DCE2EC] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E9F0] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C85A32]/12 text-[#C85A32]">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-[#111827]">
                Pick Coordinates — {title || 'New Stop'}
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Click anywhere on the map or drag the pin to position this stop
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#111827]"
            aria-label="Close coordinate picker"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Search bar */}
        <div className="border-b border-[#E5E9F0] bg-[#FAFBFD] px-5 py-3">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a place in Hokkaido or Japan (e.g., Otaru Canal, Furano Station)..."
                className="w-full rounded-xl border border-[#DCE2EC] bg-white py-2 pr-3 pl-8.5 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1B365D] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B365D] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142947] disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              <span>Find</span>
            </button>
          </form>

          {searchError && (
            <p className="mt-2 text-[11px] text-[#C85A32]">{searchError}</p>
          )}

          {results.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {results.map((hit, idx) => (
                <button
                  key={`${hit.lat}-${hit.lon}-${idx}`}
                  type="button"
                  onClick={() => {
                    moveMarkerTo(Number(hit.lat), Number(hit.lon), 15)
                    setResults([])
                  }}
                  className="max-w-full truncate rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1 text-left text-[11px] text-[#334155] transition-colors hover:border-[#1B365D] hover:text-[#1B365D]"
                >
                  {hit.display_name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Map Canvas */}
        <div className="relative h-[340px] w-full flex-1 sm:h-[400px]">
          <div ref={containerRef} className="h-full w-full" />
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E9F0] bg-white px-5 py-3.5">
          <div className="flex items-center gap-3 font-mono-code text-xs text-[#334155]">
            <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1">
              Lat: <strong className="text-[#111827]">{lat.toFixed(5)}</strong>
            </span>
            <span className="rounded-lg bg-[#F1F5F9] px-2.5 py-1">
              Lng: <strong className="text-[#111827]">{lng.toFixed(5)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#DCE2EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] transition-colors hover:bg-slate-50 hover:text-[#111827]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(lat, lng)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#176158]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Use These Coordinates</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
