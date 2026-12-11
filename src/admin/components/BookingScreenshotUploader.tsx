import {
  ClipboardPaste,
  Eye,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'
import {
  PhotoLightbox,
  type LightboxPhoto,
} from '../../components/PhotoLightbox'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import type { StopPhoto } from '../../types/itinerary'
import {
  compressFileToJpegDataUrl,
  getBookingScreenshots,
  MAX_BOOKING_SCREENSHOTS,
} from '../../utils/stopImages'

interface BookingScreenshotUploaderProps {
  screenshots: StopPhoto[]
  bookingLabel: string
  onChange: (next: StopPhoto[]) => void
  compact?: boolean
}

export function BookingScreenshotUploader({
  screenshots,
  bookingLabel,
  onChange,
  compact = false,
}: BookingScreenshotUploaderProps) {
  const normalized = getBookingScreenshots(screenshots, bookingLabel)
  const remaining = Math.max(0, MAX_BOOKING_SCREENSHOTS - normalized.length)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (files.length === 0) {
      setError('Please choose an image file (PNG, JPG, or WebP).')
      return
    }
    if (remaining <= 0) {
      setError(`Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots per booking.`)
      return
    }

    setUploading(true)
    setError(null)
    try {
      const toProcess = files.slice(0, remaining)
      const added: StopPhoto[] = []
      for (const file of toProcess) {
        const dataUrl = await compressFileToJpegDataUrl(file, {
          maxWidth: 1400,
          quality: 0.86,
        })
        added.push({
          url: dataUrl,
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
          : 'Could not read that screenshot. Try another PNG or JPG image.',
      )
    } finally {
      setUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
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
          'Clipboard paste is not supported in this browser. Tap "Upload Booking Screenshot" instead.',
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
          'No image found in clipboard. Copy a screenshot first, or tap "Upload Booking Screenshot".',
        )
        return
      }
      await processFiles(imageFiles)
    } catch {
      setError(
        'Could not access clipboard. Tap "Upload Booking Screenshot" to pick your image directly.',
      )
    } finally {
      setPasting(false)
    }
  }

  const handleRemove = (index: number) => {
    const next = normalized.filter((_, i) => i !== index)
    onChange(next)
  }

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
        if (remaining > 0) setIsDragging(true)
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
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
            <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[#1E7A6E]" />
            <span>Booking Screenshot{normalized.length > 1 ? 's' : ''}</span>
            <span className="rounded-md bg-white px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#64748B] ring-1 ring-[#E2E8F0]">
              {normalized.length}/{MAX_BOOKING_SCREENSHOTS}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Upload confirmation or ticket screenshots so everyone can view them
            on the main app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
                ? 'Uploading...'
                : normalized.length === 0
                  ? 'Upload Booking Screenshot'
                  : 'Add Screenshot'}
            </span>
          </button>

          {remaining > 0 && (
            <button
              type="button"
              disabled={uploading || pasting}
              onClick={() => void handlePasteFromClipboard()}
              title="Paste a screenshot copied to your clipboard"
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

      {error && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
          {error}
        </p>
      )}

      {/* Uploaded Screenshots Preview Grid */}
      {normalized.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {normalized.map((shot, idx) => (
            <div
              key={`${shot.url.slice(0, 48)}-${idx}`}
              className="group relative overflow-hidden rounded-xl border border-[#DCE2EC] bg-white shadow-2xs"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="relative block w-full cursor-pointer overflow-hidden bg-slate-100 text-left focus:outline-none"
                title="Tap to view full screenshot"
              >
                <StopPhotoImg
                  rawUrl={shot.url}
                  alt={shot.alt || `Screenshot ${idx + 1}`}
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                />
                <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-md bg-black/65 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-white">
                  #{idx + 1}
                </span>
                <span className="pointer-events-none absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <Eye className="h-3 w-3" />
                  <span>View</span>
                </span>
              </button>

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
          ))}
        </div>
      ) : (
        !compact && (
          <button
            type="button"
            disabled={uploading || pasting}
            onClick={() => fileInputRef.current?.click()}
            className="mt-3 flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-white/80 px-4 py-5 text-center transition-colors hover:border-[#1E7A6E] hover:bg-white"
          >
            <Upload className="h-5 w-5 text-[#1E7A6E]" />
            <span className="text-xs font-bold text-[#111827]">
              Tap to choose screenshot(s) or drop image here
            </span>
            <span className="text-[11px] text-[#64748B]">
              PNG, JPG, or WebP · Confirmation emails, QR codes, or ticket
              vouchers
            </span>
          </button>
        )
      )}

      {lightboxIndex !== null && lightboxPhotos.length > 0 && (
        <PhotoLightbox
          photos={lightboxPhotos}
          initialIndex={lightboxIndex}
          title={bookingLabel || 'Booking Screenshot'}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </div>
  )
}
