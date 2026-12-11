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
  return {
    rawUrl: shot.url,
    alt,
    document: {
      fileId: driveId ?? undefined,
      pages: shot.pdfPages ?? [],
      embedUrl: driveId ? buildGoogleDrivePreviewUrl(driveId) : undefined,
      viewUrl: driveId ? buildGoogleDriveViewUrl(driveId) : undefined,
      fileName: shot.fileName,
    },
  }
}
