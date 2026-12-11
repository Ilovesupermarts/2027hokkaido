/**
 * Family passcode + client-side encryption for private booking data.
 *
 * WHY: the GitHub repository is public (free GitHub Pages) and Google Drive
 * "Anyone with the link" files are only as private as their link. So booking
 * details (confirmation numbers, notes) and booking files (screenshots, PDFs)
 * are encrypted IN THE BROWSER before they ever leave the device. GitHub and
 * Google Drive only ever store ciphertext.
 *
 * HOW (WebCrypto only, no dependencies):
 *
 *   family passcode ──PBKDF2-SHA256 (600k iterations, random 16-byte salt)──▶ KEK
 *   random AES-GCM-256 "trip data key" ──AES-GCM wrap with KEK──▶ wrappedKey
 *
 *   Every booking file and the booking-details envelope are encrypted with the
 *   trip data key (AES-GCM, fresh random 12-byte IV per encryption).
 *
 * Published in `ItineraryBundle.familyLock` (all NON-secret): salt, iteration
 * count, wrapped key + its IV, a key id, and a key-check ciphertext (verifier).
 * The passcode itself is NEVER stored or published anywhere.
 *
 * A wrong passcode derives a different KEK, so AES-GCM unwrapping fails its
 * authentication tag — that is how a wrong passcode is detected. The key-check
 * ciphertext additionally lets a device confirm that a key it remembered still
 * belongs to the current lock (e.g. after a "full re-lock").
 *
 * Remembering a device: after a successful unlock the unwrapped data key is
 * stored as a NON-EXTRACTABLE CryptoKey in IndexedDB (never the passcode, and
 * the raw key bytes can't be read back out by scripts).
 */

import type { FamilyLockInfo } from '../types/itinerary'

export const FAMILY_LOCK_PBKDF2_ITERATIONS = 600_000
const FAMILY_LOCK_CHANGED_EVENT = 'hokkaido2027:family-lock-changed'
const KEY_CHECK_PLAINTEXT = 'hokkaido2027-family-lock-key-check-v1'
const SECRETS_AAD_PREFIX = 'hokkaido2027-booking-secrets-v1:'

/** File header for encrypted booking files: "HK27" + format version 1. */
const FILE_MAGIC = new Uint8Array([0x48, 0x4b, 0x32, 0x37, 0x01])
const IV_BYTES = 12

const IDB_NAME = 'hokkaido2027-family-lock'
const IDB_STORE = 'keys'
const IDB_RECORD = 'trip-data-key'

export class WrongPasscodeError extends Error {
  constructor() {
    super("That passcode didn't work.")
    this.name = 'WrongPasscodeError'
  }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error(
      'This browser cannot unlock bookings (secure encryption is unavailable). Please open the site over https in an up-to-date browser.',
    )
  }
  return subtle
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length))
  globalThis.crypto.getRandomValues(bytes)
  return bytes
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64.replace(/\s+/g, ''))
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function utf8(text: string): Uint8Array<ArrayBuffer> {
  const encoded = textEncoder.encode(text)
  const copy = new Uint8Array(new ArrayBuffer(encoded.length))
  copy.set(encoded)
  return copy
}

/**
 * Makes passcodes forgiving for non-technical family members: capital letters,
 * extra/double spaces, and full-width (Japanese IME) characters don't matter.
 * "Blue Sky  Sapporo Ramen" === "blue sky sapporo ramen".
 */
export function normalizePasscode(passcode: string): string {
  return passcode.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Minimum passcode length the Admin Studio accepts. */
export const MIN_PASSCODE_LENGTH = 10

// ---------------------------------------------------------------------------
// Key derivation & wrapping
// ---------------------------------------------------------------------------

async function deriveKeyEncryptionKey(
  passcode: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const subtle = getSubtle()
  const baseKey = await subtle.importKey(
    'raw',
    utf8(normalizePasscode(passcode)),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  )
}

async function aesGcmEncrypt(
  key: CryptoKey,
  plaintext: Uint8Array<ArrayBuffer>,
  additionalData?: Uint8Array<ArrayBuffer>,
): Promise<{ iv: Uint8Array<ArrayBuffer>; ciphertext: Uint8Array<ArrayBuffer> }> {
  const iv = randomBytes(IV_BYTES)
  const ciphertext = await getSubtle().encrypt(
    { name: 'AES-GCM', iv, ...(additionalData ? { additionalData } : {}) },
    key,
    plaintext,
  )
  return { iv, ciphertext: new Uint8Array(ciphertext) }
}

async function aesGcmDecrypt(
  key: CryptoKey,
  iv: Uint8Array<ArrayBuffer>,
  ciphertext: Uint8Array<ArrayBuffer>,
  additionalData?: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const plaintext = await getSubtle().decrypt(
    { name: 'AES-GCM', iv, ...(additionalData ? { additionalData } : {}) },
    key,
    ciphertext,
  )
  return new Uint8Array(plaintext)
}

async function buildKeyCheck(
  dataKey: CryptoKey,
): Promise<Pick<FamilyLockInfo, 'keyCheckIv' | 'keyCheck'>> {
  const { iv, ciphertext } = await aesGcmEncrypt(dataKey, utf8(KEY_CHECK_PLAINTEXT))
  return { keyCheckIv: bytesToBase64(iv), keyCheck: bytesToBase64(ciphertext) }
}

/** True when `dataKey` is the trip data key of `lock` (verifier check). */
export async function verifyDataKey(
  lock: FamilyLockInfo,
  dataKey: CryptoKey,
): Promise<boolean> {
  try {
    const plain = await aesGcmDecrypt(
      dataKey,
      base64ToBytes(lock.keyCheckIv),
      base64ToBytes(lock.keyCheck),
    )
    return textDecoder.decode(plain) === KEY_CHECK_PLAINTEXT
  } catch {
    return false
  }
}

async function wrapDataKey(
  dataKey: CryptoKey,
  passcode: string,
  iterations: number,
): Promise<Pick<FamilyLockInfo, 'salt' | 'iterations' | 'wrapIv' | 'wrappedKey'>> {
  const salt = randomBytes(16)
  const kek = await deriveKeyEncryptionKey(passcode, salt, iterations)
  const wrapIv = randomBytes(IV_BYTES)
  const wrapped = await getSubtle().wrapKey('raw', dataKey, kek, {
    name: 'AES-GCM',
    iv: wrapIv,
  })
  return {
    salt: bytesToBase64(salt),
    iterations,
    wrapIv: bytesToBase64(wrapIv),
    wrappedKey: bytesToBase64(new Uint8Array(wrapped)),
  }
}

/**
 * Unwraps the trip data key with a passcode. Throws `WrongPasscodeError` when
 * the passcode is wrong. `extractable` is only needed by Admin Studio when it
 * re-wraps the key under a new passcode.
 */
export async function unwrapDataKey(
  lock: FamilyLockInfo,
  passcode: string,
  options?: { extractable?: boolean },
): Promise<CryptoKey> {
  const kek = await deriveKeyEncryptionKey(
    passcode,
    base64ToBytes(lock.salt),
    lock.iterations,
  )
  let dataKey: CryptoKey
  try {
    dataKey = await getSubtle().unwrapKey(
      'raw',
      base64ToBytes(lock.wrappedKey),
      kek,
      { name: 'AES-GCM', iv: base64ToBytes(lock.wrapIv) },
      { name: 'AES-GCM', length: 256 },
      Boolean(options?.extractable),
      ['encrypt', 'decrypt'],
    )
  } catch {
    // AES-GCM authentication failed → the passcode derived the wrong KEK
    throw new WrongPasscodeError()
  }
  if (!(await verifyDataKey(lock, dataKey))) throw new WrongPasscodeError()
  return dataKey
}

/** Re-imports a key as non-extractable (what we remember on a device). */
async function toNonExtractable(extractableKey: CryptoKey): Promise<CryptoKey> {
  const subtle = getSubtle()
  const raw = new Uint8Array(await subtle.exportKey('raw', extractableKey))
  try {
    return await subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
      'encrypt',
      'decrypt',
    ])
  } finally {
    raw.fill(0)
  }
}

/**
 * Creates a brand-new family lock with a NEW random trip data key (first set-up,
 * or a "full re-lock" that rotates the key). Returns the publishable lock info
 * and a non-extractable copy of the new data key.
 */
export async function createFamilyLock(
  passcode: string,
  organiserName?: string,
): Promise<{ lock: FamilyLockInfo; dataKey: CryptoKey }> {
  const subtle = getSubtle()
  const extractableKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
  const wrapped = await wrapDataKey(
    extractableKey,
    passcode,
    FAMILY_LOCK_PBKDF2_ITERATIONS,
  )
  const check = await buildKeyCheck(extractableKey)
  const lock: FamilyLockInfo = {
    version: 1,
    keyId: toHex(randomBytes(8)),
    kdf: 'PBKDF2-SHA256',
    ...wrapped,
    ...check,
    ...(organiserName?.trim() ? { organiserName: organiserName.trim() } : {}),
    updatedAt: new Date().toISOString(),
  }
  return { lock, dataKey: await toNonExtractable(extractableKey) }
}

/**
 * Changes the passcode WITHOUT changing the trip data key: the same key is
 * re-wrapped with the new passcode. Phones that already unlocked keep working.
 */
export async function rewrapFamilyLock(
  lock: FamilyLockInfo,
  currentPasscode: string,
  newPasscode: string,
  organiserName?: string,
): Promise<FamilyLockInfo> {
  const extractableKey = await unwrapDataKey(lock, currentPasscode, {
    extractable: true,
  })
  const wrapped = await wrapDataKey(
    extractableKey,
    newPasscode,
    Math.max(lock.iterations, FAMILY_LOCK_PBKDF2_ITERATIONS),
  )
  const name = organiserName?.trim() ?? lock.organiserName
  const next: FamilyLockInfo = {
    ...lock,
    ...wrapped,
    updatedAt: new Date().toISOString(),
  }
  if (name) next.organiserName = name
  else delete next.organiserName
  return next
}

// ---------------------------------------------------------------------------
// Encrypting files & JSON
// ---------------------------------------------------------------------------

/** Encrypts file bytes into the self-describing `HK27` format (magic + IV + ciphertext). */
export async function encryptFileBytes(
  dataKey: CryptoKey,
  plaintext: ArrayBuffer | Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const input = new Uint8Array(new ArrayBuffer(plaintext.byteLength))
  input.set(plaintext instanceof Uint8Array ? plaintext : new Uint8Array(plaintext))
  const { iv, ciphertext } = await aesGcmEncrypt(dataKey, input, FILE_MAGIC.slice())
  const out = new Uint8Array(
    new ArrayBuffer(FILE_MAGIC.length + iv.length + ciphertext.length),
  )
  out.set(FILE_MAGIC, 0)
  out.set(iv, FILE_MAGIC.length)
  out.set(ciphertext, FILE_MAGIC.length + iv.length)
  return out
}

export function isEncryptedFileBytes(data: ArrayBuffer | Uint8Array): boolean {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  if (bytes.length < FILE_MAGIC.length + IV_BYTES + 16) return false
  return FILE_MAGIC.every((b, i) => bytes[i] === b)
}

export async function decryptFileBytes(
  dataKey: CryptoKey,
  data: ArrayBuffer | Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  if (!isEncryptedFileBytes(bytes)) {
    throw new Error('This file is not a locked booking file.')
  }
  const iv = bytes.slice(FILE_MAGIC.length, FILE_MAGIC.length + IV_BYTES)
  const ciphertext = bytes.slice(FILE_MAGIC.length + IV_BYTES)
  try {
    return await aesGcmDecrypt(dataKey, iv, ciphertext, FILE_MAGIC.slice())
  } catch {
    throw new Error(
      'This booking file was locked with a different passcode key. Ask the trip organiser to re-upload it.',
    )
  }
}

export async function encryptJsonText(
  dataKey: CryptoKey,
  keyId: string,
  json: string,
): Promise<{ iv: string; ciphertext: string }> {
  const { iv, ciphertext } = await aesGcmEncrypt(
    dataKey,
    utf8(json),
    utf8(`${SECRETS_AAD_PREFIX}${keyId}`),
  )
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(ciphertext) }
}

export async function decryptJsonText(
  dataKey: CryptoKey,
  keyId: string,
  iv: string,
  ciphertext: string,
): Promise<string> {
  const plain = await aesGcmDecrypt(
    dataKey,
    base64ToBytes(iv),
    base64ToBytes(ciphertext),
    utf8(`${SECRETS_AAD_PREFIX}${keyId}`),
  )
  return textDecoder.decode(plain)
}

// ---------------------------------------------------------------------------
// Remembering the unlocked key on this device (IndexedDB) + active key state
// ---------------------------------------------------------------------------

interface RememberedKeyRecord {
  keyId: string
  key: CryptoKey
}

let activeKey: RememberedKeyRecord | null = null
let restorePromise: Promise<RememberedKeyRecord | null> | null = null

function emitChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FAMILY_LOCK_CHANGED_EVENT))
  }
}

export function subscribeFamilyLockChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(FAMILY_LOCK_CHANGED_EVENT, listener)
  return () => window.removeEventListener(FAMILY_LOCK_CHANGED_EVENT, listener)
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
}

async function idbRequest<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await openKeyDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, mode)
      const req = run(tx.objectStore(IDB_STORE))
      req.onsuccess = () => resolve(req.result as T)
      req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
    })
  } finally {
    db.close()
  }
}

async function readRememberedKey(): Promise<RememberedKeyRecord | null> {
  try {
    // Some private-browsing modes never answer IndexedDB: give up after 2s
    const record = await Promise.race([
      idbRequest<RememberedKeyRecord | undefined>('readonly', (store) =>
        store.get(IDB_RECORD),
      ),
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 2000)),
    ])
    if (record && typeof record.keyId === 'string' && record.key) return record
  } catch {
    // Private browsing / storage blocked: fall back to this tab's memory only
  }
  return null
}

/** The trip data key for `lock` if this device has it unlocked, else null. */
export function getActiveFamilyKey(
  lock: FamilyLockInfo | null | undefined,
): CryptoKey | null {
  if (!lock || !activeKey || activeKey.keyId !== lock.keyId) return null
  return activeKey.key
}

let currentLock: FamilyLockInfo | null = null

/**
 * Admin Studio tells this module which lock the draft uses, so uploaders can
 * fetch the matching key with `getCurrentFamilyKey()`.
 */
export function setCurrentFamilyLock(lock: FamilyLockInfo | null | undefined): void {
  const next = lock ?? null
  if (next?.keyId === currentLock?.keyId && next?.updatedAt === currentLock?.updatedAt) {
    currentLock = next
    return
  }
  currentLock = next
  emitChange()
}

export function getCurrentFamilyLock(): FamilyLockInfo | null {
  return currentLock
}

/** The trip data key for the current lock, if this device is unlocked. */
export function getCurrentFamilyKey(): CryptoKey | null {
  return getActiveFamilyKey(currentLock)
}

/** Whatever trip data key this device currently has unlocked (or null). */
export function getAnyActiveFamilyKey(): CryptoKey | null {
  return activeKey?.key ?? null
}

/**
 * Loads a previously remembered key from IndexedDB (once per page load) and
 * activates it if it matches `lock`. Resolves to true when this device is unlocked.
 */
export async function restoreRememberedFamilyKey(
  lock: FamilyLockInfo | null | undefined,
): Promise<boolean> {
  if (!lock) return false
  if (getActiveFamilyKey(lock)) return true
  if (!restorePromise) restorePromise = readRememberedKey()
  const record = await restorePromise
  if (!record || record.keyId !== lock.keyId) return false
  if (!(await verifyDataKey(lock, record.key))) return false
  if (!activeKey || activeKey.keyId !== record.keyId) {
    activeKey = record
    emitChange()
  }
  return true
}

/** Activates a key on this device and remembers it (IndexedDB) for next time. */
export async function rememberFamilyKey(
  keyId: string,
  dataKey: CryptoKey,
): Promise<boolean> {
  activeKey = { keyId, key: dataKey }
  restorePromise = Promise.resolve(activeKey)
  emitChange()
  try {
    await idbRequest('readwrite', (store) =>
      store.put({ keyId, key: dataKey } satisfies RememberedKeyRecord, IDB_RECORD),
    )
    return true
  } catch {
    return false // still unlocked for this visit, just not remembered
  }
}

/** Unlocks with the family passcode and remembers the key on this device. */
export async function unlockFamilyLock(
  lock: FamilyLockInfo,
  passcode: string,
): Promise<CryptoKey> {
  const dataKey = await unwrapDataKey(lock, passcode)
  await rememberFamilyKey(lock.keyId, dataKey)
  return dataKey
}

/** "Lock bookings on this device": forgets the remembered key. */
export async function forgetFamilyKeyOnThisDevice(): Promise<void> {
  activeKey = null
  restorePromise = Promise.resolve(null)
  try {
    await idbRequest('readwrite', (store) => store.delete(IDB_RECORD))
  } catch {
    // ignore
  }
  emitChange()
}
