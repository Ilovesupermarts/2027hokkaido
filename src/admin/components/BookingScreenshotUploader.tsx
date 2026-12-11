import {
  ClipboardPaste,
  ExternalLink,
  Eye,
  HardDrive,
  ImagePlus,
  Link2,
  Loader2,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  PhotoLightbox,
  type LightboxPhoto,
} from '../../components/PhotoLightbox'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import type { StopPhoto } from '../../types/itinerary'
import {
  buildGoogleDriveViewUrl,
  extractGoogleDriveFileId,
  hasGoogleDriveConfig,
  normalizeGoogleDriveLinkToInlineUrl,
  subscribeGoogleDriveConfigChange,
  uploadImageToGoogleDrive,
} from '../../utils/googleDrive'
import {
  getBookingScreenshots,
  isDataImageUri,
  MAX_BOOKING_SCREENSHOTS,
  registerStopPhotoPreview,
  sanitizeStopPhotoFilename,
} from '../../utils/stopImages'
import { INPUT_CLS } from '../ui'
import { ImageCropModal } from './ImageCropModal'

interface BookingScreenshotUploaderProps {
  screenshots: StopPhoto[]
  bookingLabel: string
  onChange: (next: StopPhoto[]) => void
  onOpenPublishSettings?: () => void
  compact?: boolean
}

function buildTimestampedScreenshotFilename(
  bookingLabel: string,
  index: number,
): string {
  return sanitizeStopPhotoFilename(
    `booking-${Date.now()}`,
    bookingLabel || 'screenshot',
    index,
  )
}

export function BookingScreenshotUploader({
  screenshots,
  bookingLabel,
  onChange,
  onOpenPublishSettings,
  compact = false,
}: BookingScreenshotUploaderProps) {
  const normalized = getBookingScreenshots(screenshots, bookingLabel)
  const remaining = Math.max(0, MAX_BOOKING_SCREENSHOTS - normalized.length)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [driveConfigured, setDriveConfigured] = useState(() =>
    hasGoogleDriveConfig(),
  )
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)
  const [pasting, setPasting] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [showDriveLinkInput, setShowDriveLinkInput] = useState(false)
  const [driveLinkDraft, setDriveLinkDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [pendingCropFiles, setPendingCropFiles] = useState<File[] | null>(null)

  useEffect(() => {
    return subscribeGoogleDriveConfigChange(() => {
      setDriveConfigured(hasGoogleDriveConfig())
    })
  }, [])

  const uploadCroppedDataUrls = async (dataUrls: string[]) => {
    if (dataUrls.length === 0) return
    setUploading(true)
    setError(null)
    try {
      const added: StopPhoto[] = []
      for (let i = 0; i < dataUrls.length; i += 1) {
        const dataUrl = dataUrls[i]
        setUploadProgress(
          dataUrls.length > 1
            ? `Uploading ${i + 1} of ${dataUrls.length} to Google Drive...`
            : 'Uploading to Google Drive...',
        )
        const filename = buildTimestampedScreenshotFilename(
          bookingLabel,
          normalized.length + i,
        )
        const uploaded = await uploadImageToGoogleDrive({
          dataUrl,
          filename,
        })
        registerStopPhotoPreview(uploaded.inlineUrl, dataUrl)
        added.push({
          url: uploaded.inlineUrl,
          alt: `${bookingLabel || 'Booking'} screenshot`,
        })
      }
      if (added.length > 0) {
        onChange(getBookingScreenshots([...normalized, ...added], bookingLabel))
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload screenshot to Google Drive.',
      )
    } finally {
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const processFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    if (files.length === 0) {
      setError('Please choose an image file (PNG, JPG, or WebP).')
      return
    }
    if (remaining <= 0) {
      setError(`Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots per booking.`)
      return
    }
    if (!hasGoogleDriveConfig()) {
      setError(
        'Connect your Google Drive in Publish & Sync first so booking screenshots upload privately to your Drive instead of GitHub — or tap "Drive Link" to paste an existing Google Drive share link.',
      )
      return
    }
    setError(null)
    setPendingCropFiles(files.slice(0, remaining))
  }

  const handlePasteFromClipboard = async () => {
    if (remaining <= 0) {
      setError(`Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots per booking.`)
      return
    }
    setPasting(true)
    setError(null)
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.read !== 'function'
      ) {
        setError(
          'Clipboard image paste is not supported in this browser. Tap "Upload to Google Drive" instead.',
        )
        return
      }
      const items = await navigator.clipboard.read()
      const imageFiles: File[] = []
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'))
        if (imageType) {
          const blob = await item.getType(imageType)
          imageFiles.push(
            new File([blob], `screenshot.${imageType.split('/')[1] || 'png'}`, {
              type: imageType,
            }),
          )
        }
      }
      if (imageFiles.length === 0) {
        setError(
          'No image found in clipboard. Copy a screenshot first, or tap "Upload to Google Drive".',
        )
        return
      }
      await processFiles(imageFiles)
    } catch {
      setError(
        'Could not access clipboard. Tap "Upload to Google Drive" to pick your image directly.',
      )
    } finally {
      setPasting(false)
    }
  }

  const handleAddDriveLink = () => {
    const raw = driveLinkDraft.trim()
    if (!raw) return
    if (remaining <= 0) {
      setError(`Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots per booking.`)
      return
    }
    const parsed = normalizeGoogleDriveLinkToInlineUrl(raw)
    if (!parsed) {
      setError(
        'That does not look like a Google Drive file link. Copy the share link from Google Drive (e.g. https://drive.google.com/file/d/.../view) and make sure access is set to "Anyone with the link".',
      )
      return
    }
    setError(null)
    onChange(
      getBookingScreenshots(
        [
          ...normalized,
          {
            url: parsed.inlineUrl,
            alt: `${bookingLabel || 'Booking'} screenshot`,
          },
        ],
        bookingLabel,
      ),
    )
    setDriveLinkDraft('')
    setShowDriveLinkInput(false)
  }

  const handleRemove = (index: number) => {
    const next = normalized.filter((_, i) => i !== index)
    onChange(next)
  }

  const hasLocalOnlyScreenshot = normalized.some((s) => isDataImageUri(s.url))

  const lightboxPhotos: LightboxPhoto[] = normalized.map((shot, idx) => ({
    rawUrl: shot.url,
    alt: shot.alt?.trim() || `${bookingLabel || 'Booking'} screenshot ${idx + 1}`,
  }))

  return (
    <div
      className={`rounded-xl border transition-colors ${
        isDragging
          ? 'border-[#1E7A6E] bg-[#1E7A6E]/5'
          : 'border-[#DCE2EC] bg-[#F8FAFC]'
      } ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}
      onDragOver={(e) => {
        e.preventDefault()
        if (remaining > 0 && driveConfigured) setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setIsDragging(false)
        if (e.dataTransfer.files?.length) {
          void processFiles(e.dataTransfer.files)
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#111827]">
            <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[#1E7A6E]" />
            <span>Booking Screenshot{normalized.length > 1 ? 's' : ''}</span>
            <span className="rounded-md bg-white px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#64748B] ring-1 ring-[#E2E8F0]">
              {normalized.length}/{MAX_BOOKING_SCREENSHOTS}
            </span>
            {driveConfigured && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>Google Drive · Unlisted</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Stored in your Google Drive (unlisted, never uploaded to GitHub) and
            viewable full-screen on the main app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {driveConfigured ? (
            <>
              <button
                type="button"
                disabled={uploading || pasting || remaining <= 0}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1E7A6E] px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#176158] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>
                  {uploading
                    ? uploadProgress || 'Uploading...'
                    : normalized.length === 0
                      ? 'Upload to Google Drive'
                      : 'Add Screenshot'}
                </span>
              </button>

              {remaining > 0 && (
                <button
                  type="button"
                  disabled={uploading || pasting}
                  onClick={() => void handlePasteFromClipboard()}
                  title="Paste a screenshot copied to your clipboard and upload to Google Drive"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCE2EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  {pasting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ClipboardPaste className="h-3.5 w-3.5 text-[#475569]" />
                  )}
                  <span>Paste</span>
                </button>
              )}
            </>
          ) : (
            onOpenPublishSettings && (
              <button
                type="button"
                onClick={onOpenPublishSettings}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1B365D] px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#142947]"
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>Connect Google Drive</span>
              </button>
            )
          )}

          {remaining > 0 && (
            <button
              type="button"
              disabled={uploading || pasting}
              onClick={() => {
                setShowDriveLinkInput((v) => !v)
                setError(null)
              }}
              title="Paste an existing Google Drive share link"
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCE2EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Link2 className="h-3.5 w-3.5 text-[#475569]" />
              <span>Drive Link</span>
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          if (e.target.files?.length) {
            void processFiles(e.target.files)
          }
        }}
        className="hidden"
        aria-label={`Upload booking screenshot for ${bookingLabel || 'booking'}`}
      />

      {/* Setup prompt when Google Drive OAuth is not configured yet */}
      {!driveConfigured && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-2 text-[11px] text-amber-950">
          <div className="min-w-0 flex-1 leading-relaxed">
            <strong>Private upload via your Google Drive:</strong> Set up your
            Google Drive Client ID in <strong>Publish &amp; Sync</strong> once
            to enable 1-tap uploads (unlisted, never committed to GitHub), or
            tap <strong>Drive Link</strong> to paste a Google Drive share link
            directly.
          </div>
          {onOpenPublishSettings && (
            <button
              type="button"
              onClick={onOpenPublishSettings}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-900"
            >
              <Settings className="h-3 w-3" />
              <span>Open Publish &amp; Sync</span>
            </button>
          )}
        </div>
      )}

      {/* Optional Paste Google Drive Share Link Input */}
      {showDriveLinkInput && remaining > 0 && (
        <div className="mt-2.5 rounded-xl border border-[#DCE2EC] bg-white p-2.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="url"
              value={driveLinkDraft}
              onChange={(e) => setDriveLinkDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddDriveLink()
                }
              }}
              placeholder="Paste Google Drive link (e.g. https://drive.google.com/file/d/.../view)"
              className={`${INPUT_CLS} flex-1`}
            />
            <button
              type="button"
              onClick={handleAddDriveLink}
              disabled={!driveLinkDraft.trim()}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#1E7A6E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#176158] disabled:opacity-50"
            >
              Add Link
            </button>
          </div>
          <p className="mt-1.5 text-[10.5px] text-[#64748B]">
            Make sure the file&apos;s Google Drive sharing is set to{' '}
            <strong>Anyone with the link (Viewer)</strong> so it loads inline
            for your travel group.
          </p>
        </div>
      )}

      {hasLocalOnlyScreenshot && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
          One or more screenshots below are stored locally only. Remove and
          re-upload them through Google Drive before publishing to GitHub so
          they stay out of your public repo.
        </p>
      )}

      {error && (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
          {error}
        </p>
      )}

      {/* Uploaded Screenshots Preview Grid */}
      {normalized.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {normalized.map((shot, idx) => {
            const driveId = extractGoogleDriveFileId(shot.url)
            const driveViewUrl = driveId
              ? buildGoogleDriveViewUrl(driveId)
              : null
            return (
              <div
                key={`${shot.url.slice(0, 48)}-${idx}`}
                className="group relative overflow-hidden rounded-xl border border-[#DCE2EC] bg-white shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="relative flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden bg-slate-100 text-left focus:outline-none"
                  title="Tap to view full screenshot"
                >
                  <div className="pointer-events-none flex flex-col items-center gap-1 px-3 text-center text-[10.5px] font-medium text-[#64748B]">
                    <HardDrive className="h-4 w-4 text-[#94A3B8]" />
                    <span>
                      {driveViewUrl
                        ? 'Preview unavailable — check Drive sharing'
                        : 'Preview unavailable'}
                    </span>
                  </div>
                  <StopPhotoImg
                    rawUrl={shot.url}
                    alt={shot.alt || `Screenshot ${idx + 1}`}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                  <span className="pointer-events-none absolute top-1.5 left-1.5 z-10 rounded-md bg-black/65 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-white">
                    #{idx + 1}
                  </span>
                  <span className="pointer-events-none absolute right-1.5 bottom-1.5 z-10 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    <Eye className="h-3 w-3" />
                    <span>View</span>
                  </span>
                </button>

                {driveViewUrl && (
                  <a
                    href={driveViewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open original file in Google Drive"
                    className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#1B365D] shadow-xs ring-1 ring-black/10 hover:bg-white"
                  >
                    <span>Drive</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  aria-label={`Remove screenshot ${idx + 1}`}
                  title="Remove screenshot"
                  className="absolute top-1.5 right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white/95 text-red-600 shadow-sm ring-1 ring-black/10 transition-colors hover:bg-red-600 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        !compact &&
        driveConfigured && (
          <button
            type="button"
            disabled={uploading || pasting}
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-white/80 px-4 py-5 text-center transition-colors hover:border-[#1E7A6E] hover:bg-white"
          >
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#1E7A6E]" />
            ) : (
              <Upload className="h-5 w-5 text-[#1E7A6E]" />
            )}
            <span className="text-xs font-bold text-[#111827]">
              {uploading
                ? uploadProgress || 'Uploading to Google Drive...'
                : 'Tap to upload screenshot(s) to your Google Drive'}
            </span>
            <span className="text-[11px] text-[#64748B]">
              PNG, JPG, or WebP · Saved as Unlisted (&ldquo;Anyone with the
              link&rdquo;) · Never stored in GitHub
            </span>
          </button>
        )
      )}

      {pendingCropFiles && pendingCropFiles.length > 0 && (
        <ImageCropModal
          files={pendingCropFiles}
          title="Crop Booking Screenshot"
          confirmLabel="Crop & Upload"
          defaultAspect="free"
          maxWidth={1600}
          quality={0.88}
          onComplete={(croppedDataUrls) => {
            setPendingCropFiles(null)
            void uploadCroppedDataUrls(croppedDataUrls)
          }}
          onCancel={() => setPendingCropFiles(null)}
        />
      )}

      {lightboxIndex !== null && lightboxPhotos.length > 0 && (
        <PhotoLightbox
          photos={lightboxPhotos}
          initialIndex={lightboxIndex}
          title={bookingLabel || 'Booking Screenshot'}
          variant="maximized"
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  )
}
