/**
 * Client-side Google Drive integration for storing booking confirmation screenshots
 * in the user's own Google Drive (set to Unlisted / "Anyone with the link" viewer)
 * so private booking images are NEVER committed to the public GitHub repository
 * while still rendering inline inside the app and full-screen lightbox.
 */

export const GOOGLE_DRIVE_CONFIG_KEY = 'hokkaido2027_gdrive_cfg_v1'
const GOOGLE_DRIVE_CHANGE_EVENT = 'hokkaido2027:gdrive-config-changed'
const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const DEFAULT_FOLDER_NAME = 'Hokkaido 2027 — Booking Screenshots'
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client'

export interface GoogleDriveConfig {
  clientId: string
  folderName: string
  folderId?: string
}

export interface GoogleDriveUploadResult {
  fileId: string
  inlineUrl: string
  fallbackUrl: string
  viewUrl: string
  folderUrl: string
}

interface GisTokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: '' | 'none' | 'consent' | 'select_account'
  }) => void
}

interface GoogleIdentityNamespace {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string
        scope: string
        callback: (response: GisTokenResponse) => void
        error_callback?: (error: { type?: string; message?: string }) => void
      }) => GisTokenClient
    }
  }
}

declare global {
  interface Window {
    google?: GoogleIdentityNamespace
  }
}

let cachedAccessToken: string | null = null
let cachedTokenExpiresAt = 0
let cachedTokenClientId = ''
let gisLoadPromise: Promise<void> | null = null

export function loadGoogleDriveConfig(): GoogleDriveConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(GOOGLE_DRIVE_CONFIG_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GoogleDriveConfig>
        return {
          clientId: parsed.clientId?.trim() ?? '',
          folderName: parsed.folderName?.trim() || DEFAULT_FOLDER_NAME,
          folderId: parsed.folderId?.trim() || undefined,
        }
      }
    }
  } catch {
    // ignore storage read errors
  }
  return {
    clientId: '',
    folderName: DEFAULT_FOLDER_NAME,
  }
}

export function saveGoogleDriveConfig(config: GoogleDriveConfig): void {
  const clean: GoogleDriveConfig = {
    clientId: config.clientId.trim(),
    folderName: config.folderName.trim() || DEFAULT_FOLDER_NAME,
    folderId: config.folderId?.trim() || undefined,
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GOOGLE_DRIVE_CONFIG_KEY, JSON.stringify(clean))
    }
  } catch {
    // ignore storage write errors
  }
  if (clean.clientId !== cachedTokenClientId) {
    cachedAccessToken = null
    cachedTokenExpiresAt = 0
    cachedTokenClientId = ''
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GOOGLE_DRIVE_CHANGE_EVENT))
  }
}

export function clearGoogleDriveConfig(): GoogleDriveConfig {
  cachedAccessToken = null
  cachedTokenExpiresAt = 0
  cachedTokenClientId = ''
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(GOOGLE_DRIVE_CONFIG_KEY)
    }
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GOOGLE_DRIVE_CHANGE_EVENT))
  }
  return {
    clientId: '',
    folderName: DEFAULT_FOLDER_NAME,
  }
}

export function hasGoogleDriveConfig(): boolean {
  return loadGoogleDriveConfig().clientId.trim().length > 0
}

export function subscribeGoogleDriveConfigChange(
  listener: () => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === GOOGLE_DRIVE_CONFIG_KEY) {
      listener()
    }
  }
  window.addEventListener(GOOGLE_DRIVE_CHANGE_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(GOOGLE_DRIVE_CHANGE_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}

/**
 * Extracts a Google Drive file ID from common share/embed URLs:
 * - https://drive.google.com/file/d/<ID>/view?usp=sharing
 * - https://drive.google.com/open?id=<ID>
 * - https://drive.google.com/uc?export=view&id=<ID>
 * - https://drive.google.com/thumbnail?id=<ID>&sz=w1600
 * - https://lh3.googleusercontent.com/d/<ID>=w1600
 */
export function extractGoogleDriveFileId(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim()
  if (!trimmed) return null

  const filePathMatch =
    /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})/i.exec(trimmed)
  if (filePathMatch) return filePathMatch[1]

  const lh3Match =
    /lh3\.googleusercontent\.com\/d\/([A-Za-z0-9_-]{10,})/i.exec(trimmed)
  if (lh3Match) return lh3Match[1]

  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const idParam = parsed.searchParams.get('id')?.trim()
      if (idParam && /^[A-Za-z0-9_-]{10,}$/.test(idParam)) {
        return idParam
      }
    }
  } catch {
    // not a full URL
  }

  return null
}

/**
 * Reliable inline image URL for an unlisted ("Anyone with the link") Google Drive file.
 */
export function buildGoogleDriveInlineUrl(
  fileId: string,
  width = 1600,
): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId.trim())}&sz=w${Math.round(width)}`
}

/**
 * Secondary CDN fallback URL for an unlisted Google Drive image file.
 */
export function buildGoogleDriveFallbackUrl(
  fileId: string,
  width = 1600,
): string {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId.trim())}=w${Math.round(width)}`
}

/**
 * Reads the requested width (`sz=w1800` / `=w1800`) from a Google Drive inline URL.
 */
export function extractGoogleDriveImageWidth(rawUrl?: string): number | null {
  const match = /(?:[?&]sz=w|=w)(\d{2,5})(?:$|[&?#])/i.exec(rawUrl?.trim() ?? '')
  if (!match) return null
  const width = Number(match[1])
  return Number.isFinite(width) && width > 0 ? width : null
}

/**
 * Standard Google Drive viewer URL (opens in browser or Drive app).
 */
export function buildGoogleDriveViewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId.trim())}/view`
}

/**
 * Google Drive's embeddable document viewer (used for PDF links pasted without
 * pre-rendered page images).
 */
export function buildGoogleDrivePreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId.trim())}/preview`
}

export function buildGoogleDriveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId.trim())}`
}

/**
 * Normalizes a pasted Google Drive file link into the reliable inline thumbnail URL.
 * Returns null if the string is not a recognized Google Drive file link.
 */
export function normalizeGoogleDriveLinkToInlineUrl(
  rawLink: string,
): { fileId: string; inlineUrl: string; viewUrl: string } | null {
  const fileId = extractGoogleDriveFileId(rawLink)
  if (!fileId) return null
  return {
    fileId,
    inlineUrl: buildGoogleDriveInlineUrl(fileId),
    viewUrl: buildGoogleDriveViewUrl(fileId),
  }
}

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(
      new Error('Google Drive sign-in is only available in a browser.'),
    )
  }
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve()
  }
  if (gisLoadPromise) return gisLoadPromise

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null
          reject(
            new Error(
              'Could not load Google Sign-In script. Check your internet connection or ad blocker.',
            ),
          )
        },
        { once: true },
      )
      return
    }

    const script = document.createElement('script')
    script.src = GIS_SCRIPT_URL
    script.async = true
    script.defer = true
    script.onload = () => {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve()
      } else {
        gisLoadPromise = null
        reject(new Error('Google Sign-In loaded but OAuth2 client is missing.'))
      }
    }
    script.onerror = () => {
      gisLoadPromise = null
      reject(
        new Error(
          'Could not load Google Sign-In script. Check your internet connection or ad blocker.',
        ),
      )
    }
    document.head.appendChild(script)
  })

  return gisLoadPromise
}

export async function requestGoogleDriveAccessToken(
  clientId: string,
  options?: { forcePrompt?: boolean },
): Promise<string> {
  const cleanClientId = clientId.trim()
  if (!cleanClientId) {
    throw new Error(
      'Enter your Google OAuth Client ID in Publish & Sync → Google Drive first.',
    )
  }

  const now = Date.now()
  if (
    !options?.forcePrompt &&
    cachedAccessToken &&
    cachedTokenClientId === cleanClientId &&
    now < cachedTokenExpiresAt - 120_000
  ) {
    return cachedAccessToken
  }

  await loadGoogleIdentityScript()
  const oauth2 = window.google?.accounts?.oauth2
  if (!oauth2?.initTokenClient) {
    throw new Error('Google Identity Services OAuth2 client is unavailable.')
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      fn()
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: cleanClientId,
      scope: GOOGLE_DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          finish(() =>
            reject(
              new Error(
                resp.error_description ||
                  resp.error ||
                  'Google Drive authorization was cancelled.',
              ),
            ),
          )
          return
        }
        const ttlSec = Number(resp.expires_in) || 3500
        cachedAccessToken = resp.access_token
        cachedTokenClientId = cleanClientId
        cachedTokenExpiresAt = Date.now() + ttlSec * 1000
        finish(() => resolve(resp.access_token!))
      },
      error_callback: (err) => {
        const msg =
          err?.type === 'popup_closed'
            ? 'Google sign-in popup was closed before completing authorization.'
            : err?.type === 'popup_failed_to_open'
              ? 'Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.'
              : err?.message || 'Google sign-in failed.'
        finish(() => reject(new Error(msg)))
      },
    })

    tokenClient.requestAccessToken({
      prompt: options?.forcePrompt ? 'select_account' : '',
    })
  })
}

/** Admin Studio: the current Google Drive OAuth token if one is still valid (no popup). */
export function getCachedGoogleDriveAccessToken(): string | null {
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt - 60_000) {
    return cachedAccessToken
  }
  return null
}

async function parseDriveError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as {
      error?: { message?: string; status?: string }
    }
    if (data?.error?.message) {
      return `Google Drive API (${res.status}): ${data.error.message}`
    }
  } catch {
    // ignore parse failure
  }
  return `Google Drive API returned HTTP ${res.status}`
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

export async function ensureBookingScreenshotsFolder(
  accessToken: string,
  config: GoogleDriveConfig,
): Promise<{ folderId: string; folderUrl: string }> {
  const folderName = config.folderName.trim() || DEFAULT_FOLDER_NAME

  // 1. Check cached folderId if present
  if (config.folderId?.trim()) {
    const checkRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(config.folderId.trim())}?fields=id,name,trashed`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    )
    if (checkRes.ok) {
      const info = (await checkRes.json()) as {
        id?: string
        name?: string
        trashed?: boolean
      }
      if (info.id && !info.trashed && info.name === folderName) {
        return {
          folderId: info.id,
          folderUrl: buildGoogleDriveFolderUrl(info.id),
        }
      }
    }
  }

  // 2. Search for an existing app-created folder with this exact name
  const query = `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryValue(folderName)}' and trashed=false`
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  )
  if (!searchRes.ok) {
    throw new Error(await parseDriveError(searchRes))
  }
  const searchData = (await searchRes.json()) as {
    files?: { id?: string; name?: string }[]
  }
  const existing = searchData.files?.[0]
  if (existing?.id) {
    saveGoogleDriveConfig({ ...config, folderName, folderId: existing.id })
    return {
      folderId: existing.id,
      folderUrl: buildGoogleDriveFolderUrl(existing.id),
    }
  }

  // 3. Create the folder in the user's Google Drive
  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
  )
  if (!createRes.ok) {
    throw new Error(await parseDriveError(createRes))
  }
  const created = (await createRes.json()) as { id?: string }
  if (!created.id) {
    throw new Error('Google Drive did not return a folder ID.')
  }
  saveGoogleDriveConfig({ ...config, folderName, folderId: created.id })
  return {
    folderId: created.id,
    folderUrl: buildGoogleDriveFolderUrl(created.id),
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl.trim())
  if (!match) {
    throw new Error('Invalid image data format for upload.')
  }
  const mime = match[1]
  const binary = atob(match[2].replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

/** Google Drive's simple multipart upload only accepts files up to 5 MB. */
const MULTIPART_UPLOAD_LIMIT_BYTES = 5 * 1024 * 1024

function invalidateCachedTokenOn401(res: Response): void {
  if (res.status === 401) {
    cachedAccessToken = null
    cachedTokenExpiresAt = 0
  }
}

async function uploadBlobToDriveFolder(
  accessToken: string,
  blob: Blob,
  filename: string,
  folderId: string,
): Promise<string> {
  const metadata = {
    name: filename,
    mimeType: blob.type || 'application/octet-stream',
    parents: [folderId],
  }

  if (blob.size <= MULTIPART_UPLOAD_LIMIT_BYTES) {
    const form = new FormData()
    form.append(
      'metadata',
      new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
    )
    form.append('file', blob, filename)

    const uploadRes = await fetchDriveWithRetry(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: form,
      },
    )
    if (!uploadRes.ok) {
      invalidateCachedTokenOn401(uploadRes)
      throw new Error(await parseDriveError(uploadRes))
    }
    const uploaded = (await uploadRes.json()) as { id?: string }
    if (!uploaded.id) {
      throw new Error('Google Drive upload did not return a file ID.')
    }
    return uploaded.id
  }

  // Larger files (e.g. multi-page booking PDFs) use a resumable upload session.
  const sessionRes = await fetchDriveWithRetry(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': metadata.mimeType,
        'X-Upload-Content-Length': String(blob.size),
      },
      body: JSON.stringify(metadata),
    },
  )
  if (!sessionRes.ok) {
    invalidateCachedTokenOn401(sessionRes)
    throw new Error(await parseDriveError(sessionRes))
  }
  const sessionUrl = sessionRes.headers.get('Location')
  if (!sessionUrl) {
    throw new Error(
      'Google Drive did not return an upload session for this large file. Try a smaller PDF (under 5 MB).',
    )
  }
  const putRes = await fetch(sessionUrl, {
    method: 'PUT',
    headers: { 'Content-Type': metadata.mimeType },
    body: blob,
  })
  if (!putRes.ok) {
    invalidateCachedTokenOn401(putRes)
    throw new Error(await parseDriveError(putRes))
  }
  const uploaded = (await putRes.json()) as { id?: string }
  if (!uploaded.id) {
    throw new Error('Google Drive upload did not return a file ID.')
  }
  return uploaded.id
}

/** Google's own temporary errors (5xx, rate limits) are worth retrying. */
async function isRetryableDriveError(res: Response): Promise<boolean> {
  if (res.status >= 500 || res.status === 429) return true
  if (res.status !== 403) return false
  try {
    const data = (await res.clone().json()) as {
      error?: { errors?: { reason?: string }[] }
    }
    return (data.error?.errors ?? []).some((e) =>
      /rateLimitExceeded|userRateLimitExceeded|sharingRateLimitExceeded|backendError/i.test(
        e.reason ?? '',
      ),
    )
  } catch {
    return false
  }
}

/** fetch() with up to 5 attempts and growing waits for Google's temporary errors. */
export async function fetchDriveWithRetry(
  url: string,
  init: RequestInit,
  attempts = 5,
): Promise<Response> {
  let res: Response | null = null
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      const wait = 700 * 2 ** (attempt - 1) + Math.random() * 400
      await new Promise((r) => setTimeout(r, wait))
    }
    try {
      res = await fetch(url, init)
    } catch (err) {
      if (attempt === attempts - 1) throw err
      continue
    }
    if (res.ok || !(await isRetryableDriveError(res))) return res
  }
  return res!
}

async function makeDriveFileUnlisted(
  accessToken: string,
  fileId: string,
): Promise<void> {
  // Unlisted ("Anyone with the link" can view — not publicly searchable).
  // Google sometimes answers 500/rate-limit right after an upload, so retry.
  const permRes = await fetchDriveWithRetry(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    },
  )
  if (!permRes.ok) {
    throw new Error(
      `Google Drive is having a temporary problem sharing the file (${await parseDriveError(permRes)}). Nothing was saved — please wait a minute and try again.`,
    )
  }
}

/**
 * Uploads any file (image or PDF) to the user's Google Drive booking folder and
 * sets its permission to Unlisted ("Anyone with the link" viewer) so it can be
 * shown in the main app without ever committing it to GitHub.
 */
export async function uploadFileToGoogleDrive(options: {
  blob: Blob
  filename: string
  config?: GoogleDriveConfig
  inlineWidth?: number
}): Promise<GoogleDriveUploadResult> {
  const config = options.config ?? loadGoogleDriveConfig()
  const accessToken = await requestGoogleDriveAccessToken(config.clientId)
  const { folderId, folderUrl } = await ensureBookingScreenshotsFolder(
    accessToken,
    config,
  )

  const fileId = await uploadBlobToDriveFolder(
    accessToken,
    options.blob,
    options.filename,
    folderId,
  )
  try {
    await makeDriveFileUnlisted(accessToken, fileId)
  } catch (err) {
    // Don't leave a half-finished file behind in the admin's Drive
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } },
    ).catch(() => undefined)
    throw err
  }

  return {
    fileId,
    inlineUrl: buildGoogleDriveInlineUrl(fileId, options.inlineWidth),
    fallbackUrl: buildGoogleDriveFallbackUrl(fileId, options.inlineWidth),
    viewUrl: buildGoogleDriveViewUrl(fileId),
    folderUrl,
  }
}

/**
 * Uploads a compressed JPEG data URL to the user's Google Drive folder as Unlisted.
 */
export async function uploadImageToGoogleDrive(options: {
  dataUrl: string
  filename: string
  config?: GoogleDriveConfig
  inlineWidth?: number
}): Promise<GoogleDriveUploadResult> {
  return uploadFileToGoogleDrive({
    blob: dataUrlToBlob(options.dataUrl),
    filename: options.filename,
    config: options.config,
    inlineWidth: options.inlineWidth,
  })
}

export async function testGoogleDriveConnection(
  config: GoogleDriveConfig,
): Promise<{
  ok: boolean
  folderId?: string
  folderUrl?: string
  message: string
}> {
  if (!config.clientId.trim()) {
    return {
      ok: false,
      message: 'Please enter your Google OAuth Client ID first.',
    }
  }
  try {
    const accessToken = await requestGoogleDriveAccessToken(config.clientId, {
      forcePrompt: true,
    })
    const { folderId, folderUrl } = await ensureBookingScreenshotsFolder(
      accessToken,
      config,
    )
    return {
      ok: true,
      folderId,
      folderUrl,
      message: `Connected to Google Drive! Booking screenshots will upload to "${config.folderName.trim() || DEFAULT_FOLDER_NAME}" as Unlisted ("Anyone with the link") — never stored in GitHub.`,
    }
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Could not connect to Google Drive.',
    }
  }
}

/**
 * Admin Studio: downloads a Drive file's bytes with the admin's own Drive sign-in
 * (works for files this app created — `drive.file` scope). Falls back to the
 * published Drive viewer key for "Anyone with the link" files.
 */
export async function downloadGoogleDriveFile(
  fileId: string,
  options?: { viewerApiKey?: string; config?: GoogleDriveConfig },
): Promise<{ bytes: ArrayBuffer; mimeType: string }> {
  const id = encodeURIComponent(fileId.trim())
  const config = options?.config ?? loadGoogleDriveConfig()
  let lastError = ''
  if (config.clientId.trim()) {
    try {
      const token = await requestGoogleDriveAccessToken(config.clientId)
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (res.ok) {
        return {
          bytes: await res.arrayBuffer(),
          mimeType: res.headers.get('Content-Type')?.split(';')[0]?.trim() || '',
        }
      }
      invalidateCachedTokenOn401(res)
      lastError = await parseDriveError(res)
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
    }
  }
  const key = options?.viewerApiKey?.trim()
  if (key) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(key)}`,
    )
    if (res.ok) {
      return {
        bytes: await res.arrayBuffer(),
        mimeType: res.headers.get('Content-Type')?.split(';')[0]?.trim() || '',
      }
    }
    lastError = await parseDriveError(res)
  }
  throw new Error(
    lastError ||
      'Connect Google Drive in Publish & Sync (or add the Drive viewer key) so existing booking files can be downloaded.',
  )
}

/**
 * Stops an old (plaintext) booking file from being readable through its link:
 * removes the "Anyone with the link" permission and moves the file to the
 * admin's Drive trash (restorable for 30 days). If the permission can't be
 * removed, the file is deleted permanently instead so its old link dies.
 * `secured` is true only when the old link is known to no longer work.
 */
export async function revokeGoogleDriveFilePublicAccess(
  fileId: string,
  config?: GoogleDriveConfig,
): Promise<{ secured: boolean; deleted: boolean; error?: string }> {
  const cfg = config ?? loadGoogleDriveConfig()
  const token = await requestGoogleDriveAccessToken(cfg.clientId)
  const id = encodeURIComponent(fileId.trim())
  const authHeader = { Authorization: `Bearer ${token}` }

  const permRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${id}/permissions/anyoneWithLink?supportsAllDrives=true`,
    { method: 'DELETE', headers: authHeader },
  )
  if (permRes.ok) {
    // Tidy up: move the old file to the trash (best effort)
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`,
      {
        method: 'PATCH',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true }),
      },
    ).catch(() => undefined)
    return { secured: true, deleted: false }
  }
  const permError = await parseDriveError(permRes)

  const delRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`,
    { method: 'DELETE', headers: authHeader },
  )
  if (delRes.ok) return { secured: true, deleted: true }
  invalidateCachedTokenOn401(delRes)
  return {
    secured: false,
    deleted: false,
    error: `${permError}; ${await parseDriveError(delRes)}`,
  }
}

/**
 * Admin Studio: permanently deletes a file this app uploaded to the admin's
 * Google Drive (best effort; returns false if Drive isn't connected or refuses).
 */
export async function deleteGoogleDriveFile(fileId: string): Promise<boolean> {
  const cfg = loadGoogleDriveConfig()
  if (!cfg.clientId.trim()) return false
  try {
    const token = await requestGoogleDriveAccessToken(cfg.clientId)
    const res = await fetchDriveWithRetry(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId.trim())}?supportsAllDrives=true`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
    )
    invalidateCachedTokenOn401(res)
    return res.ok || res.status === 404
  } catch {
    return false
  }
}
