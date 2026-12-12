import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ItineraryBundle } from '../types/itinerary'
import {
  decryptBookingSecrets,
  isOpenedBundle,
  mergeBookingSecrets,
  type BookingSecretsPayload,
} from '../utils/bookingSecrets'
import { registerBundleEncryptedAttachments } from '../utils/encryptedFiles'
import {
  forgetFamilyKeyOnThisDevice,
  getActiveFamilyKey,
  restoreRememberedFamilyKey,
  subscribeFamilyLockChange,
  unlockFamilyLock,
  WrongPasscodeError,
} from '../utils/familyLock'

/**
 * - `none`: no private booking details are locked (nothing to unlock)
 * - `checking`: looking for a key this device remembered
 * - `locked`: the family passcode is needed
 * - `unlocked`: private booking details are decrypted into `viewBundle`
 */
export type FamilyLockStatus = 'none' | 'checking' | 'locked' | 'unlocked'

export interface UnlockResult {
  ok: boolean
  message?: string
  bundle?: ItineraryBundle
}

export interface FamilyBookingLock {
  status: FamilyLockStatus
  /** The bundle with private booking details merged in when unlocked. */
  viewBundle: ItineraryBundle
  organiserName: string
  /** True when "Lock bookings on this device" makes sense. */
  canLockDevice: boolean
  unlock: (passcode: string) => Promise<UnlockResult>
  lockThisDevice: () => Promise<void>
}

/**
 * Main app: unlocks the published, encrypted booking details with the family
 * passcode (or a key this device remembered) and merges them into the bundle.
 */
export function useFamilyBookingLock(bundle: ItineraryBundle): FamilyBookingLock {
  const lock = bundle.familyLock
  const envelope = bundle.bookingSecrets
  const needsKey = Boolean(lock && envelope && !isOpenedBundle(bundle))
  const [keyVersion, setKeyVersion] = useState(0)
  const [restoreDoneFor, setRestoreDoneFor] = useState<string | null>(null)
  const [secrets, setSecrets] = useState<{
    envelopeCt: string
    payload: BookingSecretsPayload
  } | null>(null)

  useEffect(
    () => subscribeFamilyLockChange(() => setKeyVersion((v) => v + 1)),
    [],
  )

  // Restore a remembered key once per lock (also lets the admin's own device
  // decrypt locked files when it previews an unlocked local draft)
  useEffect(() => {
    if (!lock) return
    let cancelled = false
    void restoreRememberedFamilyKey(lock).finally(() => {
      if (!cancelled) setRestoreDoneFor(lock.keyId)
    })
    return () => {
      cancelled = true
    }
  }, [lock])

  // Decrypt the envelope whenever a matching key is active
  useEffect(() => {
    if (!needsKey || !lock || !envelope) return
    const key = getActiveFamilyKey(lock)
    if (!key) return
    if (secrets?.envelopeCt === envelope.ciphertext) return
    let cancelled = false
    decryptBookingSecrets(envelope, key)
      .then((payload) => {
        if (!cancelled) setSecrets({ envelopeCt: envelope.ciphertext, payload })
      })
      .catch(() => {
        // Wrong/rotated key: forget it so the passcode screen shows again
        if (!cancelled) void forgetFamilyKeyOnThisDevice()
      })
    return () => {
      cancelled = true
    }
  }, [envelope, keyVersion, lock, needsKey, secrets?.envelopeCt])

  const hasKey = Boolean(lock && getActiveFamilyKey(lock))
  const secretsMatch = Boolean(
    secrets && envelope && secrets.envelopeCt === envelope.ciphertext,
  )

  let status: FamilyLockStatus
  if (!needsKey) status = isOpenedBundle(bundle) ? 'unlocked' : 'none'
  else if (hasKey && secretsMatch) status = 'unlocked'
  else if (hasKey || restoreDoneFor !== lock?.keyId) status = 'checking'
  else status = 'locked'

  const viewBundle = useMemo(() => {
    const view =
      status === 'unlocked' && needsKey && secrets
        ? mergeBookingSecrets(bundle, secrets.payload)
        : bundle
    // Register locked files BEFORE anything renders them (idempotent)
    registerBundleEncryptedAttachments(view)
    return view
  }, [bundle, needsKey, secrets, status])

  // Let StopPhotoImg / PDF viewer recognise locked files
  useEffect(() => {
    registerBundleEncryptedAttachments(viewBundle)
  }, [viewBundle])

  const unlock = useCallback(
    async (passcode: string): Promise<UnlockResult> => {
      if (!lock || !envelope) return { ok: true, bundle }
      if (!passcode.trim()) {
        return { ok: false, message: 'Please type the family passcode.' }
      }
      try {
        const key = await unlockFamilyLock(lock, passcode)
        const payload = await decryptBookingSecrets(envelope, key)
        setSecrets({ envelopeCt: envelope.ciphertext, payload })
        const merged = mergeBookingSecrets(bundle, payload)
        registerBundleEncryptedAttachments(merged)
        return { ok: true, bundle: merged }
      } catch (err) {
        if (err instanceof WrongPasscodeError) return { ok: false }
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Something went wrong while unlocking. Please try again.',
        }
      }
    },
    [bundle, envelope, lock],
  )

  const lockThisDevice = useCallback(async () => {
    setSecrets(null)
    await forgetFamilyKeyOnThisDevice()
  }, [])

  return {
    status,
    viewBundle,
    organiserName: lock?.organiserName?.trim() || 'the trip organiser',
    canLockDevice: needsKey && status === 'unlocked',
    unlock,
    lockThisDevice,
  }
}
