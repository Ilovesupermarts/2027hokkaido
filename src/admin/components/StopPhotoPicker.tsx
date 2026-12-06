import {
  Camera,
  Check,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  googleFetchPlacePhotos,
  hasGoogleMapsApiKey,
  subscribeGoogleMapsKeyChange,
  type GooglePlacePhoto,
} from '../../utils/googleMaps'
import {
  compressFileToJpegDataUrl,
  compressImageUrlToJpegDataUrl,
  isDataImageUri,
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
  headerImage: string
  headerImageAttribution: string
  onChangePhoto: (next: {
    headerImage: string
    headerImageAttribution?: string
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
  headerImage,
  headerImageAttribution,
  onChangePhoto,
  onOpenPublishSettings,
}: StopPhotoPickerProps) {
  const [hasGmapsKey, setHasGmapsKey] = useState(() => hasGoogleMapsApiKey())
  const [crawling, setCrawling] = useState(false)
  const [selectingPhotoName, setSelectingPhotoName] = useState<string | null>(
    null,
  )
  const [selectedPhotoName, setSelectedPhotoName] = useState<string | null>(
    null,
  )
  const [photos, setPhotos] = useState<GooglePlacePhoto[]>([])
  const [resolvedPlaceId, setResolvedPlaceId] = useState<string>(
    googlePlaceId ?? '',
  )
  const [placeLabel, setPlaceLabel] = useState<string>('')
  const [crawlError, setCrawlError] = useState<string | null>(null)
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [uploading, setUploading] = useState(false)
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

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

  const previewUrl = resolveStopImageUrl(headerImage)
  const previewFailed = Boolean(previewUrl && failedPreviewUrl === previewUrl)

  const handleCrawlPhotos = async (forceRefresh = false) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setCrawling(true)
    setCrawlError(null)
    try {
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
          forceRefresh,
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
      setPhotos(res.photos)
      if (res.error) {
        setCrawlError(res.error)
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

  const handleSelectGooglePhoto = async (photo: GooglePlacePhoto) => {
    setSelectingPhotoName(photo.name)
    setCrawlError(null)
    try {
      // Compress to local JPEG data URL so it never expires & uploads to public/stop-photos/ on GitHub publish
      const captured = await compressImageUrlToJpegDataUrl(photo.photoUri, {
        maxWidth: 960,
        quality: 0.8,
      })
      const attribution = photo.authorName
        ? `Photo · ${photo.authorName} (Google Maps)`
        : 'Photo · Google Maps'
      setSelectedPhotoName(photo.name)
      onChangePhoto({
        headerImage: captured ?? photo.photoUri,
        headerImageAttribution: attribution,
        resolvedPlaceId: resolvedPlaceId || googlePlaceId || undefined,
      })
    } finally {
      setSelectingPhotoName(null)
    }
  }

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setUploading(true)
    setCrawlError(null)
    try {
      const dataUrl = await compressFileToJpegDataUrl(file, {
        maxWidth: 1200,
        quality: 0.82,
      })
      setSelectedPhotoName(null)
      onChangePhoto({
        headerImage: dataUrl,
        headerImageAttribution: headerImageAttribution || '',
      })
    } catch (err) {
      setCrawlError(
        err instanceof Error ? err.message : 'Could not read image file.',
      )
    } finally {
      setUploading(false)
    }
  }

  const handleApplyUrl = () => {
    const clean = urlDraft.trim()
    if (!clean) return
    setSelectedPhotoName(null)
    onChangePhoto({
      headerImage: clean,
      headerImageAttribution: headerImageAttribution || '',
    })
    setUrlDraft('')
    setShowUrlInput(false)
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Camera className="h-3.5 w-3.5 text-[#1E7A6E]" />
          <span className="text-xs font-bold text-[#111827]">
            Header Image (shown before write-up)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={crawling || (!title.trim() && !location?.trim())}
            onClick={() => void handleCrawlPhotos(photos.length > 0)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-[#142947] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {crawling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : photos.length > 0 ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {crawling
                ? 'Crawling Google Maps...'
                : photos.length > 0
                  ? 'Reload Google Photos'
                  : 'Browse Google Maps Photos'}
            </span>
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:opacity-50"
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
            onChange={(e) => void handleUploadFile(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              setShowUrlInput((prev) => !prev)
              setUrlDraft(isDataImageUri(headerImage) ? '' : headerImage)
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-50"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>URL</span>
          </button>
        </div>
      </div>

      {/* Current selected header image preview */}
      {previewUrl && !previewFailed ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-xl border border-[#DCE2EC] bg-slate-100">
            <img
              src={previewUrl}
              alt={title || 'Stop header preview'}
              onError={() => setFailedPreviewUrl(previewUrl)}
              className="aspect-[16/9] max-h-48 w-full object-cover"
            />
            <div className="absolute top-2 right-2 flex items-center gap-1.5">
              {isDataImageUri(headerImage) && (
                <span className="rounded-md bg-[#1E7A6E]/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                  Ready to save to repo
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedPhotoName(null)
                  onChangePhoto({
                    headerImage: '',
                    headerImageAttribution: '',
                  })
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-xs transition-colors hover:bg-red-600"
                title="Remove header photo"
              >
                <Trash2 className="h-3 w-3" />
                <span>Remove</span>
              </button>
            </div>
            {headerImageAttribution.trim() && (
              <div className="pointer-events-none absolute right-2 bottom-2 max-w-[85%] truncate rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/95">
                {headerImageAttribution.trim()}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="stop-photo-attribution"
              className="shrink-0 text-[11px] font-semibold text-[#64748B]"
            >
              Credit:
            </label>
            <input
              id="stop-photo-attribution"
              type="text"
              value={headerImageAttribution}
              onChange={(e) =>
                onChangePhoto({
                  headerImage,
                  headerImageAttribution: e.target.value,
                })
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
            No header image selected yet. Browse Google Maps photos, upload a
            photo, or paste an image URL.
          </span>
        </div>
      )}

      {/* Optional paste URL row */}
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
            Apply
          </button>
        </div>
      )}

      {/* Missing API key hint */}
      {!hasGmapsKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          <span>
            Connect your Google Maps API key (Places API New) to browse and
            select official Google Maps photos here.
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

      {/* Crawled Google Maps photo gallery */}
      {photos.length > 0 && (
        <div className="space-y-2 border-t border-[#E5E9F0] pt-2.5">
          <div className="flex items-center justify-between text-[11px] text-[#64748B]">
            <span>
              <strong className="text-[#111827]">{photos.length}</strong> Google
              Maps photos{placeLabel ? ` for ${placeLabel}` : ''} — click any
              photo to select
            </span>
          </div>

          <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {photos.map((photo) => {
              const isBusy = selectingPhotoName === photo.name
              const isChosen =
                selectedPhotoName === photo.name ||
                headerImage === photo.photoUri
              return (
                <button
                  key={photo.name}
                  type="button"
                  disabled={selectingPhotoName !== null}
                  onClick={() => void handleSelectGooglePhoto(photo)}
                  className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                    isChosen
                      ? 'border-[#1E7A6E] ring-2 ring-[#1E7A6E]/35'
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
                    className="aspect-[16/10] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="flex items-center justify-between gap-1 bg-white px-2 py-1 text-[10px] text-[#64748B]">
                    <span className="truncate">
                      {photo.authorName || 'Google Maps'}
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
                    <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#1E7A6E] text-white shadow-xs">
                      <Check className="h-3 w-3" />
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
