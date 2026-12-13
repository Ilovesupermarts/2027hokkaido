import {
  bundlesHaveSameContent,
  isValidItineraryBundle,
} from '../data/store'
import type { ItineraryBundle, OptionalVisit } from '../types/itinerary'
import {
  assertBundleSafeToPublish,
  hasPlaintextBookingSecrets,
  sealBookingSecrets,
} from './bookingSecrets'
import {
  buildStopPhotoFields,
  buildStopPhotoRelativePath,
  extractDataUrlBase64,
  getAccommodationPhotos,
  getBookingScreenshots,
  getOptionalVisitPhotos,
  getStopPhotos,
  isDataImageUri,
  isLocalOnlyBookingAttachment,
  registerStopPhotoPreview,
} from './stopImages'

export const GITHUB_CONFIG_KEY = 'hokkaido2027_github_publish_cfg_v1'

export interface GithubPublishConfig {
  owner: string
  repo: string
  branch: string
  filePath: string
  token: string
  rememberToken: boolean
}

export const DEFAULT_GITHUB_CONFIG: GithubPublishConfig = {
  owner: 'Ilovesupermarts',
  repo: '2027hokkaido',
  branch: 'main',
  filePath: 'src/data/itinerary-data.json',
  token: '',
  rememberToken: true,
}

export interface GithubPublishResult {
  commitSha: string
  commitUrl: string
  actionsUrl: string
  liveSiteUrl: string
  noChanges?: boolean
  uploadedPhotosCount?: number
  publishedBundle?: ItineraryBundle
  /** True when booking details were published WITHOUT a family passcode (nudge). */
  bookingsNotLocked?: boolean
}

export interface GithubPublishOptions {
  customMessage?: string
  /** The `updatedAt` of the GitHub/deployed version this device started editing from. */
  baseRemoteUpdatedAt?: string
  /** Set true only after the user explicitly confirms overwriting a newer remote itinerary. */
  forceOverwrite?: boolean
}

export class GithubConflictError extends Error {
  readonly remoteBundle: ItineraryBundle
  readonly remoteUpdatedAt: string
  readonly baseRemoteUpdatedAt: string

  constructor(
    remoteBundle: ItineraryBundle,
    baseRemoteUpdatedAt: string,
  ) {
    super(
      `GitHub has a newer itinerary (${remoteBundle.updatedAt}) published from another device than the version this browser started from (${baseRemoteUpdatedAt}). Pull the latest version first or confirm overwrite.`,
    )
    this.name = 'GithubConflictError'
    this.remoteBundle = remoteBundle
    this.remoteUpdatedAt = remoteBundle.updatedAt
    this.baseRemoteUpdatedAt = baseRemoteUpdatedAt
  }
}

export function loadGithubConfig(): GithubPublishConfig {
  try {
    const raw = window.localStorage.getItem(GITHUB_CONFIG_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GithubPublishConfig>
      return {
        owner: parsed.owner?.trim() || DEFAULT_GITHUB_CONFIG.owner,
        repo: parsed.repo?.trim() || DEFAULT_GITHUB_CONFIG.repo,
        branch: parsed.branch?.trim() || DEFAULT_GITHUB_CONFIG.branch,
        filePath: parsed.filePath?.trim() || DEFAULT_GITHUB_CONFIG.filePath,
        token: parsed.token ?? '',
        rememberToken: parsed.rememberToken ?? true,
      }
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_GITHUB_CONFIG }
}

export function saveGithubConfig(config: GithubPublishConfig): void {
  try {
    const toStore: GithubPublishConfig = {
      ...config,
      token: config.rememberToken ? config.token : '',
    }
    window.localStorage.setItem(GITHUB_CONFIG_KEY, JSON.stringify(toStore))
  } catch {
    // ignore storage errors
  }
}

export function clearGithubToken(config: GithubPublishConfig): GithubPublishConfig {
  const next = { ...config, token: '' }
  saveGithubConfig(next)
  return next
}

/**
 * UTF-8 safe base64 encoding for JSON containing Japanese characters.
 */
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

/**
 * UTF-8 safe base64 decoding for GitHub Contents API responses.
 */
function base64ToUtf8(base64: string): string {
  const clean = base64.replace(/\s+/g, '')
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder('utf-8').decode(bytes)
}

function buildHeaders(token?: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (token?.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`
  }
  return headers
}

async function parseGithubError(
  res: Response,
  config?: Pick<GithubPublishConfig, 'owner' | 'repo'>,
): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string }
    if (data?.message) {
      if (
        res.status === 403 &&
        /resource not accessible by personal access token/i.test(data.message)
      ) {
        const repoLabel =
          config?.owner && config?.repo
            ? `${config.owner}/${config.repo}`
            : 'this repository'
        return `GitHub API (403): ${data.message}. In GitHub → Account Settings → Developer settings → Fine-grained tokens, select "Only select repositories" (${repoLabel}) and under Permissions → + Add permissions, set Contents to "Read and write".`
      }
      return `GitHub API (${res.status}): ${data.message}`
    }
  } catch {
    // ignore json parse failure
  }
  return `GitHub API returned HTTP ${res.status}`
}

export async function testGithubConnection(
  config: GithubPublishConfig,
): Promise<{
  ok: boolean
  canPush: boolean
  unverifiedWrite?: boolean
  fullName?: string
  defaultBranch?: string
  message: string
}> {
  if (!config.owner.trim() || !config.repo.trim()) {
    return {
      ok: false,
      canPush: false,
      message: 'Please enter both repository owner and name.',
    }
  }

  const owner = encodeURIComponent(config.owner.trim())
  const repo = encodeURIComponent(config.repo.trim())
  const token = config.token.trim()
  const url = `https://api.github.com/repos/${owner}/${repo}`
  const res = await fetch(url, {
    headers: buildHeaders(token),
    cache: 'no-store',
  })

  if (!res.ok) {
    return {
      ok: false,
      canPush: false,
      message: await parseGithubError(res, config),
    }
  }

  const data = (await res.json()) as {
    full_name?: string
    default_branch?: string
    permissions?: { push?: boolean; admin?: boolean }
  }

  if (!token) {
    return {
      ok: true,
      canPush: false,
      fullName: data.full_name,
      defaultBranch: data.default_branch,
      message: `Connected to ${data.full_name} (read-only). Add a GitHub token with Contents write access to publish live.`,
    }
  }

  // Also verify the token can actually access the target itinerary file on the chosen branch
  const path = config.filePath
    .trim()
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  const branch = encodeURIComponent(config.branch.trim() || 'main')
  const contentRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`,
    {
      headers: buildHeaders(token),
      cache: 'no-store',
    },
  )

  if (!contentRes.ok && contentRes.status !== 404) {
    return {
      ok: false,
      canPush: false,
      fullName: data.full_name,
      defaultBranch: data.default_branch,
      message: await parseGithubError(contentRes, config),
    }
  }

  const isFineGrained = token.startsWith('github_pat_')
  if (isFineGrained) {
    // GitHub's /repos endpoint returns the USER's repo role (push/admin), not the fine-grained PAT's Contents write scope.
    return {
      ok: true,
      canPush: true,
      unverifiedWrite: true,
      fullName: data.full_name,
      defaultBranch: data.default_branch,
      message: `Connected to ${data.full_name} (${config.branch}). Note: GitHub does not let apps verify fine-grained write scopes without committing—confirm this token has Repository access to ${data.full_name} and Contents: Read and write.`,
    }
  }

  const scopesHeader = res.headers.get('X-OAuth-Scopes')
  const scopes = scopesHeader
    ? scopesHeader.split(',').map((s) => s.trim().toLowerCase())
    : null
  const hasRepoScope = scopes
    ? scopes.includes('repo') || scopes.includes('public_repo')
    : true
  const canPush =
    Boolean(data.permissions?.push || data.permissions?.admin) && hasRepoScope

  return {
    ok: true,
    canPush,
    fullName: data.full_name,
    defaultBranch: data.default_branch,
    message: canPush
      ? `Verified write access to ${data.full_name} (${config.branch}). Ready to publish!`
      : `Connected to ${data.full_name}, but this token appears to lack push/contents write permission.`,
  }
}

export async function fetchLatestFromGithub(
  config: GithubPublishConfig,
): Promise<ItineraryBundle> {
  const owner = encodeURIComponent(config.owner.trim())
  const repo = encodeURIComponent(config.repo.trim())
  const path = config.filePath
    .trim()
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  const branch = encodeURIComponent(config.branch.trim() || 'main')

  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`
  const res = await fetch(url, {
    headers: buildHeaders(config.token),
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(await parseGithubError(res, config))
  }

  const data = (await res.json()) as { content?: string; encoding?: string }
  if (!data.content) {
    throw new Error('GitHub file response did not contain file content.')
  }

  const text = base64ToUtf8(data.content)
  const parsed: unknown = JSON.parse(text)
  if (!isValidItineraryBundle(parsed)) {
    throw new Error('Remote itinerary-data.json does not match the expected itinerary schema.')
  }

  return parsed
}

async function uploadRepoBinaryFile(
  config: GithubPublishConfig,
  repoFilePath: string,
  base64Content: string,
  commitMessage: string,
): Promise<void> {
  const token = config.token.trim()
  const owner = encodeURIComponent(config.owner.trim())
  const repo = encodeURIComponent(config.repo.trim())
  const branch = config.branch.trim() || 'main'
  const encodedPath = repoFilePath
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}`

  let existingSha: string | undefined
  const getRes = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, {
    headers: buildHeaders(token),
    cache: 'no-store',
  })
  if (getRes.ok) {
    const existing = (await getRes.json()) as { sha?: string }
    existingSha = existing.sha
  } else if (getRes.status !== 404) {
    throw new Error(await parseGithubError(getRes, config))
  }

  const putRes = await fetch(url, {
    method: 'PUT',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: commitMessage,
      content: base64Content,
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  })

  if (!putRes.ok) {
    throw new Error(await parseGithubError(putRes, config))
  }
}

export async function publishItineraryToGithub(
  draftBundle: ItineraryBundle,
  config: GithubPublishConfig,
  options?: GithubPublishOptions,
): Promise<GithubPublishResult> {
  const token = config.token.trim()
  if (!token) {
    throw new Error(
      'A GitHub Personal Access Token is required to publish directly to GitHub Pages.',
    )
  }

  // Family passcode guard (runs BEFORE anything is uploaded): once a passcode is
  // set, every booking file must already be encrypted, and confirmation numbers,
  // notes and attachment lists are moved into the encrypted envelope. Throws
  // (publishing nothing) if that isn't possible.
  const bundle = await sealBookingSecrets(draftBundle)
  const bookingsNotLocked =
    !bundle.familyLock && hasPlaintextBookingSecrets(bundle)

  const owner = encodeURIComponent(config.owner.trim())
  const repo = encodeURIComponent(config.repo.trim())
  const path = config.filePath
    .trim()
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  const branch = config.branch.trim() || 'main'

  const baseUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`
  const actionsUrl = `https://github.com/${config.owner}/${config.repo}/actions`
  const liveSiteUrl = `https://${config.owner.toLowerCase()}.github.io/${config.repo}/`

  // Step 0: Upload any embedded base64 stop photos into public/stop-photos/ so itinerary-data.json stays slim
  let uploadedPhotosCount = 0
  const uploadedByDataUrl = new Map<string, string>()
  const preparedDays = []
  for (const day of bundle.days) {
    const preparedStops = []
    for (const stop of day.stops) {
      const photos = getStopPhotos(stop)
      const hasEmbedded = photos.some((p) => isDataImageUri(p.url))
      if (hasEmbedded) {
        const nextPhotos = []
        for (let idx = 0; idx < photos.length; idx += 1) {
          const photo = photos[idx]
          if (isDataImageUri(photo.url)) {
            const existingRelPath = uploadedByDataUrl.get(photo.url)
            if (existingRelPath) {
              nextPhotos.push({ ...photo, url: existingRelPath })
            } else {
              const parsedData = extractDataUrlBase64(photo.url)
              if (parsedData) {
                const relPath = buildStopPhotoRelativePath(
                  stop.id,
                  stop.title,
                  idx,
                )
                await uploadRepoBinaryFile(
                  config,
                  `public/${relPath}`,
                  parsedData.base64,
                  `Add stop header photo ${idx + 1} for ${stop.title}`,
                )
                registerStopPhotoPreview(relPath, photo.url)
                uploadedByDataUrl.set(photo.url, relPath)
                uploadedPhotosCount += 1
                nextPhotos.push({ ...photo, url: relPath })
              } else {
                nextPhotos.push(photo)
              }
            }
          } else {
            nextPhotos.push(photo)
          }
        }
        preparedStops.push({
          ...stop,
          ...buildStopPhotoFields(nextPhotos, stop.title),
        })
      } else {
        preparedStops.push(stop)
      }
    }
    preparedDays.push({ ...day, stops: preparedStops })
  }

  // Privacy guard: booking screenshots must live in Google Drive (never committed to public GitHub repo)
  const hasUnuploadedBookingScreenshot =
    bundle.accommodations.some((acc) =>
      getBookingScreenshots(acc.bookingScreenshots, acc.name).some((s) =>
        isLocalOnlyBookingAttachment(s),
      ),
    ) ||
    (bundle.carRentals ?? []).some((car) =>
      getBookingScreenshots(car.screenshots, car.company).some((s) =>
        isLocalOnlyBookingAttachment(s),
      ),
    ) ||
    (bundle.shinkansenBookings ?? []).some((train) =>
      getBookingScreenshots(train.screenshots, train.trainName).some((s) =>
        isLocalOnlyBookingAttachment(s),
      ),
    )

  if (hasUnuploadedBookingScreenshot) {
    throw new Error(
      'One or more booking screenshots are only stored locally and have not been uploaded to Google Drive yet. To keep booking screenshots out of your public GitHub repository, connect Google Drive in Publish & Sync and re-upload them (or paste a Google Drive link).',
    )
  }

  const preparedAccommodations = []
  for (const acc of bundle.accommodations) {
    const photos = getAccommodationPhotos(acc)
    const hasEmbedded = photos.some((p) => isDataImageUri(p.url))
    if (hasEmbedded) {
      const nextPhotos = []
      for (let idx = 0; idx < photos.length; idx += 1) {
        const photo = photos[idx]
        if (isDataImageUri(photo.url)) {
          const existingRelPath = uploadedByDataUrl.get(photo.url)
          if (existingRelPath) {
            nextPhotos.push({ ...photo, url: existingRelPath })
          } else {
            const parsedData = extractDataUrlBase64(photo.url)
            if (parsedData) {
              const relPath = buildStopPhotoRelativePath(
                acc.id,
                acc.name,
                idx,
              )
              await uploadRepoBinaryFile(
                config,
                `public/${relPath}`,
                parsedData.base64,
                `Add accommodation header photo ${idx + 1} for ${acc.name}`,
              )
              registerStopPhotoPreview(relPath, photo.url)
              uploadedByDataUrl.set(photo.url, relPath)
              uploadedPhotosCount += 1
              nextPhotos.push({ ...photo, url: relPath })
            } else {
              nextPhotos.push(photo)
            }
          }
        } else {
          nextPhotos.push(photo)
        }
      }
      preparedAccommodations.push({
        ...acc,
        ...buildStopPhotoFields(nextPhotos, acc.name),
      })
    } else {
      preparedAccommodations.push(acc)
    }
  }

  const preparedOptionalVisits: OptionalVisit[] | undefined =
    bundle.optionalVisits ? [] : undefined
  if (bundle.optionalVisits && preparedOptionalVisits) {
    for (const visit of bundle.optionalVisits) {
      const photos = getOptionalVisitPhotos(visit)
      const hasEmbedded = photos.some((p) => isDataImageUri(p.url))
      if (hasEmbedded) {
        const nextPhotos = []
        for (let idx = 0; idx < photos.length; idx += 1) {
          const photo = photos[idx]
          if (isDataImageUri(photo.url)) {
            const existingRelPath = uploadedByDataUrl.get(photo.url)
            if (existingRelPath) {
              nextPhotos.push({ ...photo, url: existingRelPath })
            } else {
              const parsedData = extractDataUrlBase64(photo.url)
              if (parsedData) {
                const relPath = buildStopPhotoRelativePath(
                  visit.id,
                  visit.title,
                  idx,
                )
                await uploadRepoBinaryFile(
                  config,
                  `public/${relPath}`,
                  parsedData.base64,
                  `Add optional visit photo ${idx + 1} for ${visit.title}`,
                )
                registerStopPhotoPreview(relPath, photo.url)
                uploadedByDataUrl.set(photo.url, relPath)
                uploadedPhotosCount += 1
                nextPhotos.push({ ...photo, url: relPath })
              } else {
                nextPhotos.push(photo)
              }
            }
          } else {
            nextPhotos.push(photo)
          }
        }
        preparedOptionalVisits.push({
          ...visit,
          ...buildStopPhotoFields(nextPhotos, visit.title),
        })
      } else {
        preparedOptionalVisits.push(visit)
      }
    }
  }

  const bundleToPublish: ItineraryBundle =
    uploadedPhotosCount > 0
      ? {
          ...bundle,
          days: preparedDays,
          accommodations: preparedAccommodations,
          ...(preparedOptionalVisits
            ? { optionalVisits: preparedOptionalVisits }
            : {}),
        }
      : bundle

  // Step 1: Fetch current file SHA and content so we never push a no-op or clobber a newer remote edit
  let existingSha: string | undefined
  let remoteBundle: ItineraryBundle | null = null
  const getRes = await fetch(`${baseUrl}?ref=${encodeURIComponent(branch)}`, {
    headers: buildHeaders(token),
    cache: 'no-store',
  })

  if (getRes.ok) {
    const existing = (await getRes.json()) as {
      sha?: string
      content?: string
    }
    existingSha = existing.sha
    if (existing.content) {
      try {
        const decoded = base64ToUtf8(existing.content)
        const parsed: unknown = JSON.parse(decoded)
        if (isValidItineraryBundle(parsed)) {
          remoteBundle = parsed
        }
      } catch {
        // ignore unparseable remote JSON
      }
    }
  } else if (getRes.status !== 404) {
    throw new Error(await parseGithubError(getRes, config))
  }

  // Guard 1: Prevent empty timestamp-only commits when itinerary content is already identical on GitHub
  if (
    uploadedPhotosCount === 0 &&
    remoteBundle &&
    bundlesHaveSameContent(bundleToPublish, remoteBundle)
  ) {
    return {
      commitSha: '',
      commitUrl: `https://github.com/${config.owner}/${config.repo}/commits/${branch}`,
      actionsUrl,
      liveSiteUrl,
      noChanges: true,
      ...(bookingsNotLocked ? { bookingsNotLocked } : {}),
    }
  }

  // Guard 2: Block accidental overwrite when another device has already pushed a newer itinerary to GitHub
  if (
    remoteBundle &&
    !options?.forceOverwrite &&
    options?.baseRemoteUpdatedAt
  ) {
    const remoteMs = Date.parse(remoteBundle.updatedAt)
    const baseMs = Date.parse(options.baseRemoteUpdatedAt)
    if (
      !Number.isNaN(remoteMs) &&
      !Number.isNaN(baseMs) &&
      remoteMs > baseMs
    ) {
      throw new GithubConflictError(remoteBundle, options.baseRemoteUpdatedAt)
    }
  }

  // Final privacy check on the exact JSON about to be committed
  assertBundleSafeToPublish(bundleToPublish)

  // Step 2: Commit pretty-printed UTF-8 JSON to branch
  const serialized = `${JSON.stringify(bundleToPublish, null, 2)}\n`
  const message =
    options?.customMessage?.trim() ||
    `Update itinerary via Admin Studio (${bundleToPublish.tripMetadata.dateRange || bundleToPublish.tripMetadata.title})`

  const putRes = await fetch(baseUrl, {
    method: 'PUT',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      content: utf8ToBase64(serialized),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  })

  if (!putRes.ok) {
    throw new Error(await parseGithubError(putRes, config))
  }

  const result = (await putRes.json()) as {
    commit?: { sha?: string; html_url?: string }
  }

  const commitSha = result.commit?.sha ?? ''
  const commitUrl =
    result.commit?.html_url ??
    `https://github.com/${config.owner}/${config.repo}/commits/${branch}`

  return {
    commitSha,
    commitUrl,
    actionsUrl,
    liveSiteUrl,
    uploadedPhotosCount,
    publishedBundle: bundleToPublish,
    ...(bookingsNotLocked ? { bookingsNotLocked } : {}),
  }
}
