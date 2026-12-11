import type { LightboxPhoto } from '../components/PhotoLightbox'
import type { StopPhoto } from '../types/itinerary'
import {
  buildGoogleDrivePreviewUrl,
  buildGoogleDriveViewUrl,
  extractGoogleDriveFileId,
} from './googleDrive'

/**
 * Image URL to show as the tile/cover for a booking attachment: the first rendered
 * page for PDFs (always an image), otherwise the screenshot itself.
 */
export function getBookingAttachmentCoverUrl(shot: StopPhoto): string {
  if (shot.kind === 'pdf' && shot.pdfPages && shot.pdfPages.length > 0) {
    return shot.pdfPages[0]
  }
  return shot.url
}

/**
 * Converts a booking screenshot / PDF attachment into a `PhotoLightbox` item.
 * PDFs open in the zoomable multi-page document viewer; PDFs pasted as a bare
 * Google Drive link (no rendered pages) fall back to Drive's embedded viewer.
 */
export function bookingAttachmentToLightboxPhoto(
  shot: StopPhoto,
  fallbackAlt: string,
): LightboxPhoto {
  const alt = shot.alt?.trim() || fallbackAlt
  if (shot.kind !== 'pdf') {
    return { rawUrl: shot.url, alt }
  }
  const driveId = extractGoogleDriveFileId(shot.url)
  // Locked files are ciphertext in Drive: never offer Drive's own viewer/link
  const offerDrive = Boolean(driveId) && shot.encrypted !== true
  return {
    rawUrl: shot.url,
    alt,
    document: {
      fileId: driveId ?? undefined,
      pages: shot.pdfPages ?? [],
      embedUrl: offerDrive ? buildGoogleDrivePreviewUrl(driveId!) : undefined,
      viewUrl: offerDrive ? buildGoogleDriveViewUrl(driveId!) : undefined,
      fileName: shot.fileName,
    },
  }
}

/** "Open in Google Drive" link for an attachment, or null for locked (encrypted) files. */
export function getBookingAttachmentDriveViewUrl(shot: StopPhoto): string | null {
  if (shot.encrypted === true) return null
  const driveId = extractGoogleDriveFileId(shot.url)
  return driveId ? buildGoogleDriveViewUrl(driveId) : null
}
