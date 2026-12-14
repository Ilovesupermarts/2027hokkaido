import {
  ClipboardPaste,
  ExternalLink,
  Eye,
  FileText,
  HardDrive,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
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
import { LockedFileTileError, LockedFileTileLoading } from '../../components/LockedFileError'
import { StopPhotoImg } from '../../components/StopPhotoImg'
import type { StopPhoto } from '../../types/itinerary'
import {
  bookingAttachmentToLightboxPhoto,
  getBookingAttachmentCoverUrl,
  getBookingAttachmentDriveViewUrl,
} from '../../utils/bookingAttachments'
import {
  dataUrlToBlob,
  uploadLockedBookingFile,
} from '../../utils/bookingFileLocking'
import { registerEncryptedAttachments } from '../../utils/encryptedFiles'
import {
  getCurrentFamilyKey,
  getCurrentFamilyLock,
  subscribeFamilyLockChange,
} from '../../utils/familyLock'
import {
  deleteGoogleDriveFile,
  extractGoogleDriveFileId,
  hasGoogleDriveConfig,
  normalizeGoogleDriveLinkToInlineUrl,
  subscribeGoogleDriveConfigChange,
} from '../../utils/googleDrive'
import {
  getBookingScreenshots,
  isLocalOnlyBookingAttachment,
  MAX_BOOKING_SCREENSHOTS,
  MAX_PDF_PAGES,
} from '../../utils/stopImages'
import { INPUT_CLS } from '../ui'
import { ImageCropModal } from './ImageCropModal'

interface BookingScreenshotUploaderProps {
  screenshots: StopPhoto[]
  bookingLabel: string
  onChange: (next: StopPhoto[]) => void
  onPdfFilesUploaded?: (
    uploaded: { file: File; attachment: StopPhoto }[],
    allScreenshots: StopPhoto[],
  ) => void
  onOpenPublishSettings?: () => void
  compact?: boolean
}

/** Rendered PDF page width (px) — wide enough to stay crisp when zoomed in. */
const PDF_PAGE_RENDER_WIDTH = 1800
const MAX_PDF_FILE_BYTES = 25 * 1024 * 1024

function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name.trim())
  )
}

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/')
}

export function BookingScreenshotUploader({
  screenshots,
  bookingLabel,
  onChange,
  onPdfFilesUploaded,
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
  const [driveLinkIsPdf, setDriveLinkIsPdf] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [pendingCropFiles, setPendingCropFiles] = useState<File[] | null>(null)
  const [lockState, setLockState] = useState(() => ({
    hasLock: Boolean(getCurrentFamilyLock()),
    key: getCurrentFamilyKey(),
  }))
  const familyKey = lockState.key
  const canUpload = driveConfigured && Boolean(familyKey)

  useEffect(() => {
    return subscribeGoogleDriveConfigChange(() => {
      setDriveConfigured(hasGoogleDriveConfig())
    })
  }, [])

  useEffect(() => {
    return subscribeFamilyLockChange(() => {
      setLockState({
        hasLock: Boolean(getCurrentFamilyLock()),
        key: getCurrentFamilyKey(),
      })
    })
  }, [])

  // Lets thumbnails of locked files decrypt (registered once per list change)
  useEffect(() => {
    registerEncryptedAttachments(normalized)
  }, [normalized])

  const requireFamilyKey = (): CryptoKey => {
    const key = getCurrentFamilyKey()
    if (!key) {
      throw new Error(
        lockState.hasLock
          ? 'Enter the family passcode in Publish & Sync → Family Passcode on this device first, so booking files can be locked before they upload.'
          : 'Set up a family passcode in Publish & Sync → Family Passcode first. Booking files are locked with it before they upload, so nobody else can open them.',
      )
    }
    return key
  }

  const uploadPdfFile = async (
    file: File,
    index: number,
    setProgress: (msg: string) => void,
  ): Promise<StopPhoto> => {
    if (file.size > MAX_PDF_FILE_BYTES) {
      throw new Error(
        `"${file.name}" is larger than 25 MB. Please upload a smaller PDF.`,
      )
    }
    const dataKey = requireFamilyKey()
    setProgress(`Reading ${file.name}...`)
    const { renderPdfFileToJpegPages } = await import('../../utils/pdfRender')
    const rendered = await renderPdfFileToJpegPages(file, {
      targetWidth: PDF_PAGE_RENDER_WIDTH,
      quality: 0.85,
      maxPages: MAX_PDF_PAGES,
      onProgress: (pageNumber, total) =>
        setProgress(`Rendering page ${pageNumber} of ${total}...`),
    })
    if (rendered.pages.length === 0) {
      throw new Error(`"${file.name}" has no pages to display.`)
    }

    void index
    setProgress('Locking & uploading PDF to Google Drive...')
    // Encrypted on this device; Drive only ever receives ciphertext
    const pdfUrl = await uploadLockedBookingFile(
      new Blob([file], { type: 'application/pdf' }),
      'application/pdf',
      dataKey,
    )

    const pageUrls: string[] = []
    for (let p = 0; p < rendered.pages.length; p += 1) {
      setProgress(
        `Locking & uploading page ${p + 1} of ${rendered.pages.length}...`,
      )
      pageUrls.push(
        await uploadLockedBookingFile(
          dataUrlToBlob(rendered.pages[p].dataUrl),
          'image/jpeg',
          dataKey,
        ),
      )
    }

    if (rendered.totalPages > rendered.pages.length) {
      setError(
        `"${file.name}" has ${rendered.totalPages} pages — only the first ${rendered.pages.length} are shown in the app. Tap "Drive" to open the full PDF.`,
      )
    }

    return {
      url: pdfUrl,
      alt: `${bookingLabel || 'Booking'} PDF`,
      kind: 'pdf',
      pdfPages: pageUrls,
      fileName: file.name.trim() || undefined,
      encrypted: true,
      mimeType: 'application/pdf',
    }
  }

  /** PDFs skip the cropper and upload straight to Google Drive. */
  const uploadPdfFiles = async (pdfFiles: File[]) => {
    if (pdfFiles.length === 0) return
    setUploading(true)
    setError(null)
    const added: StopPhoto[] = []
    const addedPairs: { file: File; attachment: StopPhoto }[] = []
    try {
      for (let i = 0; i < pdfFiles.length; i += 1) {
        const prefix =
          pdfFiles.length > 1 ? `PDF ${i + 1} of ${pdfFiles.length}: ` : ''
        const attachment = await uploadPdfFile(pdfFiles[i], i, (msg) =>
          setUploadProgress(`${prefix}${msg}`),
        )
        added.push(attachment)
        addedPairs.push({ file: pdfFiles[i], attachment })
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not upload PDF to Google Drive.',
      )
    } finally {
      // Keep anything that finished uploading even if a later file failed
      if (added.length > 0) {
        const nextList = getBookingScreenshots(
          [...normalized, ...added],
          bookingLabel,
        )
        onChange(nextList)
        onPdfFilesUploaded?.(addedPairs, nextList)
      }
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const uploadCroppedDataUrls = async (dataUrls: string[]) => {
    if (dataUrls.length === 0) return
    setUploading(true)
    setError(null)
    const added: StopPhoto[] = []
    try {
      const dataKey = requireFamilyKey()
      for (let i = 0; i < dataUrls.length; i += 1) {
        const dataUrl = dataUrls[i]
        setUploadProgress(
          dataUrls.length > 1
            ? `Locking & uploading ${i + 1} of ${dataUrls.length}...`
            : 'Locking & uploading to Google Drive...',
        )
        const blob = dataUrlToBlob(dataUrl)
        const mimeType = blob.type || 'image/jpeg'
        const url = await uploadLockedBookingFile(blob, mimeType, dataKey)
        added.push({
          url,
          alt: `${bookingLabel || 'Booking'} screenshot`,
          encrypted: true,
          mimeType,
        })
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not upload to Google Drive.',
      )
    } finally {
      // Keep anything that finished uploading even if a later file failed
      if (added.length > 0) {
        onChange(getBookingScreenshots([...normalized, ...added], bookingLabel))
      }
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => isImageFile(f) || isPdfFile(f),
    )
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    if (files.length === 0) {
      setError('Please choose an image (PNG, JPG, WebP) or a PDF file.')
      return
    }
    if (remaining <= 0) {
      setError(
        `Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots or PDFs per booking.`,
      )
      return
    }
    if (!getCurrentFamilyKey()) {
      setError(
        lockState.hasLock
          ? 'Enter the family passcode in Publish & Sync → Family Passcode on this device first, so booking files are locked before they upload.'
          : 'Set up a family passcode first (Publish & Sync → Family Passcode). Booking files are locked with it on this device before they upload, so only your family can open them.',
      )
      return
    }
    if (!hasGoogleDriveConfig()) {
      setError(
        'Connect your Google Drive in Publish & Sync first so booking screenshots and PDFs upload privately to your Drive instead of GitHub — or tap "Drive Link" to paste an existing Google Drive share link.',
      )
      return
    }
    setError(null)
    const accepted = files.slice(0, remaining)
    const pdfFiles = accepted.filter((f) => isPdfFile(f))
    const imageFiles = accepted.filter((f) => !isPdfFile(f))
    // Upload PDFs first, then open the cropper for images, so the two never
    // race to save the screenshot list.
    if (pdfFiles.length > 0) {
      await uploadPdfFiles(pdfFiles)
    }
    if (imageFiles.length > 0) {
      setPendingCropFiles(imageFiles)
    }
  }

  const handlePasteFromClipboard = async () => {
    if (remaining <= 0) {
      setError(
        `Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots or PDFs per booking.`,
      )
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
      setError(
        `Maximum ${MAX_BOOKING_SCREENSHOTS} screenshots or PDFs per booking.`,
      )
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
          driveLinkIsPdf
            ? {
                url: parsed.inlineUrl,
                alt: `${bookingLabel || 'Booking'} PDF`,
                kind: 'pdf' as const,
              }
            : {
                url: parsed.inlineUrl,
                alt: `${bookingLabel || 'Booking'} screenshot`,
              },
        ],
        bookingLabel,
      ),
    )
    setDriveLinkDraft('')
    setDriveLinkIsPdf(false)
    setShowDriveLinkInput(false)
  }

  const [notice, setNotice] = useState<string | null>(null)

  const handleRemove = async (index: number) => {
    const shot = normalized[index]
    if (!shot) return
    const label = shot.kind === 'pdf' ? shot.fileName || 'this PDF' : 'this screenshot'
    const ok = window.confirm(
      `Delete ${label}?\n\nIt will be removed from this booking and deleted from your Google Drive. Tap "Update Main Site & Publish" afterwards so family phones stop showing it.`,
    )
    if (!ok) return
    onChange(normalized.filter((_, i) => i !== index))
    setError(null)
    // Also delete the file (and any PDF page images) from Google Drive
    const fileIds = [shot.url, ...(shot.pdfPages ?? [])]
      .map((u) => extractGoogleDriveFileId(u))
      .filter((id): id is string => Boolean(id))
    if (fileIds.length === 0 || !hasGoogleDriveConfig()) {
      setNotice('Deleted from this booking. Publish to update the family site.')
      return
    }
    setNotice('Deleting from Google Drive…')
    const results = await Promise.all(fileIds.map((id) => deleteGoogleDriveFile(id)))
    setNotice(
      results.every(Boolean)
        ? 'Deleted from this booking and from Google Drive. Publish to update the family site.'
        : 'Removed from this booking. Some copies could not be deleted from Google Drive (they are scrambled, so nobody can read them). Publish to update the family site.',
    )
  }

  const hasLocalOnlyScreenshot = normalized.some((s) =>
    isLocalOnlyBookingAttachment(s),
  )
  const unlockedCount = normalized.filter(
    (s) => s.encrypted !== true && !isLocalOnlyBookingAttachment(s),
  ).length

  const lightboxPhotos: LightboxPhoto[] = normalized.map((shot, idx) =>
    bookingAttachmentToLightboxPhoto(
      shot,
      `${bookingLabel || 'Booking'} ${shot.kind === 'pdf' ? 'PDF' : 'screenshot'} ${idx + 1}`,
    ),
  )

  return (
    <div
      className={`rounded-xl border transition-colors ${
        isDragging
          ? 'border-[#1E7A6E] bg-[#1E7A6E]/5'
          : 'border-[#DCE2EC] bg-[#F8FAFC]'
      } ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}
      onDragOver={(e) => {
        e.preventDefault()
        if (remaining > 0 && canUpload) setIsDragging(true)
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
            <span>Booking Screenshots &amp; PDFs</span>
            <span className="rounded-md bg-white px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#64748B] ring-1 ring-[#E2E8F0]">
              {normalized.length}/{MAX_BOOKING_SCREENSHOTS}
            </span>
            {canUpload && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>Locked · Google Drive</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Images or PDFs are locked (encrypted) on this device with the
            family passcode, then stored in your Google Drive — never in
            GitHub. Family members see them on the main app after entering
            the passcode once.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canUpload ? (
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
                      ? 'Lock & Upload'
                      : 'Add Screenshot / PDF'}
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
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#1B365D] px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#142947]"
              >
                {familyKey ? (
                  <HardDrive className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>
                  {!familyKey
                    ? lockState.hasLock
                      ? 'Enter Family Passcode'
                      : 'Set Family Passcode'
                    : 'Connect Google Drive'}
                </span>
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
        accept="image/*,application/pdf,.pdf"
        multiple
        onChange={(e) => {
          if (e.target.files?.length) {
            void processFiles(e.target.files)
          }
        }}
        className="hidden"
        aria-label={`Upload booking screenshot or PDF for ${bookingLabel || 'booking'}`}
      />

      {!familyKey && (
        <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
          <strong>
            {lockState.hasLock
              ? 'Booking files are locked on this device.'
              : 'Family passcode needed.'}
          </strong>{' '}
          {lockState.hasLock
            ? 'Enter the family passcode in Publish & Sync → Family Passcode to add or view booking files here.'
            : 'Set one up in Publish & Sync → Family Passcode. Every booking file is locked with it on this device before uploading, so nobody outside the family can open it — even with the link.'}
        </div>
      )}

      {unlockedCount > 0 && lockState.hasLock && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
          {unlockedCount === 1 ? '1 file below is' : `${unlockedCount} files below are`}{' '}
          not locked yet. Tap <strong>Lock existing booking files</strong> in
          Publish &amp; Sync → Family Passcode before publishing.
        </p>
      )}

      {/* Setup prompt when Google Drive OAuth is not configured yet */}
      {familyKey && !driveConfigured && (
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
          <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#334155]">
            <input
              type="checkbox"
              checked={driveLinkIsPdf}
              onChange={(e) => setDriveLinkIsPdf(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-[#1E7A6E]"
            />
            <span>This link is a PDF document</span>
          </label>
          {driveLinkIsPdf && (
            <p className="mt-1 text-[10.5px] text-[#64748B]">
              Linked PDFs open in Google Drive&apos;s built-in viewer. For the
              app&apos;s own zoomable page viewer, upload the PDF file instead.
            </p>
          )}
          <p className="mt-1.5 text-[10.5px] text-[#64748B]">
            Make sure the file&apos;s Google Drive sharing is set to{' '}
            <strong>Anyone with the link (Viewer)</strong> so it loads inline
            for your travel group.
          </p>
        </div>
      )}

      {hasLocalOnlyScreenshot && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
          One or more screenshots or PDFs below are stored locally only. Remove and
          re-upload them through Google Drive before publishing to GitHub so
          they stay out of your public repo.
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900"
        >
          {notice}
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
            const driveViewUrl = getBookingAttachmentDriveViewUrl(shot)
            const isPdf = shot.kind === 'pdf'
            const pdfPageCount = shot.pdfPages?.length ?? 0
            const isLocked = shot.encrypted === true
            return (
              <div
                key={`${shot.url.slice(0, 48)}-${idx}`}
                className="group relative overflow-hidden rounded-xl border border-[#DCE2EC] bg-white shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="relative flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden bg-slate-100 text-left focus:outline-none"
                  title={isPdf ? 'Tap to view PDF' : 'Tap to view full screenshot'}
                >
                  <div className="pointer-events-none flex flex-col items-center gap-1 px-3 text-center text-[10.5px] font-medium text-[#64748B]">
                    {isPdf ? (
                      <FileText className="h-5 w-5 text-[#b3261e]" />
                    ) : (
                      <HardDrive className="h-4 w-4 text-[#94A3B8]" />
                    )}
                    <span>
                      {isPdf
                        ? shot.fileName || 'PDF document'
                        : isLocked
                          ? 'Locked file — add the Drive viewer key to preview'
                          : driveViewUrl
                            ? 'Preview unavailable — check Drive sharing'
                            : 'Preview unavailable'}
                    </span>
                  </div>
                  <StopPhotoImg
                    rawUrl={getBookingAttachmentCoverUrl(shot)}
                    alt={shot.alt || `${isPdf ? 'PDF' : 'Screenshot'} ${idx + 1}`}
                    loading="lazy"
                    className={`absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${
                      isPdf ? 'object-top' : ''
                    }`}
                    renderError={(message) => <LockedFileTileError message={message} />}
                  loadingFallback={<LockedFileTileLoading />}
                  />
                  <span className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex items-center gap-1">
                    <span className="rounded-md bg-black/65 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-white">
                      #{idx + 1}
                    </span>
                    {isPdf && (
                      <span className="rounded-md bg-[#b3261e]/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        PDF{pdfPageCount > 0 ? ` · ${pdfPageCount}p` : ' · link'}
                      </span>
                    )}
                    {isLocked ? (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-700/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <Lock className="h-2.5 w-2.5" />
                        Locked
                      </span>
                    ) : (
                      <span className="rounded-md bg-amber-600/95 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Not locked
                      </span>
                    )}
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
                  onClick={() => void handleRemove(idx)}
                  disabled={uploading}
                  aria-label={`Delete ${isPdf ? 'PDF' : 'screenshot'} ${idx + 1}`}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 border-t border-[#E5E9F0] bg-white text-xs font-bold text-red-700 transition-colors hover:bg-red-50 active:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete</span>
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        !compact &&
        canUpload && (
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
                : 'Tap to lock & upload screenshots or PDFs'}
            </span>
            <span className="text-[11px] text-[#64748B]">
              PNG, JPG, WebP, or PDF · Encrypted on this device with the
              family passcode · Drive only stores scrambled data · Never in
              GitHub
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
