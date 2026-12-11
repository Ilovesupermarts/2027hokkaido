import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ClipboardPaste,
  ExternalLink,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import type { StopPhoto } from '../../types/itinerary'
import {
  googleFetchPlacePhotos,
  hasGoogleMapsApiKey,
  subscribeGoogleMapsKeyChange,
  type GooglePlacePhoto,
} from '../../utils/googleMaps'
import {
  compressImageUrlToJpegDataUrl,
  isDataImageUri,
  MAX_STOP_PHOTOS,
  resolveStopImageUrl,
} from '../../utils/stopImages'
import {
  searchWikimediaPhotos,
  type WikimediaPhoto,
} from '../../utils/wikimediaPhotos'
import { INPUT_CLS } from '../ui'
import { ImageCropModal } from './ImageCropModal'

interface StopPhotoPickerProps {
  title: string
  japaneseName?: string
  location?: string
  lat: number | null
  lng: number | null
  googlePlaceId?: string
  photos: StopPhoto[]
  entityLabel?: string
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
  entityLabel = 'stop',
  onChangePhotos,
  onOpenPublishSettings,
}: StopPhotoPickerProps) {
  const [hasGmapsKey, setHasGmapsKey] = useState(() => hasGoogleMapsApiKey())
  const [crawling, setCrawling] = useState(false)
  const [busyPhotoKey, setBusyPhotoKey] = useState<string | null>(null)
  const [photoKeyByUrl, setPhotoKeyByUrl] = useState<Record<string, string>>({})
  const [gmapCrawl, setGmapCrawl] = useState<{
    forPlaceId: string
    resolvedPlaceId: string
    placeLabel: string
    photos: GooglePlacePhoto[]
  }>(() => ({
    forPlaceId: googlePlaceId?.trim() ?? '',
    resolvedPlaceId: googlePlaceId?.trim() ?? '',
    placeLabel: '',
    photos: [],
  }))
  const [crawlError, setCrawlError] = useState<string | null>(null)
  const [pasteHint, setPasteHint] = useState<string | null>(null)
  const [pasting, setPasting] = useState(false)
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [uploading, setUploading] = useState(false)
  const [pendingCropFiles, setPendingCropFiles] = useState<File[] | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null)

  // Wikimedia Commons paginated browser state
  const [showWikiBrowser, setShowWikiBrowser] = useState(false)
  const [wikiQuery, setWikiQuery] = useState(() =>
    title.replace(/\([^)]*\)/g, '').trim(),
  )
  const [wikiPhotos, setWikiPhotos] = useState<WikimediaPhoto[]>([])
  const [wikiNextOffset, setWikiNextOffset] = useState<number | null>(null)
  const [wikiLoading, setWikiLoading] = useState(false)
  const [wikiError, setWikiError] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const wikiAbortRef = useRef<AbortController | null>(null)

  const normalizedPropPlaceId = googlePlaceId?.trim() ?? ''
  const isCrawlForCurrentPlace =
    normalizedPropPlaceId === gmapCrawl.forPlaceId ||
    (normalizedPropPlaceId !== '' &&
      normalizedPropPlaceId === gmapCrawl.resolvedPlaceId)
  const gmapPhotos = isCrawlForCurrentPlace ? gmapCrawl.photos : []
  const resolvedPlaceId = isCrawlForCurrentPlace
    ? gmapCrawl.resolvedPlaceId
    : normalizedPropPlaceId
  const placeLabel = isCrawlForCurrentPlace ? gmapCrawl.placeLabel : ''

  useEffect(() => {
    return subscribeGoogleMapsKeyChange(() => {
      setHasGmapsKey(hasGoogleMapsApiKey())
    })
  }, [])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      wikiAbortRef.current?.abort()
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

  const effectivePlaceId = normalizedPropPlaceId || resolvedPlaceId.trim()
  const googleMapsPlaceUrl = (() => {
    const query = encodeURIComponent(
      placeLabel.trim() || title.trim() || location?.trim() || 'Hokkaido',
    )
    return effectivePlaceId
      ? `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(effectivePlaceId)}`
      : `https://www.google.com/maps/search/?api=1&query=${query}`
  })()

  const handleCrawlPhotos = async (forceRefresh = false) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setCrawling(true)
    setCrawlError(null)
    setPasteHint(null)
    try {
      const res = await googleFetchPlacePhotos(
        {
          placeId: effectivePlaceId || undefined,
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
      setGmapCrawl({
        forPlaceId: normalizedPropPlaceId,
        resolvedPlaceId: res.placeId || normalizedPropPlaceId,
        placeLabel: res.placeName || '',
        photos: res.photos,
      })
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

  const handleSearchWikimedia = async (
    queryOverride?: string,
    append = false,
  ) => {
    wikiAbortRef.current?.abort()
    const controller = new AbortController()
    wikiAbortRef.current = controller

    const q = (
      queryOverride ??
      (wikiQuery.trim() || title.replace(/\([^)]*\)/g, '').trim())
    ).trim()
    if (queryOverride !== undefined) {
      setWikiQuery(q)
    }
    setShowWikiBrowser(true)
    setWikiLoading(true)
    setWikiError(null)

    try {
      const res = await searchWikimediaPhotos(q, {
        offset: append ? (wikiNextOffset ?? 0) : 0,
        limit: 12,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      setWikiNextOffset(res.nextOffset)
      setWikiPhotos((prev) => {
        if (!append) return res.photos
        const seen = new Set(prev.map((p) => p.pageId))
        return [...prev, ...res.photos.filter((p) => !seen.has(p.pageId))]
      })
      if (res.error) {
        setWikiError(res.error)
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setWikiError(
          err instanceof Error
            ? err.message
            : 'Failed to search Wikimedia Commons.',
        )
      }
    } finally {
      if (!controller.signal.aborted) {
        setWikiLoading(false)
      }
    }
  }

  const findSelectedIndexForKey = (key: string, directUrl: string): number => {
    return selectedPhotos.findIndex(
      (p) => p.url === directUrl || photoKeyByUrl[p.url] === key,
    )
  }

  const handleToggleGooglePhoto = async (photo: GooglePlacePhoto) => {
    const key = `gmap:${photo.name}`
    const existingIdx = findSelectedIndexForKey(key, photo.photoUri)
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

    setBusyPhotoKey(key)
    setCrawlError(null)
    try {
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
      setPhotoKeyByUrl((prev) => ({ ...prev, [finalUrl]: key }))
      const next = [...selectedPhotos, nextPhoto].slice(0, MAX_STOP_PHOTOS)
      onChangePhotos({
        photos: next,
        resolvedPlaceId: resolvedPlaceId || googlePlaceId || undefined,
      })
      setActiveIndex(next.length - 1)
    } finally {
      setBusyPhotoKey(null)
    }
  }

  const handleToggleWikimediaPhoto = async (photo: WikimediaPhoto) => {
    const key = `wiki:${photo.pageId}`
    const existingIdx = findSelectedIndexForKey(key, photo.thumbUrl)
    if (existingIdx >= 0) {
      const next = selectedPhotos.filter((_, i) => i !== existingIdx)
      onChangePhotos({ photos: next })
      setActiveIndex((prev) => Math.max(0, Math.min(prev, next.length - 1)))
      return
    }

    if (atLimit) {
      setWikiError(
        `Maximum of ${MAX_STOP_PHOTOS} photos reached. Remove one first to add another.`,
      )
      return
    }

    setBusyPhotoKey(key)
    setWikiError(null)
    try {
      const captured = await compressImageUrlToJpegDataUrl(photo.thumbUrl, {
        maxWidth: 1080,
        quality: 0.8,
      })
      const finalUrl = captured ?? photo.thumbUrl
      const attribution = photo.authorName
        ? `Photo · ${photo.authorName} (Wikimedia Commons)`
        : 'Photo · Wikimedia Commons'
      const nextPhoto: StopPhoto = {
        url: finalUrl,
        alt: title.trim() || undefined,
        attribution,
      }
      setPhotoKeyByUrl((prev) => ({ ...prev, [finalUrl]: key }))
      const next = [...selectedPhotos, nextPhoto].slice(0, MAX_STOP_PHOTOS)
      onChangePhotos({ photos: next })
      setActiveIndex(next.length - 1)
    } finally {
      setBusyPhotoKey(null)
    }
  }

  const commitCroppedDataUrls = (dataUrls: string[]) => {
    if (dataUrls.length === 0) return
    setUploading(true)
    try {
      const added: StopPhoto[] = dataUrls.map((dataUrl) => ({
        url: dataUrl,
        alt: title.trim() || undefined,
      }))
      const next = [...selectedPhotos, ...added].slice(0, MAX_STOP_PHOTOS)
      onChangePhotos({ photos: next })
      setActiveIndex(next.length - 1)
    } finally {
      setUploading(false)
    }
  }

  const addImageFiles = async (files: File[]) => {
    if (files.length === 0) return
    if (remainingSlots <= 0) {
      setCrawlError(
        `Maximum of ${MAX_STOP_PHOTOS} photos reached. Remove one first to add more.`,
      )
      return
    }

    const toProcess = files.slice(0, remainingSlots)
    setCrawlError(
      files.length > remainingSlots
        ? `Only cropping the first ${remainingSlots} photo${remainingSlots === 1 ? '' : 's'} (max ${MAX_STOP_PHOTOS} per ${entityLabel}).`
        : null,
    )
    setPendingCropFiles(toProcess)
  }

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    setPasteHint(null)
    await addImageFiles(files)
  }

  const handlePasteFromClipboard = async () => {
    setCrawlError(null)
    setPasteHint(null)
    if (atLimit) {
      setCrawlError(
        `Maximum of ${MAX_STOP_PHOTOS} photos reached. Remove one first to paste another.`,
      )
      return
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.read !== 'function'
    ) {
      setPasteHint(
        'Tap inside this box and press Ctrl+V / Cmd+V (or use Upload) to paste an image.',
      )
      return
    }

    setPasting(true)
    try {
      const items = await navigator.clipboard.read()
      const imageFiles: File[] = []
      let pastedUrl = ''

      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'))
        if (imgType) {
          const blob = await item.getType(imgType)
          imageFiles.push(
            new File([blob], `pasted-${Date.now()}.png`, { type: imgType }),
          )
        } else if (!pastedUrl && item.types.includes('text/plain')) {
          const textBlob = await item.getType('text/plain')
          const text = (await textBlob.text()).trim()
          if (/^https?:\/\/\S+/i.test(text)) {
            pastedUrl = text
          }
        }
      }

      if (imageFiles.length > 0) {
        await addImageFiles(imageFiles)
        setPasteHint(
          `Pasted ${Math.min(imageFiles.length, remainingSlots)} image${imageFiles.length === 1 ? '' : 's'} from clipboard!`,
        )
        return
      }

      if (pastedUrl) {
        const captured = await compressImageUrlToJpegDataUrl(pastedUrl, {
          maxWidth: 1080,
          quality: 0.8,
        })
        const finalUrl = captured ?? pastedUrl
        const next: StopPhoto[] = [
          ...selectedPhotos,
          { url: finalUrl, alt: title.trim() || undefined },
        ].slice(0, MAX_STOP_PHOTOS)
        onChangePhotos({ photos: next })
        setActiveIndex(next.length - 1)
        setPasteHint('Added image URL from clipboard!')
        return
      }

      setPasteHint(
        'No image found in clipboard. Long-press any photo in Chrome/Google Images → "Copy image", then tap Paste again.',
      )
    } catch {
      setPasteHint(
        'Clipboard access was blocked by the browser. Press Ctrl+V / Cmd+V here, or use Upload instead.',
      )
    } finally {
      setPasting(false)
    }
  }

  const handleContainerPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const clipItems = Array.from(e.clipboardData?.items ?? [])
    const imgFiles: File[] = []
    for (const item of clipItems) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) imgFiles.push(file)
      }
    }
    if (imgFiles.length > 0) {
      e.preventDefault()
      setPasteHint(null)
      void addImageFiles(imgFiles)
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
      setCrawlError(
        'Please enter a valid https:// image URL or stop-photos/ path.',
      )
      return
    }
    if (selectedPhotos.some((p) => p.url === clean)) {
      setCrawlError(`That image URL is already in this ${entityLabel}’s gallery.`)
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
    <div
      onPaste={handleContainerPaste}
      className="space-y-3 rounded-xl border border-[#E5E9F0] bg-[#FAFBFD] p-3.5"
    >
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
            disabled={crawling || (!title.trim() && !location?.trim())}
            onClick={() => void handleCrawlPhotos(gmapPhotos.length > 0)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-[#142947] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {crawling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : gmapPhotos.length > 0 ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {crawling
                ? 'Crawling Google Maps...'
                : gmapPhotos.length > 0
                  ? 'Refresh Google Photos'
                  : 'Google Maps Photos'}
            </span>
          </button>

          <button
            type="button"
            disabled={wikiLoading}
            onClick={() => {
              if (!showWikiBrowser && wikiPhotos.length === 0) {
                void handleSearchWikimedia(
                  wikiQuery.trim() || title.replace(/\([^)]*\)/g, '').trim(),
                  false,
                )
              } else {
                setShowWikiBrowser((prev) => !prev)
              }
            }}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
              showWikiBrowser
                ? 'border-[#1E7A6E] bg-[#1E7A6E]/10 text-[#1E7A6E]'
                : 'border-[#DCE2EC] bg-white text-[#334155] hover:bg-slate-50'
            }`}
            title="Search dozens of free landmark photos on Wikimedia Commons"
          >
            {wikiLoading && !showWikiBrowser ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Globe className="h-3.5 w-3.5" />
            )}
            <span>Wikimedia</span>
          </button>

          <button
            type="button"
            disabled={uploading || atLimit}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title={
              atLimit
                ? `Maximum ${MAX_STOP_PHOTOS} photos reached`
                : 'Upload up to 8 photos from your device'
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
            disabled={pasting || atLimit}
            onClick={() => void handlePasteFromClipboard()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            title="Paste a copied image or image URL from your clipboard"
          >
            {pasting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ClipboardPaste className="h-3.5 w-3.5" />
            )}
            <span>Paste</span>
          </button>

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
            <span>URL</span>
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

          {/* Selected Gallery Strip */}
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
                  title={
                    idx === 0 ? 'Cover photo (Photo 1)' : `Photo ${idx + 1}`
                  }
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
            Google Maps or Wikimedia, upload, paste from clipboard, or add a
            URL.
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

      {pasteHint && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
          {pasteHint}
        </div>
      )}

      {/* Missing API key hint */}
      {!hasGmapsKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          <span>
            Connect your Google Maps API key (Places API New) to browse Google
            Maps photos, or use <strong>Wikimedia</strong>,{' '}
            <strong>Upload</strong>, or <strong>Paste</strong> anytime for free.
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

      {/* Wikimedia Commons Paginated Photo Browser */}
      {showWikiBrowser && (
        <div className="space-y-2.5 border-t border-[#E5E9F0] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={wikiQuery}
                onChange={(e) => setWikiQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleSearchWikimedia(wikiQuery, false)
                  }
                }}
                placeholder="Search Wikimedia Commons photos (English or Japanese)..."
                className="w-full rounded-lg border border-[#DCE2EC] bg-white py-1.5 pr-2.5 pl-8 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1E7A6E] focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={wikiLoading || wikiQuery.trim().length < 2}
              onClick={() => void handleSearchWikimedia(wikiQuery, false)}
              className="shrink-0 rounded-lg bg-[#1E7A6E] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#176158] disabled:opacity-50"
            >
              {wikiLoading && wikiPhotos.length === 0 ? 'Searching...' : 'Search'}
            </button>
            {japaneseName?.trim() &&
              japaneseName.trim() !== wikiQuery.trim() && (
                <button
                  type="button"
                  disabled={wikiLoading}
                  onClick={() =>
                    void handleSearchWikimedia(japaneseName.trim(), false)
                  }
                  className="shrink-0 rounded-lg border border-[#DCE2EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1B365D] hover:bg-slate-50"
                  title="Search using the Japanese place name"
                >
                  {japaneseName.trim()}
                </button>
              )}
          </div>

          {wikiError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              {wikiError}
            </div>
          )}

          {wikiPhotos.length > 0 && (
            <>
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span>
                  <strong className="text-[#111827]">
                    {wikiPhotos.length}
                  </strong>{' '}
                  Wikimedia Commons photos — tap any to add (up to{' '}
                  {MAX_STOP_PHOTOS})
                </span>
              </div>

              <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                {wikiPhotos.map((photo) => {
                  const key = `wiki:${photo.pageId}`
                  const isBusy = busyPhotoKey === key
                  const selectedIdx = findSelectedIndexForKey(
                    key,
                    photo.thumbUrl,
                  )
                  const isChosen = selectedIdx >= 0
                  const disabledByLimit = !isChosen && atLimit
                  return (
                    <button
                      key={photo.pageId}
                      type="button"
                      disabled={busyPhotoKey !== null || disabledByLimit}
                      onClick={() => void handleToggleWikimediaPhoto(photo)}
                      className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                        isChosen
                          ? 'border-[#1E7A6E] ring-2 ring-[#1E7A6E]/35'
                          : disabledByLimit
                            ? 'cursor-not-allowed border-[#DCE2EC] opacity-45'
                            : 'border-[#DCE2EC] hover:border-[#1E7A6E]'
                      }`}
                    >
                      <img
                        src={photo.thumbUrl}
                        alt={photo.title}
                        loading="lazy"
                        className="aspect-[16/10] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="flex items-center justify-between gap-1 bg-white px-2 py-1 text-[10px] text-[#64748B]">
                        <span
                          className="truncate"
                          title={photo.authorName || photo.title}
                        >
                          {photo.authorName || 'Wikimedia Commons'}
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

              {wikiNextOffset !== null && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={wikiLoading}
                    onClick={() => void handleSearchWikimedia(undefined, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE2EC] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1B365D] transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    {wikiLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {wikiLoading
                        ? 'Loading more photos...'
                        : 'Load More Wikimedia Photos'}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Crawled Google Maps photo gallery (exact place only, up to 10 from Google Places API) */}
      {gmapPhotos.length > 0 && (
        <div className="space-y-2 border-t border-[#E5E9F0] pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>
              <strong className="text-[#111827]">{gmapPhotos.length}</strong>{' '}
              Google Maps photos{placeLabel ? ` for ${placeLabel}` : ''} — tap
              to add (up to {MAX_STOP_PHOTOS})
            </span>

            <a
              href={googleMapsPlaceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DCE2EC] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#1B365D] transition-colors hover:bg-slate-50"
              title="Google's Places API limits apps to 10 photos per place — open Google Maps to browse all photos and upload or paste any you like"
            >
              <span>More in Google Maps</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>

          <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
            {gmapPhotos.map((photo) => {
              const key = `gmap:${photo.name}`
              const isBusy = busyPhotoKey === key
              const selectedIdx = findSelectedIndexForKey(key, photo.photoUri)
              const isChosen = selectedIdx >= 0
              const disabledByLimit = !isChosen && atLimit
              const caption = photo.authorName || 'Google Maps'
              return (
                <button
                  key={photo.name}
                  type="button"
                  disabled={busyPhotoKey !== null || disabledByLimit}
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

      {pendingCropFiles && pendingCropFiles.length > 0 && (
        <ImageCropModal
          files={pendingCropFiles}
          title={`Crop ${entityLabel.charAt(0).toUpperCase()}${entityLabel.slice(1)} Photo`}
          confirmLabel="Crop & Add Photo"
          defaultAspect="free"
          maxWidth={1080}
          quality={0.82}
          onComplete={(croppedDataUrls) => {
            setPendingCropFiles(null)
            commitCroppedDataUrls(croppedDataUrls)
          }}
          onCancel={() => setPendingCropFiles(null)}
        />
      )}
    </div>
  )
}
