import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import type { StopPhoto } from '../../types/itinerary'
import {
  googleFetchMorePlacePhotos,
  googleFetchPlacePhotos,
  hasGoogleMapsApiKey,
  subscribeGoogleMapsKeyChange,
  type GooglePlacePhoto,
} from '../../utils/googleMaps'
import {
  compressFileToJpegDataUrl,
  compressImageUrlToJpegDataUrl,
  isDataImageUri,
  MAX_STOP_PHOTOS,
  resolveStopImageUrl,
} from '../../utils/stopImages'
import { INPUT_CLS } from '../ui'

interface StopPhotoPickerProps {
  title: string
  japaneseName?: string
  location?: string
  lat: number | null
  lng: number | null
  googlePlaceId?: string
  photos: StopPhoto[]
  onChangePhotos: (next: {
    photos: StopPhoto[]
    resolvedPlaceId?: string
  }) => void
  onOpenPublishSettings?: () => void
}

export function StopPhotoPicker({
  title,
  japaneseName,
  location,
  lat,
  lng,
  googlePlaceId,
  photos: selectedPhotos,
  onChangePhotos,
  onOpenPublishSettings,
}: StopPhotoPickerProps) {
  const [hasGmapsKey, setHasGmapsKey] = useState(() => hasGoogleMapsApiKey())
  const [crawling, setCrawling] = useState(false)
  const [busyPhotoName, setBusyPhotoName] = useState<string | null>(null)
  const [gmapPhotoSets, setGmapPhotoSets] = useState<GooglePlacePhoto[][]>([])
  const [activeSetIdx, setActiveSetIdx] = useState(0)
  const [hasMoreSets, setHasMoreSets] = useState(true)
  const [gmapNameByUrl, setGmapNameByUrl] = useState<Record<string, string>>({})
  const [resolvedPlaceId, setResolvedPlaceId] = useState<string>(
    googlePlaceId ?? '',
  )
  const [placeLabel, setPlaceLabel] = useState<string>('')
  const [crawlError, setCrawlError] = useState<string | null>(null)
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [uploading, setUploading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const seenPhotoNamesRef = useRef<Set<string>>(new Set())
  const lastPlaceKeyRef = useRef<string>('')

  useEffect(() => {
    return subscribeGoogleMapsKeyChange(() => {
      setHasGmapsKey(hasGoogleMapsApiKey())
    })
  }, [])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const clampedActiveIdx =
    selectedPhotos.length > 0
      ? Math.min(activeIndex, selectedPhotos.length - 1)
      : 0
  const activePhoto = selectedPhotos[clampedActiveIdx] ?? null
  const activePreviewUrl = activePhoto
    ? resolveStopImageUrl(activePhoto.url)
    : null
  const previewFailed = Boolean(
    activePreviewUrl && failedPreviewUrl === activePreviewUrl,
  )
  const remainingSlots = Math.max(0, MAX_STOP_PHOTOS - selectedPhotos.length)
  const atLimit = remainingSlots === 0
  const gmapPhotos = gmapPhotoSets[activeSetIdx] ?? []

  const handleCrawlPhotos = async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const placeKey = `${googlePlaceId ?? ''}|${title.trim()}|${location?.trim() ?? ''}`
    const placeChanged =
      lastPlaceKeyRef.current !== '' && lastPlaceKeyRef.current !== placeKey
    const isInitialLoad = gmapPhotoSets.length === 0 || placeChanged

    if (placeChanged) {
      seenPhotoNamesRef.current = new Set()
      setGmapPhotoSets([])
      setActiveSetIdx(0)
      setHasMoreSets(true)
    }
    lastPlaceKeyRef.current = placeKey

    setCrawling(true)
    setCrawlError(null)
    try {
      if (isInitialLoad) {
        const res = await googleFetchPlacePhotos(
          {
            placeId: googlePlaceId || resolvedPlaceId || undefined,
            title: title.trim() || location?.trim() || '',
            japaneseName,
            location,
            lat: lat ?? undefined,
            lng: lng ?? undefined,
          },
          {
            maxPhotos: 10,
            maxWidthPx: 1200,
            signal: controller.signal,
          },
        )
        if (controller.signal.aborted) return
        if (res.placeId) {
          setResolvedPlaceId(res.placeId)
        }
        if (res.placeName) {
          setPlaceLabel(res.placeName)
        }
        if (res.photos.length > 0) {
          res.photos.forEach((p) => seenPhotoNamesRef.current.add(p.name))
          setGmapPhotoSets([res.photos])
          setActiveSetIdx(0)
          setHasMoreSets(true)
        }
        if (res.error) {
          setCrawlError(res.error)
        }
      } else {
        const res = await googleFetchMorePlacePhotos(
          {
            placeId: googlePlaceId || resolvedPlaceId || undefined,
            title: title.trim() || location?.trim() || '',
            japaneseName,
            location,
            lat: lat ?? undefined,
            lng: lng ?? undefined,
          },
          {
            excludePhotoNames: Array.from(seenPhotoNamesRef.current),
            maxPhotos: 10,
            maxWidthPx: 1200,
            signal: controller.signal,
          },
        )
        if (controller.signal.aborted) return
        if (res.photos.length > 0) {
          res.photos.forEach((p) => seenPhotoNamesRef.current.add(p.name))
          setGmapPhotoSets((prev) => {
            const next = [...prev, res.photos]
            setActiveSetIdx(next.length - 1)
            return next
          })
          setHasMoreSets(res.hasMore !== false)
        } else {
          setHasMoreSets(false)
          if (res.error) {
            setCrawlError(res.error)
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setCrawlError(
          err instanceof Error
            ? err.message
            : 'Failed to crawl photos from Google Maps.',
        )
      }
    } finally {
      if (!controller.signal.aborted) {
        setCrawling(false)
      }
    }
  }

  const findSelectedIndexForGooglePhoto = (photo: GooglePlacePhoto): number => {
    return selectedPhotos.findIndex(
      (p) => p.url === photo.photoUri || gmapNameByUrl[p.url] === photo.name,
    )
  }

  const handleToggleGooglePhoto = async (photo: GooglePlacePhoto) => {
    const existingIdx = findSelectedIndexForGooglePhoto(photo)
    if (existingIdx >= 0) {
      const next = selectedPhotos.filter((_, i) => i !== existingIdx)
      onChangePhotos({
        photos: next,
        resolvedPlaceId: resolvedPlaceId || googlePlaceId || undefined,
      })
      setActiveIndex((prev) => Math.max(0, Math.min(prev, next.length - 1)))
      return
    }

    if (atLimit) {
      setCrawlError(
        `Maximum of ${MAX_STOP_PHOTOS} photos reached. Remove one first to add another.`,
      )
      return
    }

    setBusyPhotoName(photo.name)
    setCrawlError(null)
    try {
      // Compress to local JPEG data URL so it never expires & uploads to public/stop-photos/ on GitHub publish
      const captured = await compressImageUrlToJpegDataUrl(photo.photoUri, {
        maxWidth: 960,
        quality: 0.78,
      })
      const finalUrl = captured ?? photo.photoUri
      const attribution = photo.authorName
        ? `Photo · ${photo.authorName} (Google Maps)`
        : 'Photo · Google Maps'
      const nextPhoto: StopPhoto = {
        url: finalUrl,
        alt: title.trim() || undefined,
        attribution,
      }
      setGmapNameByUrl((prev) => ({ ...prev, [finalUrl]: photo.name }))
      const next = [...selectedPhotos, nextPhoto].slice(0, MAX_STOP_PHOTOS)
      onChangePhotos({
        photos: next,
        resolvedPlaceId: resolvedPlaceId || googlePlaceId || undefined,
      })
      setActiveIndex(next.length - 1)
    } finally {
      setBusyPhotoName(null)
    }
  }

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    if (remainingSlots <= 0) {
      setCrawlError(
        `Maximum of ${MAX_STOP_PHOTOS} photos reached. Remove one first to upload more.`,
      )
      return
    }

    const toProcess = files.slice(0, remainingSlots)
    setUploading(true)
    setCrawlError(
      files.length > remainingSlots
        ? `Only added the first ${remainingSlots} photo${remainingSlots === 1 ? '' : 's'} (max ${MAX_STOP_PHOTOS} per stop).`
        : null,
    )

    try {
      const added: StopPhoto[] = []
      for (const file of toProcess) {
        const dataUrl = await compressFileToJpegDataUrl(file, {
          maxWidth: 1080,
          quality: 0.8,
        })
        added.push({
          url: dataUrl,
          alt: title.trim() || undefined,
        })
      }
      if (added.length > 0) {
        const next = [...selectedPhotos, ...added].slice(0, MAX_STOP_PHOTOS)
        onChangePhotos({ photos: next })
        setActiveIndex(next.length - 1)
      }
    } catch (err) {
      setCrawlError(
        err instanceof Error ? err.message : 'Could not read selected image(s).',
      )
    } finally {
      setUploading(false)
    }
  }

  const handleApplyUrl = () => {
    const clean = urlDraft.trim()
    if (!clean) return
    if (atLimit) {
      setCrawlError(
        `Maximum of ${MAX_STOP_PHOTOS} photos reached. Remove one first to add another.`,
      )
      return
    }
    if (!resolveStopImageUrl(clean)) {
      setCrawlError('Please enter a valid https:// image URL or stop-photos/ path.')
      return
    }
    if (selectedPhotos.some((p) => p.url === clean)) {
      setCrawlError('That image URL is already in this stop’s gallery.')
      return
    }
    setCrawlError(null)
    const next: StopPhoto[] = [
      ...selectedPhotos,
      { url: clean, alt: title.trim() || undefined },
    ].slice(0, MAX_STOP_PHOTOS)
    onChangePhotos({ photos: next })
    setActiveIndex(next.length - 1)
    setUrlDraft('')
    setShowUrlInput(false)
  }

  const handleMovePhoto = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= selectedPhotos.length) return
    const copy = [...selectedPhotos]
    const [moved] = copy.splice(idx, 1)
    copy.splice(targetIdx, 0, moved)
    onChangePhotos({ photos: copy })
    setActiveIndex(targetIdx)
  }

  const handleRemovePhoto = (idx: number) => {
    const next = selectedPhotos.filter((_, i) => i !== idx)
    onChangePhotos({ photos: next })
    setActiveIndex((prev) =>
      next.length === 0 ? 0 : Math.min(prev, next.length - 1),
    )
  }

  const handleUpdateAttribution = (idx: number, attribution: string) => {
    const next = selectedPhotos.map((p, i) =>
      i === idx ? { ...p, attribution: attribution || undefined } : p,
    )
    onChangePhotos({ photos: next })
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Camera className="h-3.5 w-3.5 text-[#1E7A6E]" />
          <span className="text-xs font-bold text-[#111827]">
            Header Photos (up to {MAX_STOP_PHOTOS}, swipeable)
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono-code text-[10px] font-bold ${
              atLimit
                ? 'bg-amber-100 text-amber-800'
                : 'bg-[#1E7A6E]/12 text-[#1E7A6E]'
            }`}
          >
            {selectedPhotos.length} / {MAX_STOP_PHOTOS}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={
              crawling ||
              (!title.trim() && !location?.trim()) ||
              (gmapPhotoSets.length > 0 && !hasMoreSets)
            }
            onClick={() => void handleCrawlPhotos()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-[#142947] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {crawling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : gmapPhotoSets.length > 0 ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {crawling
                ? gmapPhotoSets.length > 0
                  ? 'Loading New Set...'
                  : 'Crawling Google Maps...'
                : gmapPhotoSets.length > 0
                  ? hasMoreSets
                    ? 'Load New Photos'
                    : 'No More Photos'
                  : 'Browse Google Maps Photos'}
            </span>
          </button>

          <button
            type="button"
            disabled={uploading || atLimit}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title={
              atLimit
                ? `Maximum ${MAX_STOP_PHOTOS} photos reached`
                : 'Upload up to 8 photos'
            }
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            <span>Upload</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => void handleUploadFiles(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={atLimit && !showUrlInput}
            onClick={() => {
              setShowUrlInput((prev) => !prev)
              setUrlDraft('')
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Add URL</span>
          </button>
        </div>
      </div>

      {/* Selected Photos Strip + Active Photo Preview */}
      {selectedPhotos.length > 0 && activePhoto ? (
        <div className="space-y-2.5">
          <div className="overflow-hidden rounded-xl border border-[#DCE2EC] bg-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9F0] bg-white px-2.5 py-1.5">
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-[#1B365D] px-2 py-0.5 text-[10px] font-bold text-white">
                  {clampedActiveIdx === 0
                    ? `Photo 1 · Cover`
                    : `Photo ${clampedActiveIdx + 1} of ${selectedPhotos.length}`}
                </span>
                {isDataImageUri(activePhoto.url) && (
                  <span className="rounded-md bg-[#1E7A6E]/12 px-2 py-0.5 text-[10px] font-semibold text-[#1E7A6E]">
                    Ready to save to repo
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {selectedPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={clampedActiveIdx === 0}
                      onClick={() => handleMovePhoto(clampedActiveIdx, -1)}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-[#DCE2EC] bg-white px-2 py-1 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-100 disabled:opacity-35"
                      title="Move photo left"
                      aria-label="Move photo left"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={clampedActiveIdx === selectedPhotos.length - 1}
                      onClick={() => handleMovePhoto(clampedActiveIdx, 1)}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-[#DCE2EC] bg-white px-2 py-1 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-100 disabled:opacity-35"
                      title="Move photo right"
                      aria-label="Move photo right"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(clampedActiveIdx)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100"
                  title="Remove this photo"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove</span>
                </button>
              </div>
            </div>

            <div className="relative">
              {activePreviewUrl && !previewFailed ? (
                <StopPhotoImg
                  rawUrl={activePhoto.url}
                  alt={activePhoto.alt || title || 'Stop header preview'}
                  onFinalError={() => setFailedPreviewUrl(activePreviewUrl)}
                  className="aspect-[16/9] max-h-48 w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[16/9] max-h-48 w-full flex-col items-center justify-center gap-1 px-4 text-center text-xs text-[#64748B]">
                  <ImagePlus className="h-5 w-5 text-[#94A3B8]" />
                  <span>Preview unavailable for this URL</span>
                </div>
              )}
              {activePhoto.attribution?.trim() && (
                <div className="pointer-events-none absolute right-2 bottom-2 max-w-[85%] truncate rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/95">
                  {activePhoto.attribution.trim()}
                </div>
              )}
            </div>
          </div>

          {/* Selected Gallery Strip (click to preview/reorder/delete) */}
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {selectedPhotos.map((photo, idx) => {
              const hasThumb = Boolean(resolveStopImageUrl(photo.url))
              const isCurrent = idx === clampedActiveIdx
              return (
                <button
                  key={`${photo.url.slice(0, 48)}-${idx}`}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`group relative overflow-hidden rounded-lg border bg-slate-100 transition-all ${
                    isCurrent
                      ? 'border-[#1E7A6E] ring-2 ring-[#1E7A6E]/35'
                      : 'border-[#DCE2EC] opacity-80 hover:opacity-100'
                  }`}
                  title={idx === 0 ? 'Cover photo (Photo 1)' : `Photo ${idx + 1}`}
                >
                  {hasThumb ? (
                    <StopPhotoImg
                      rawUrl={photo.url}
                      alt={`Selected photo ${idx + 1}`}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="aspect-[4/3] w-full bg-slate-200" />
                  )}
                  <span
                    className={`absolute top-1 left-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono-code text-[9px] font-bold text-white ${
                      idx === 0 ? 'bg-[#1E7A6E]' : 'bg-black/60'
                    }`}
                  >
                    {idx + 1}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="stop-photo-attribution"
              className="shrink-0 text-[11px] font-semibold text-[#64748B]"
            >
              Photo {clampedActiveIdx + 1} Credit:
            </label>
            <input
              id="stop-photo-attribution"
              type="text"
              value={activePhoto.attribution ?? ''}
              onChange={(e) =>
                handleUpdateAttribution(clampedActiveIdx, e.target.value)
              }
              placeholder="Optional caption or photo credit (e.g. Photo · Google Maps)"
              className="w-full rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1 text-[11px] text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1E7A6E] focus:outline-none"
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 px-3.5 py-3 text-xs text-[#64748B]">
          <ImagePlus className="h-4 w-4 shrink-0 text-[#94A3B8]" />
          <span>
            No header photos selected yet. Pick up to {MAX_STOP_PHOTOS} from
            Google Maps, upload photos, or add image URLs.
          </span>
        </div>
      )}

      {/* Optional add URL row */}
      {showUrlInput && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleApplyUrl()
              }
            }}
            placeholder="https://... or stop-photos/example.jpg"
            className={`${INPUT_CLS} text-xs`}
          />
          <button
            type="button"
            onClick={handleApplyUrl}
            className="shrink-0 rounded-xl bg-[#1E7A6E] px-3 py-2 text-xs font-bold text-white hover:bg-[#176158]"
          >
            Add
          </button>
        </div>
      )}

      {/* Missing API key hint */}
      {!hasGmapsKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          <span>
            Connect your Google Maps API key (Places API New) to browse and
            pick up to {MAX_STOP_PHOTOS} official Google Maps photos here.
          </span>
          {onOpenPublishSettings && (
            <button
              type="button"
              onClick={onOpenPublishSettings}
              className="shrink-0 rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
            >
              Open Publish &amp; Sync
            </button>
          )}
        </div>
      )}

      {crawlError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
          {crawlError}
        </div>
      )}

      {/* Crawled Google Maps photo gallery (multi-select up to 8) */}
      {gmapPhotos.length > 0 && (
        <div className="space-y-2 border-t border-[#E5E9F0] pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>
              <strong className="text-[#111827]">{gmapPhotos.length}</strong>{' '}
              Google Maps photos
              {activeSetIdx === 0 && placeLabel
                ? ` for ${placeLabel}`
                : activeSetIdx > 0
                  ? ' (related & nearby)'
                  : ''}{' '}
              — tap to add (up to {MAX_STOP_PHOTOS})
            </span>

            {gmapPhotoSets.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeSetIdx === 0}
                  onClick={() => setActiveSetIdx((prev) => Math.max(0, prev - 1))}
                  className="rounded-md border border-[#DCE2EC] bg-white p-1 text-[#334155] hover:bg-slate-100 disabled:opacity-35"
                  aria-label="Previous photo set"
                  title="Previous photo set"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="px-1 font-mono-code text-[10px] font-semibold text-[#334155]">
                  Set {activeSetIdx + 1}/{gmapPhotoSets.length}
                </span>
                <button
                  type="button"
                  disabled={activeSetIdx >= gmapPhotoSets.length - 1}
                  onClick={() =>
                    setActiveSetIdx((prev) =>
                      Math.min(gmapPhotoSets.length - 1, prev + 1),
                    )
                  }
                  className="rounded-md border border-[#DCE2EC] bg-white p-1 text-[#334155] hover:bg-slate-100 disabled:opacity-35"
                  aria-label="Next photo set"
                  title="Next photo set"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {gmapPhotos.map((photo) => {
              const isBusy = busyPhotoName === photo.name
              const selectedIdx = findSelectedIndexForGooglePhoto(photo)
              const isChosen = selectedIdx >= 0
              const disabledByLimit = !isChosen && atLimit
              const caption =
                photo.sourcePlaceName && activeSetIdx > 0
                  ? photo.sourcePlaceName
                  : photo.authorName || 'Google Maps'
              return (
                <button
                  key={photo.name}
                  type="button"
                  disabled={busyPhotoName !== null || disabledByLimit}
                  onClick={() => void handleToggleGooglePhoto(photo)}
                  className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                    isChosen
                      ? 'border-[#1E7A6E] ring-2 ring-[#1E7A6E]/35'
                      : disabledByLimit
                        ? 'cursor-not-allowed border-[#DCE2EC] opacity-45'
                        : 'border-[#DCE2EC] hover:border-[#1B365D]'
                  }`}
                >
                  <img
                    src={photo.photoUri}
                    alt={
                      photo.authorName
                        ? `Google Maps photo by ${photo.authorName}`
                        : `Google Maps photo of ${title}`
                    }
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="aspect-[16/10] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="flex items-center justify-between gap-1 bg-white px-2 py-1 text-[10px] text-[#64748B]">
                    <span className="truncate" title={caption}>
                      {caption}
                    </span>
                    <span className="shrink-0 font-mono-code text-[9px] text-[#94A3B8]">
                      {photo.isLandscape ? 'Wide' : 'Tall'}
                    </span>
                  </div>
                  {isBusy && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  )}
                  {isChosen && !isBusy && (
                    <span className="absolute top-1.5 right-1.5 inline-flex h-5 items-center gap-0.5 rounded-full bg-[#1E7A6E] px-1.5 text-[10px] font-bold text-white shadow-xs">
                      <Check className="h-3 w-3" />
                      <span>{selectedIdx + 1}</span>
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
