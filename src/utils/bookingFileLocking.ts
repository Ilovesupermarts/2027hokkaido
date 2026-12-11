/**
 * Admin Studio: uploading and (re)locking booking files.
 *
 * - `uploadLockedBookingFile` encrypts a file on this device and uploads the
 *   ciphertext to Google Drive as an opaque `application/octet-stream` blob.
 * - `lockAllBookingFiles` migrates existing plaintext attachments: download →
 *   encrypt → re-upload → swap the reference. The caller then revokes the old
 *   files' public links (`revokeOldBookingFiles`).
 * - `relockAllBookingFiles` ("full re-lock") decrypts every locked file with
 *   the old trip key and re-encrypts it with a new one.
 */

import type { ItineraryBundle, StopPhoto } from '../types/itinerary'
import { listBookingAttachments, mapBookingAttachments } from './bookingSecrets'
import { primeDecryptedFile } from './encryptedFiles'
import { decryptFileBytes, encryptFileBytes } from './familyLock'
import {
  downloadGoogleDriveFile,
  extractGoogleDriveFileId,
  revokeGoogleDriveFilePublicAccess,
  uploadFileToGoogleDrive,
} from './googleDrive'
import { registerLocalPdfFile } from './pdfSource'
import { isUnencryptedBookingAttachment } from './stopImages'

function randomName(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Encrypts `plain` with the trip data key and uploads the ciphertext to Drive.
 * Drive only sees a neutral file name and opaque bytes. Returns the stored URL.
 */
export async function uploadLockedBookingFile(
  plain: Blob,
  mimeType: string,
  dataKey: CryptoKey,
): Promise<string> {
  const ciphertext = await encryptFileBytes(dataKey, await plain.arrayBuffer())
  const uploaded = await uploadFileToGoogleDrive({
    blob: new Blob([ciphertext], { type: 'application/octet-stream' }),
    filename: `hokkaido2027-locked-${Date.now()}-${randomName()}.bin`,
  })
  const url = uploaded.viewUrl
  // Instant local preview (plaintext stays in this tab's memory only)
  primeDecryptedFile(url, plain, mimeType)
  if (mimeType === 'application/pdf') {
    registerLocalPdfFile(uploaded.fileId, new Blob([plain], { type: mimeType }))
  }
  return url
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/i.exec(dataUrl.trim())
  if (!match) throw new Error('Invalid image data.')
  const binary = atob(match[2].replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: match[1] })
}

function sniffMime(bytes: ArrayBuffer, fallback: string): string {
  const b = new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength))
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf'
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return 'image/webp'
  return fallback
}

interface SourceFile {
  blob: Blob
  mimeType: string
  /** Drive file to revoke afterwards (absent for local data URIs). */
  oldFileId?: string
}

async function readPlainSource(
  url: string,
  fallbackMime: string,
  viewerApiKey?: string,
): Promise<SourceFile> {
  if (/^data:/i.test(url.trim())) {
    const blob = dataUrlToBlob(url)
    return { blob, mimeType: blob.type || fallbackMime }
  }
  const fileId = extractGoogleDriveFileId(url)
  if (!fileId) {
    throw new Error(`Not a Google Drive file: ${url.slice(0, 60)}`)
  }
  const { bytes, mimeType } = await downloadGoogleDriveFile(fileId, { viewerApiKey })
  const mime = sniffMime(
    bytes,
    mimeType && mimeType !== 'application/octet-stream' ? mimeType : fallbackMime,
  )
  return { blob: new Blob([bytes], { type: mime }), mimeType: mime, oldFileId: fileId }
}

async function readLockedSource(
  url: string,
  mimeType: string,
  oldKey: CryptoKey,
  viewerApiKey?: string,
): Promise<SourceFile> {
  const fileId = extractGoogleDriveFileId(url)
  if (!fileId) throw new Error(`Not a Google Drive file: ${url.slice(0, 60)}`)
  const { bytes } = await downloadGoogleDriveFile(fileId, { viewerApiKey })
  const plain = await decryptFileBytes(oldKey, bytes)
  return { blob: new Blob([plain], { type: mimeType }), mimeType, oldFileId: fileId }
}

export interface LockRunResult {
  bundle: ItineraryBundle
  /** Old attachment URL → new locked attachment (apply with `applyAttachmentReplacements`). */
  replacements: Map<string, StopPhoto>
  processed: number
  oldFileIds: string[]
  failures: { label: string; message: string }[]
}

async function transformAll(
  bundle: ItineraryBundle,
  shouldProcess: (shot: StopPhoto) => boolean,
  convert: (shot: StopPhoto, oldIds: string[]) => Promise<StopPhoto>,
  onProgress?: (done: number, total: number) => void,
): Promise<LockRunResult> {
  const targets = listBookingAttachments(bundle).filter(({ shot }) =>
    shouldProcess(shot),
  )
  const replacements = new Map<string, StopPhoto>()
  const oldFileIds: string[] = []
  const failures: { label: string; message: string }[] = []
  let done = 0
  onProgress?.(0, targets.length)
  for (const { label, shot } of targets) {
    try {
      const ids: string[] = []
      replacements.set(shot.url, await convert(shot, ids))
      oldFileIds.push(...ids)
    } catch (err) {
      failures.push({
        label,
        message: err instanceof Error ? err.message : String(err),
      })
    }
    done += 1
    onProgress?.(done, targets.length)
  }
  return {
    bundle: applyAttachmentReplacements(bundle, replacements),
    replacements,
    processed: replacements.size,
    oldFileIds,
    failures,
  }
}

/** Swaps attachments by URL (safe to apply to a draft that changed meanwhile). */
export function applyAttachmentReplacements(
  bundle: ItineraryBundle,
  replacements: Map<string, StopPhoto>,
): ItineraryBundle {
  if (replacements.size === 0) return bundle
  return mapBookingAttachments(bundle, (shots) =>
    shots.map((s) => replacements.get(s.url) ?? s),
  )
}

/** Migration: encrypts & re-uploads every not-yet-locked booking attachment. */
export function lockAllBookingFiles(
  bundle: ItineraryBundle,
  dataKey: CryptoKey,
  onProgress?: (done: number, total: number) => void,
): Promise<LockRunResult> {
  const viewerApiKey = bundle.pdfViewerApiKey
  return transformAll(
    bundle,
    (shot) => isUnencryptedBookingAttachment(shot),
    async (shot, oldIds) => {
      const isPdf = shot.kind === 'pdf'
      const main = await readPlainSource(
        shot.url,
        isPdf ? 'application/pdf' : 'image/jpeg',
        viewerApiKey,
      )
      const url = await uploadLockedBookingFile(main.blob, main.mimeType, dataKey)
      if (main.oldFileId) oldIds.push(main.oldFileId)
      const pages: string[] = []
      for (const page of shot.pdfPages ?? []) {
        const src = await readPlainSource(page, 'image/jpeg', viewerApiKey)
        pages.push(await uploadLockedBookingFile(src.blob, src.mimeType, dataKey))
        if (src.oldFileId) oldIds.push(src.oldFileId)
      }
      return {
        url,
        ...(shot.alt ? { alt: shot.alt } : {}),
        ...(isPdf ? { kind: 'pdf' as const } : {}),
        ...(pages.length > 0 ? { pdfPages: pages } : {}),
        ...(shot.fileName ? { fileName: shot.fileName } : {}),
        encrypted: true,
        mimeType: main.mimeType,
      }
    },
    onProgress,
  )
}

/** Full re-lock: re-encrypts every locked attachment with a new trip key. */
export function relockAllBookingFiles(
  bundle: ItineraryBundle,
  oldKey: CryptoKey,
  newKey: CryptoKey,
  onProgress?: (done: number, total: number) => void,
): Promise<LockRunResult> {
  const viewerApiKey = bundle.pdfViewerApiKey
  return transformAll(
    bundle,
    (shot) => shot.encrypted === true,
    async (shot, oldIds) => {
      const isPdf = shot.kind === 'pdf'
      const mime = shot.mimeType || (isPdf ? 'application/pdf' : 'image/jpeg')
      const main = await readLockedSource(shot.url, mime, oldKey, viewerApiKey)
      const url = await uploadLockedBookingFile(main.blob, mime, newKey)
      if (main.oldFileId) oldIds.push(main.oldFileId)
      const pages: string[] = []
      for (const page of shot.pdfPages ?? []) {
        const src = await readLockedSource(page, 'image/jpeg', oldKey, viewerApiKey)
        pages.push(await uploadLockedBookingFile(src.blob, 'image/jpeg', newKey))
        if (src.oldFileId) oldIds.push(src.oldFileId)
      }
      return { ...shot, url, ...(pages.length > 0 ? { pdfPages: pages } : {}) }
    },
    onProgress,
  )
}

/** Removes public access from (and trashes/deletes) the replaced Drive files. */
export async function revokeOldBookingFiles(
  fileIds: string[],
): Promise<{ secured: number; failed: { fileId: string; message: string }[] }> {
  let secured = 0
  const failed: { fileId: string; message: string }[] = []
  for (const fileId of [...new Set(fileIds)]) {
    try {
      const res = await revokeGoogleDriveFilePublicAccess(fileId)
      if (res.secured) secured += 1
      else failed.push({ fileId, message: res.error ?? 'Unknown error' })
    } catch (err) {
      failed.push({
        fileId,
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return { secured, failed }
}
