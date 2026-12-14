/**
 * Splits private booking details out of an itinerary bundle and back in.
 *
 * Sensitive (encrypted into `bundle.bookingSecrets`, never published in plain text
 * once a family passcode is set):
 *   - accommodations: confirmationNumber, bookingNotes, bookingScreenshots, cost, costCurrency
 *   - carRentals:     confirmationNumber, notes, screenshots, cost, costCurrency (and legacy price)
 *   - shinkansen:     confirmationNumber, notes, screenshots, cost, costCurrency
 *
 * Everything else (hotel name, location/coords, dates, header photos, …) stays
 * public so the timeline and map keep working without a passcode.
 *
 * Bundle shapes:
 *   - "sealed"  (published): sensitive fields removed, `bookingSecrets` = ciphertext.
 *   - "opened"  (Admin Studio draft / unlocked viewer): sensitive fields present;
 *     a draft also keeps `bookingSecrets.openedJson` so unchanged secrets re-use
 *     the same ciphertext (no pointless commits, no false "unpublished" warnings).
 */

import type {
  AccommodationInfo,
  BookingCurrency,
  CarRentalBooking,
  EncryptedBookingSecrets,
  ItineraryBundle,
  ShinkansenBooking,
  StopPhoto,
} from '../types/itinerary'
import { normalizeBookingCurrency, resolveBookingCost } from './bookingCost'
import {
  decryptJsonText,
  encryptJsonText,
  getActiveFamilyKey,
} from './familyLock'
import {
  getBookingScreenshots,
  isUnencryptedBookingAttachment,
} from './stopImages'

export interface BookingSecretEntry {
  confirmationNumber?: string
  notes?: string
  attachments?: StopPhoto[]
  cost?: string
  costCurrency?: BookingCurrency
}

export interface BookingSecretsPayload {
  v: 1
  accommodations: Record<string, BookingSecretEntry>
  carRentals: Record<string, BookingSecretEntry>
  shinkansen: Record<string, BookingSecretEntry>
}

function buildEntry(
  confirmationNumber: string | undefined,
  notes: string | undefined,
  attachments: StopPhoto[] | undefined,
  label: string,
  cost?: string,
  costCurrency?: BookingCurrency,
  legacyPrice?: string,
): BookingSecretEntry | null {
  const conf = confirmationNumber?.trim() ?? ''
  const note = notes?.trim() ? notes : ''
  const shots = getBookingScreenshots(attachments, label)
  const resolvedCost = resolveBookingCost({ cost, costCurrency, price: legacyPrice })
  if (!conf && !note && shots.length === 0 && !resolvedCost) return null
  // Fixed key order → canonical JSON
  return {
    ...(conf ? { confirmationNumber: conf } : {}),
    ...(note ? { notes: note } : {}),
    ...(shots.length > 0 ? { attachments: shots } : {}),
    ...(resolvedCost
      ? { cost: resolvedCost.amount, costCurrency: resolvedCost.currency }
      : {}),
  }
}

function sortedRecord(
  entries: [string, BookingSecretEntry][],
): Record<string, BookingSecretEntry> {
  const out: Record<string, BookingSecretEntry> = {}
  for (const [id, entry] of [...entries].sort((a, b) =>
    a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0,
  )) {
    out[id] = entry
  }
  return out
}

/** Collects every booking's private details from an opened bundle. */
export function extractBookingSecrets(
  bundle: ItineraryBundle,
): BookingSecretsPayload {
  const acc: [string, BookingSecretEntry][] = []
  for (const a of bundle.accommodations ?? []) {
    const e = buildEntry(
      a.confirmationNumber,
      a.bookingNotes,
      a.bookingScreenshots,
      a.name,
      a.cost,
      a.costCurrency,
    )
    if (e) acc.push([a.id, e])
  }
  const cars: [string, BookingSecretEntry][] = []
  for (const c of bundle.carRentals ?? []) {
    const e = buildEntry(
      c.confirmationNumber,
      c.notes,
      c.screenshots,
      c.company,
      c.cost,
      c.costCurrency,
      c.price,
    )
    if (e) cars.push([c.id, e])
  }
  const trains: [string, BookingSecretEntry][] = []
  for (const t of bundle.shinkansenBookings ?? []) {
    const e = buildEntry(
      t.confirmationNumber,
      t.notes,
      t.screenshots,
      t.trainName,
      t.cost,
      t.costCurrency,
    )
    if (e) trains.push([t.id, e])
  }
  return {
    v: 1,
    accommodations: sortedRecord(acc),
    carRentals: sortedRecord(cars),
    shinkansen: sortedRecord(trains),
  }
}

export function canonicalSecretsJson(payload: BookingSecretsPayload): string {
  return JSON.stringify(payload)
}

export function isSecretsPayloadEmpty(payload: BookingSecretsPayload): boolean {
  return (
    Object.keys(payload.accommodations).length === 0 &&
    Object.keys(payload.carRentals).length === 0 &&
    Object.keys(payload.shinkansen).length === 0
  )
}

/** True when the bundle holds any booking confirmation number, note or file in plain form. */
export function hasPlaintextBookingSecrets(bundle: ItineraryBundle): boolean {
  return !isSecretsPayloadEmpty(extractBookingSecrets(bundle))
}

/** Every booking attachment in an opened bundle, with a readable label. */
export function listBookingAttachments(
  bundle: ItineraryBundle,
): { label: string; shot: StopPhoto }[] {
  const out: { label: string; shot: StopPhoto }[] = []
  for (const a of bundle.accommodations ?? []) {
    for (const shot of getBookingScreenshots(a.bookingScreenshots, a.name)) {
      out.push({ label: a.name || 'Accommodation', shot })
    }
  }
  for (const c of bundle.carRentals ?? []) {
    for (const shot of getBookingScreenshots(c.screenshots, c.company)) {
      out.push({ label: c.company || 'Car rental', shot })
    }
  }
  for (const t of bundle.shinkansenBookings ?? []) {
    for (const shot of getBookingScreenshots(t.screenshots, t.trainName)) {
      out.push({ label: t.trainName || 'Shinkansen', shot })
    }
  }
  return out
}

export function countUnencryptedBookingAttachments(bundle: ItineraryBundle): number {
  return listBookingAttachments(bundle).filter(({ shot }) =>
    isUnencryptedBookingAttachment(shot),
  ).length
}

/**
 * Applies `fn` to every booking attachment list (accommodations, car rentals,
 * Shinkansen) and returns a new bundle.
 */
export function mapBookingAttachments(
  bundle: ItineraryBundle,
  fn: (shots: StopPhoto[], label: string) => StopPhoto[],
): ItineraryBundle {
  return {
    ...bundle,
    accommodations: bundle.accommodations.map((a) =>
      a.bookingScreenshots?.length
        ? { ...a, bookingScreenshots: fn(getBookingScreenshots(a.bookingScreenshots, a.name), a.name) }
        : a,
    ),
    ...(bundle.carRentals
      ? {
          carRentals: bundle.carRentals.map((c) =>
            c.screenshots?.length
              ? { ...c, screenshots: fn(getBookingScreenshots(c.screenshots, c.company), c.company) }
              : c,
          ),
        }
      : {}),
    ...(bundle.shinkansenBookings
      ? {
          shinkansenBookings: bundle.shinkansenBookings.map((t) =>
            t.screenshots?.length
              ? { ...t, screenshots: fn(getBookingScreenshots(t.screenshots, t.trainName), t.trainName) }
              : t,
          ),
        }
      : {}),
  }
}

/**
 * Removes every sensitive field (the public, publishable shape) and writes the
 * non-secret `privateFileCount` hint on accommodations.
 */
export function stripBookingSecrets(bundle: ItineraryBundle): ItineraryBundle {
  const accommodations = bundle.accommodations.map((a) => {
    const fileCount = getBookingScreenshots(a.bookingScreenshots, a.name).length
    const next: AccommodationInfo = { ...a }
    delete next.confirmationNumber
    delete next.bookingNotes
    delete next.bookingScreenshots
    delete next.cost
    delete next.costCurrency
    if (fileCount > 0) next.privateFileCount = fileCount
    else delete next.privateFileCount
    return next
  })
  const stripped: ItineraryBundle = { ...bundle, accommodations }
  if (bundle.carRentals) {
    stripped.carRentals = bundle.carRentals.map((c) => {
      const next: CarRentalBooking = { ...c, confirmationNumber: '' }
      delete next.notes
      delete next.screenshots
      delete next.cost
      delete next.costCurrency
      delete next.price
      return next
    })
  }
  if (bundle.shinkansenBookings) {
    stripped.shinkansenBookings = bundle.shinkansenBookings.map((t) => {
      const next: ShinkansenBooking = { ...t, confirmationNumber: '' }
      delete next.notes
      delete next.screenshots
      delete next.cost
      delete next.costCurrency
      return next
    })
  }
  return stripped
}

/** Puts decrypted private details back into a sealed bundle. */
export function mergeBookingSecrets(
  bundle: ItineraryBundle,
  payload: BookingSecretsPayload,
): ItineraryBundle {
  const merged: ItineraryBundle = {
    ...bundle,
    accommodations: bundle.accommodations.map((a) => {
      const e = payload.accommodations[a.id]
      if (!e) return a
      return {
        ...a,
        ...(e.confirmationNumber ? { confirmationNumber: e.confirmationNumber } : {}),
        ...(e.notes ? { bookingNotes: e.notes } : {}),
        ...(e.attachments ? { bookingScreenshots: e.attachments } : {}),
        ...(e.cost
          ? { cost: e.cost, costCurrency: normalizeBookingCurrency(e.costCurrency) }
          : {}),
      }
    }),
  }
  if (bundle.carRentals) {
    merged.carRentals = bundle.carRentals.map((c) => {
      const e = payload.carRentals[c.id]
      if (!e) return c
      return {
        ...c,
        confirmationNumber: e.confirmationNumber ?? c.confirmationNumber ?? '',
        ...(e.notes ? { notes: e.notes } : {}),
        ...(e.attachments ? { screenshots: e.attachments } : {}),
        ...(e.cost
          ? { cost: e.cost, costCurrency: normalizeBookingCurrency(e.costCurrency) }
          : {}),
      }
    })
  }
  if (bundle.shinkansenBookings) {
    merged.shinkansenBookings = bundle.shinkansenBookings.map((t) => {
      const e = payload.shinkansen[t.id]
      if (!e) return t
      return {
        ...t,
        confirmationNumber: e.confirmationNumber ?? t.confirmationNumber ?? '',
        ...(e.notes ? { notes: e.notes } : {}),
        ...(e.attachments ? { screenshots: e.attachments } : {}),
        ...(e.cost
          ? { cost: e.cost, costCurrency: normalizeBookingCurrency(e.costCurrency) }
          : {}),
      }
    })
  }
  return merged
}

function parsePayload(json: string): BookingSecretsPayload {
  const parsed = JSON.parse(json) as Partial<BookingSecretsPayload>
  return {
    v: 1,
    accommodations: parsed.accommodations ?? {},
    carRentals: parsed.carRentals ?? {},
    shinkansen: parsed.shinkansen ?? {},
  }
}

/** True for an Admin draft whose envelope was opened into plain fields. */
export function isOpenedBundle(bundle: ItineraryBundle): boolean {
  return typeof bundle.bookingSecrets?.openedJson === 'string'
}

/** True when the bundle carries sealed private details that need the passcode. */
export function isSealedBundle(bundle: ItineraryBundle): boolean {
  return Boolean(bundle.bookingSecrets) && !isOpenedBundle(bundle)
}

/**
 * Comparison form used by `bundlesHaveSameContent`: an opened draft whose
 * secrets are unchanged compares equal to the sealed bundle it came from.
 */
export function toComparableBundle(bundle: ItineraryBundle): ItineraryBundle {
  const env = bundle.bookingSecrets
  if (!env || typeof env.openedJson !== 'string') return bundle
  const json = canonicalSecretsJson(extractBookingSecrets(bundle))
  const { openedJson, ...sealedEnv } = env
  const stripped = stripBookingSecrets(bundle)
  if (json === openedJson) return { ...stripped, bookingSecrets: sealedEnv }
  // Secrets changed: never equal to any sealed bundle
  return {
    ...stripped,
    bookingSecrets: { ...sealedEnv, ciphertext: `pending:${json}` },
  }
}

/** Decrypts a sealed envelope into the secrets payload. */
export async function decryptBookingSecrets(
  envelope: EncryptedBookingSecrets,
  dataKey: CryptoKey,
): Promise<BookingSecretsPayload> {
  const json = await decryptJsonText(
    dataKey,
    envelope.keyId,
    envelope.iv,
    envelope.ciphertext,
  )
  return parsePayload(json)
}

/**
 * Admin Studio: turns a sealed bundle into an editable "opened" draft.
 * Returns the bundle unchanged if it isn't sealed.
 */
export async function openBookingSecrets(
  bundle: ItineraryBundle,
  dataKey: CryptoKey,
): Promise<ItineraryBundle> {
  const env = bundle.bookingSecrets
  if (!env || typeof env.openedJson === 'string') return bundle
  const payload = await decryptBookingSecrets(env, dataKey)
  const merged = mergeBookingSecrets(bundle, payload)
  return {
    ...merged,
    bookingSecrets: {
      ...env,
      openedJson: canonicalSecretsJson(extractBookingSecrets(merged)),
    },
  }
}

export class BookingLockError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BookingLockError'
  }
}

/**
 * Produces the PUBLISHABLE bundle:
 * - No family passcode yet → returned as-is (legacy plain mode; Admin nudges).
 * - Passcode set → every attachment must already be encrypted; private details
 *   are moved into a fresh (or re-used, if unchanged) encrypted envelope.
 * Throws `BookingLockError` when that is impossible.
 */
export async function sealBookingSecrets(
  bundle: ItineraryBundle,
): Promise<ItineraryBundle> {
  const lock = bundle.familyLock
  if (!lock) {
    if (bundle.bookingSecrets) {
      throw new BookingLockError(
        'This itinerary has locked booking details but no family passcode settings. Pull the latest version from GitHub before publishing.',
      )
    }
    return bundle
  }

  const unlockedCount = countUnencryptedBookingAttachments(bundle)
  if (unlockedCount > 0) {
    throw new BookingLockError(
      `${unlockedCount} booking file${unlockedCount === 1 ? ' is' : 's are'} not locked yet, so publishing was stopped to keep ${unlockedCount === 1 ? 'it' : 'them'} private. Open Publish & Sync → Family Passcode and tap "Lock existing booking files" (or remove ${unlockedCount === 1 ? 'that file' : 'those files'}), then publish again.`,
    )
  }

  const payload = extractBookingSecrets(bundle)
  const json = canonicalSecretsJson(payload)
  const env = bundle.bookingSecrets
  const stripped = stripBookingSecrets(bundle)
  delete stripped.bookingSecrets

  if (env && typeof env.openedJson !== 'string') {
    // Sealed draft on a device that hasn't entered the passcode
    if (!isSecretsPayloadEmpty(payload)) {
      throw new BookingLockError(
        'Booking details are locked on this device, so new confirmation numbers, notes or files can\'t be saved. Enter the family passcode in Publish & Sync → Family Passcode first.',
      )
    }
    return { ...stripped, bookingSecrets: env }
  }

  if (isSecretsPayloadEmpty(payload)) return stripped

  const dataKey = getActiveFamilyKey(lock)
  if (!dataKey) {
    throw new BookingLockError(
      'This device needs the family passcode before it can lock booking details. Enter it in Publish & Sync → Family Passcode, then publish again.',
    )
  }

  if (env && env.openedJson === json && env.keyId === lock.keyId) {
    const { openedJson: _local, ...reuse } = env
    return { ...stripped, bookingSecrets: reuse }
  }

  const { iv, ciphertext } = await encryptJsonText(dataKey, lock.keyId, json)
  return {
    ...stripped,
    bookingSecrets: { version: 1, keyId: lock.keyId, iv, ciphertext },
  }
}

/**
 * Final privacy check on the exact bundle about to be committed to GitHub.
 * Throws if anything private would be published in plain text.
 */
export function assertBundleSafeToPublish(bundle: ItineraryBundle): void {
  if (bundle.bookingSecrets && typeof bundle.bookingSecrets.openedJson === 'string') {
    throw new BookingLockError(
      'Internal safety check: unlocked booking details were about to be published. Nothing was published.',
    )
  }
  if (!bundle.familyLock) return
  if (hasPlaintextBookingSecrets(bundle)) {
    throw new BookingLockError(
      'Safety check: booking confirmation numbers, notes or files were about to be published without encryption. Nothing was published.',
    )
  }
}
