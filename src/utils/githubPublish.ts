import { isValidItineraryBundle } from '../data/store'
import type { ItineraryBundle } from '../types/itinerary'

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

async function parseGithubError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string }
    if (data?.message) {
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

  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner.trim())}/${encodeURIComponent(config.repo.trim())}`
  const res = await fetch(url, { headers: buildHeaders(config.token) })

  if (!res.ok) {
    return {
      ok: false,
      canPush: false,
      message: await parseGithubError(res),
    }
  }

  const data = (await res.json()) as {
    full_name?: string
    default_branch?: string
    permissions?: { push?: boolean; admin?: boolean }
  }

  const canPush = Boolean(data.permissions?.push || data.permissions?.admin)
  if (!config.token.trim()) {
    return {
      ok: true,
      canPush: false,
      fullName: data.full_name,
      defaultBranch: data.default_branch,
      message: `Connected to ${data.full_name} (read-only). Add a GitHub token with Contents write access to publish live.`,
    }
  }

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
    throw new Error(await parseGithubError(res))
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

export async function publishItineraryToGithub(
  bundle: ItineraryBundle,
  config: GithubPublishConfig,
  customMessage?: string,
): Promise<GithubPublishResult> {
  const token = config.token.trim()
  if (!token) {
    throw new Error(
      'A GitHub Personal Access Token is required to publish directly to GitHub Pages.',
    )
  }

  const owner = encodeURIComponent(config.owner.trim())
  const repo = encodeURIComponent(config.repo.trim())
  const path = config.filePath
    .trim()
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  const branch = config.branch.trim() || 'main'

  const baseUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`

  // Step 1: Fetch current file SHA (if file already exists on branch)
  let existingSha: string | undefined
  const getRes = await fetch(`${baseUrl}?ref=${encodeURIComponent(branch)}`, {
    headers: buildHeaders(token),
    cache: 'no-store',
  })

  if (getRes.ok) {
    const existing = (await getRes.json()) as { sha?: string }
    existingSha = existing.sha
  } else if (getRes.status !== 404) {
    throw new Error(await parseGithubError(getRes))
  }

  // Step 2: Commit pretty-printed UTF-8 JSON to branch
  const serialized = `${JSON.stringify(bundle, null, 2)}\n`
  const message =
    customMessage?.trim() ||
    `Update itinerary via Admin Studio (${bundle.tripMetadata.dateRange || bundle.tripMetadata.title})`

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
    throw new Error(await parseGithubError(putRes))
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
    actionsUrl: `https://github.com/${config.owner}/${config.repo}/actions`,
    liveSiteUrl: `https://${config.owner.toLowerCase()}.github.io/${config.repo}/`,
  }
}
