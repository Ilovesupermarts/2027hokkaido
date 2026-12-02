import { Loader2, MapPin, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  googlePlaceDetails,
  googlePlacesAutocomplete,
  hasGoogleMapsApiKey,
  subscribeGoogleMapsKeyChange,
} from '../../utils/googleMaps'
import {
  filterCuratedCities,
  searchRealCities,
  type CitySuggestion,
} from '../../utils/weatherAndCities'
import { INPUT_CLS } from '../ui'

interface CityAutocompleteProps {
  id?: string
  value: string
  onChangeText: (nextValue: string) => void
  onSelectCity: (city: CitySuggestion) => void
  placeholder?: string
}

interface CityOption extends CitySuggestion {
  googlePlaceId?: string
}

const HAS_CJK_RE = /[\u3040-\u30ff\u3400-\u9fff]/

/**
 * Google-Maps-style city autocomplete supporting both English and Japanese names.
 * Uses Google Places API (New) when an API key is configured, with automatic
 * fallback to curated Japan/global cities + live Photon & Open-Meteo geocoding.
 */
export function CityAutocomplete({
  id,
  value,
  onChangeText,
  onSelectCity,
  placeholder = 'Search city (e.g. Hakodate, Tokyo, 函館市)...',
}: CityAutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [googleActive, setGoogleActive] = useState(() => hasGoogleMapsApiKey())
  const [remoteState, setRemoteState] = useState<{
    query: string
    items: CityOption[]
    loading: boolean
  }>({ query: '', items: [], loading: false })
  const [highlightedIdx, setHighlightedIdx] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return subscribeGoogleMapsKeyChange(() => {
      setGoogleActive(hasGoogleMapsApiKey())
    })
  }, [])

  const trimmed = value.trim()
  const shouldFetchRemote =
    trimmed.length >= 2 || (trimmed.length >= 1 && HAS_CJK_RE.test(trimmed))

  const localImmediate = useMemo<CityOption[]>(
    () => filterCuratedCities(value),
    [value],
  )
  const suggestions: CityOption[] =
    remoteState.query === trimmed && remoteState.items.length > 0
      ? remoteState.items
      : googleActive && shouldFetchRemote && remoteState.loading
        ? []
        : localImmediate
  const loading = resolving || (open && shouldFetchRemote && remoteState.loading)

  // Close on outside tap/click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
    }
  }, [])

  // Fetch live geocoding matches when open & query changes
  useEffect(() => {
    if (!open || !shouldFetchRemote) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setRemoteState((prev) => ({
        query: trimmed,
        items: prev.query === trimmed ? prev.items : [],
        loading: true,
      }))

      const runSearch = async (): Promise<CityOption[]> => {
        if (googleActive) {
          const preds = await googlePlacesAutocomplete(trimmed, {
            citiesOnly: true,
            signal: controller.signal,
          })
          if (preds && preds.length > 0) {
            return preds.map((p) => {
              const parts = p.secondaryText
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
              const country = parts.length > 0 ? parts[parts.length - 1] : ''
              const admin =
                parts.length > 1 ? parts.slice(0, -1).join(', ') : ''
              return {
                id: `gcity-${p.placeId}`,
                name: p.mainText,
                admin,
                country,
                lat: 0,
                lng: 0,
                googlePlaceId: p.placeId,
                source: 'geocoding' as const,
              }
            })
          }
          if (controller.signal.aborted) return []
        }

        return searchRealCities(trimmed, controller.signal)
      }

      void runSearch()
        .then((merged) => {
          if (!controller.signal.aborted) {
            setRemoteState({ query: trimmed, items: merged, loading: false })
            setHighlightedIdx(0)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemoteState((prev) => ({ ...prev, loading: false }))
          }
        })
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, open, shouldFetchRemote, googleActive])

  const commitCity = (city: CityOption) => {
    setOpen(false)
    if (city.googlePlaceId) {
      onChangeText(city.name)
      setResolving(true)
      void googlePlaceDetails(city.googlePlaceId)
        .then((details) => {
          if (details) {
            onSelectCity({
              id: city.id,
              name: details.city || details.name || city.name,
              admin: details.admin || city.admin,
              country: details.country || city.country,
              lat: details.lat,
              lng: details.lng,
              source: 'geocoding',
            })
          }
        })
        .finally(() => {
          setResolving(false)
        })
      return
    }
    onSelectCity(city)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown') setOpen(true)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIdx((i) => Math.min(suggestions.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIdx((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && suggestions[highlightedIdx]) {
      e.preventDefault()
      commitCity(suggestions[highlightedIdx])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPin className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1B365D]/70" />
        <input
          id={id}
          type="text"
          value={value}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className={`${INPUT_CLS} pr-8 pl-8.5 font-medium`}
        />
        {loading ? (
          <Loader2 className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#64748B]" />
        ) : value ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChangeText('')
              setOpen(true)
            }}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-0.5 text-[#94A3B8] hover:bg-slate-100 hover:text-[#334155]"
            aria-label="Clear city"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#DCE2EC] bg-white p-1 shadow-xl">
          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#64748B]">
              {loading
                ? googleActive
                  ? 'Searching Google Maps...'
                  : 'Searching cities...'
                : 'No matching cities found.'}
            </div>
          ) : (
            <>
              {googleActive && Boolean(suggestions[0]?.googlePlaceId) && (
                <div className="flex items-center justify-between px-2.5 pt-1 pb-1.5 text-[10px] font-semibold text-[#64748B]">
                  <span>Powered by Google Maps</span>
                </div>
              )}
              <ul role="listbox" className="space-y-0.5">
                {suggestions.map((city, idx) => {
                  const isActive = idx === highlightedIdx
                  const subtitle = [city.admin, city.country]
                    .filter(
                      (part) =>
                        part && part.toLowerCase() !== city.name.toLowerCase(),
                    )
                    .join(', ')

                  return (
                    <li key={city.id} role="option" aria-selected={isActive}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => commitCity(city)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          isActive
                            ? 'bg-[#1B365D]/8 text-[#1B365D]'
                            : 'text-[#111827] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#1B365D]">
                            <MapPin className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-1.5">
                              <span className="truncate text-xs font-bold text-[#111827]">
                                {city.name}
                              </span>
                              {city.jpName && (
                                <span className="font-jp shrink-0 text-[10.5px] text-[#64748B]">
                                  {city.jpName}
                                </span>
                              )}
                            </div>
                            {subtitle && (
                              <div className="truncate text-[11px] text-[#64748B]">
                                {subtitle}
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
