/**
 * Viewing LOCKED (encrypted) booking files.
 *
 * Locked files live in Google Drive as opaque ciphertext. To show one, the
 * browser downloads the bytes through the Drive API (with the published,
 * Drive-only "Drive viewer key", or the admin's own Drive sign-in), decrypts
 * them with the family trip data key, and displays them through a short-lived
 * `blob:` URL that is revoked as soon as the image/viewer unmounts.
 *
 * Attachments are registered here (by their stored `url`) when a bundle's
 * booking details are unlocked, so `StopPhotoImg`, `PhotoLightbox` and the PDF
 * viewer can recognise locked files without extra props.
 */

import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ItineraryBundle, StopPhoto } from '../types/itinerary'
import { listBookingAttachments } from './bookingSecrets'
import {
  DRIVE_FILES_API,
  getDriveViewerApiKey,
  parseDriveApiError,
} from './driveViewerKey'
import {
  decryptFileBytes,
  getAnyActiveFamilyKey,
  subscribeFamilyLockChange,
} from './familyLock'
import {
  extractGoogleDriveFileId,
  getCachedGoogleDriveAccessToken,
} from './googleDrive'

export interface EncryptedFileRef {
  fileId: string
  mimeType: string
}

const refsByUrl = new Map<string, EncryptedFileRef>()
const mimeById = new Map<string, string>()
const decryptedBlobs = new Map<string, Promise<Blob>>()

let lastKey: CryptoKey | null = null
if (typeof window !== 'undefined') {
  subscribeFamilyLockChange(() => {
    const key = getAnyActiveFamilyKey()
    if (key !== lastKey) {
      // Locked on this device, or a different key: drop every decrypted copy
      lastKey = key
      decryptedBlobs.clear()
    }
  })
}

// Lets components re-check URLs that became known as locked after they rendered
let registryVersion = 0
const registryListeners = new Set<() => void>()
let notifyScheduled = false
function notifyRegistryChange(): void {
  registryVersion += 1
  if (notifyScheduled) return
  notifyScheduled = true
  queueMicrotask(() => {
    notifyScheduled = false
    for (const l of registryListeners) l()
  })
}
function subscribeRegistry(listener: () => void): () => void {
  registryListeners.add(listener)
  return () => registryListeners.delete(listener)
}
function getRegistryVersion(): number {
  return registryVersion
}

function registerRef(url: string, mimeType: string): void {
  const fileId = extractGoogleDriveFileId(url)
  if (!fileId) return
  const key = url.trim()
  const existing = refsByUrl.get(key)
  if (existing?.fileId === fileId && existing.mimeType === mimeType) return
  refsByUrl.set(key, { fileId, mimeType })
  mimeById.set(fileId, mimeType)
  notifyRegistryChange()
}

/** Forget a failed download so the next attempt really retries. */
export function retryDecryptedFile(fileId: string): void {
  decryptedBlobs.delete(fileId.trim())
}

/** Registers the Drive files behind encrypted attachments (cover + PDF pages). */
export function registerEncryptedAttachments(shots: StopPhoto[]): void {
  for (const shot of shots) {
    if (shot.encrypted !== true) continue
    const mime =
      shot.mimeType || (shot.kind === 'pdf' ? 'application/pdf' : 'image/jpeg')
    registerRef(shot.url, mime)
    for (const page of shot.pdfPages ?? []) registerRef(page, 'image/jpeg')
  }
}

export function registerBundleEncryptedAttachments(bundle: ItineraryBundle): void {
  registerEncryptedAttachments(listBookingAttachments(bundle).map((x) => x.shot))
}

export function getEncryptedFileRef(rawUrl?: string | null): EncryptedFileRef | null {
  const key = rawUrl?.trim()
  return key ? (refsByUrl.get(key) ?? null) : null
}

export function isEncryptedDriveFileId(fileId?: string | null): boolean {
  return Boolean(fileId && mimeById.has(fileId.trim()))
}

/**
 * Admin Studio: keeps the plaintext of a just-uploaded locked file in memory so
 * it previews instantly (no download, works before a viewer key exists).
 */
export function primeDecryptedFile(
  driveUrl: string,
  blob: Blob,
  mimeType: string,
): void {
  registerRef(driveUrl, mimeType)
  const fileId = extractGoogleDriveFileId(driveUrl)
  if (fileId) {
    decryptedBlobs.set(fileId, Promise.resolve(new Blob([blob], { type: mimeType })))
  }
}

export function canLoadEncryptedFile(fileId: string): boolean {
  if (decryptedBlobs.has(fileId)) return true
  return Boolean(
    getAnyActiveFamilyKey() &&
      (getDriveViewerApiKey() || getCachedGoogleDriveAccessToken()),
  )
}

export class EncryptedFileError extends Error {
  readonly reason: 'locked' | 'no-viewer-key' | 'drive-refused' | 'decrypt-failed'
  constructor(
    reason: EncryptedFileError['reason'],
    message: string,
  ) {
    super(message)
    this.name = 'EncryptedFileError'
    this.reason = reason
  }
}

function explainDriveFailure(status: number, detail: string): string {
  if (status === 403 && /permission denied on the service|referer|referrer/i.test(detail)) {
    return `Google blocked the download because this browser didn't say which website is asking (Google: "${detail}"). Try opening the trip in Chrome or Safari instead of an in-app browser, or turn off "block trackers / hide referrer" settings.`
  }
  if (status === 404) {
    return `This booking file is missing from Google Drive (it may have been deleted). Please tell the trip organiser. (Google: "${detail}")`
  }
  if (status === 403) {
    return `Google Drive refused this booking file (${detail}). Please tell the trip organiser.`
  }
  return `Google Drive didn't send this booking file (${detail}). Please tell the trip organiser.`
}

const DOWNLOAD_TIMEOUT_MS = 30_000

/** fetch() that gives up after 30s instead of spinning forever. */
async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: controller.signal })
    // Read the body inside the timeout too
    const body = await res.arrayBuffer()
    return new Response(body, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    })
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error('Google Drive took longer than 30 seconds to answer')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

async function fetchWithRetry(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetchWithTimeout(url, init)
  } catch {
    // One retry for flaky mobile connections
    await new Promise((r) => setTimeout(r, 800))
    return fetchWithTimeout(url, init)
  }
}

async function downloadCiphertext(fileId: string): Promise<ArrayBuffer> {
  const viewerKey = getDriveViewerApiKey()
  const oauthToken = getCachedGoogleDriveAccessToken()
  if (!viewerKey && !oauthToken) {
    throw new EncryptedFileError(
      'no-viewer-key',
      "Booking files can't be shown yet because the Drive viewer key hasn't been set up. Please tell the trip organiser.",
    )
  }
  const base = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`
  let failure: { status: number; detail: string } | null = null
  try {
    if (viewerKey) {
      const res = await fetchWithRetry(`${base}&key=${encodeURIComponent(viewerKey)}`, {
        // The Drive viewer key is restricted to this website, so Google must see where we are
        referrerPolicy: 'strict-origin-when-cross-origin',
        cache: 'no-store',
      })
      if (res.ok) return await res.arrayBuffer()
      failure = { status: res.status, detail: await parseDriveApiError(res) }
    }
    // Admin Studio: fall back to the admin's own Drive sign-in
    if (oauthToken) {
      const res = await fetchWithRetry(base, {
        headers: { Authorization: `Bearer ${oauthToken}` },
        cache: 'no-store',
      })
      if (res.ok) return await res.arrayBuffer()
      failure ??= { status: res.status, detail: await parseDriveApiError(res) }
    }
  } catch (err) {
    throw new EncryptedFileError(
      'drive-refused',
      `Couldn't reach Google Drive (${err instanceof Error ? err.message : 'network error'}). Check the internet connection and tap Try again.`,
    )
  }
  const f = failure ?? { status: 0, detail: 'unknown error' }
  throw new EncryptedFileError('drive-refused', explainDriveFailure(f.status, f.detail))
}

/** Downloads + decrypts a locked Drive file (cached in memory while unlocked). */
export function loadDecryptedBlob(fileId: string): Promise<Blob> {
  const id = fileId.trim()
  const cached = decryptedBlobs.get(id)
  if (cached) return cached
  const key = getAnyActiveFamilyKey()
  if (!key) {
    return Promise.reject(
      new EncryptedFileError(
        'locked',
        'Enter the family passcode to see this booking file.',
      ),
    )
  }
  const mimeType = mimeById.get(id) ?? 'application/octet-stream'
  const pending = (async () => {
    const ciphertext = await downloadCiphertext(id)
    let plain: Uint8Array<ArrayBuffer>
    try {
      plain = await decryptFileBytes(key, ciphertext)
    } catch (err) {
      throw new EncryptedFileError(
        'decrypt-failed',
        err instanceof Error ? err.message : 'Could not unlock this booking file.',
      )
    }
    return new Blob([plain], { type: mimeType })
  })()
  decryptedBlobs.set(id, pending)
  pending.catch(() => {
    if (decryptedBlobs.get(id) === pending) decryptedBlobs.delete(id)
  })
  return pending
}

export interface DecryptedUrlState {
  /** True when `rawUrl` points at a locked file. */
  isEncrypted: boolean
  /** Short-lived blob: URL of the decrypted file, once ready. */
  objectUrl: string | null
  error: string | null
}

/**
 * Resolves a locked attachment URL to a decrypted `blob:` URL for as long as
 * the calling component is mounted (revoked on unmount / URL change / lock).
 */
export function useDecryptedObjectUrl(
  rawUrl?: string | null,
  retryToken = 0,
): DecryptedUrlState {
  // Re-render when a URL becomes known as a locked file after first render
  useSyncExternalStore(subscribeRegistry, getRegistryVersion, getRegistryVersion)
  const ref = getEncryptedFileRef(rawUrl)
  const fileId = ref?.fileId ?? null
  const [keyVersion, setKeyVersion] = useState(0)
  const [state, setState] = useState<{
    fileId: string | null
    objectUrl: string | null
    error: string | null
  }>({ fileId: null, objectUrl: null, error: null })

  useEffect(
    () => subscribeFamilyLockChange(() => setKeyVersion((v) => v + 1)),
    [],
  )

  useEffect(() => {
    if (!fileId) return
    let cancelled = false
    let createdUrl: string | null = null
    loadDecryptedBlob(fileId)
      .then((blob) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(blob)
        setState({ fileId, objectUrl: createdUrl, error: null })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState({
          fileId,
          objectUrl: null,
          error: err instanceof Error ? err.message : 'Could not open this file.',
        })
      })
    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [fileId, keyVersion, retryToken])

  if (!fileId) return { isEncrypted: false, objectUrl: null, error: null }
  if (state.fileId !== fileId) return { isEncrypted: true, objectUrl: null, error: null }
  return { isEncrypted: true, objectUrl: state.objectUrl, error: state.error }
}
