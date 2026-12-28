import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export const MAGIC_LINK_RELAY_COLLECTION = 'magic_link_relays';
export const MAGIC_LINK_RELAY_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAGIC_LINK_RELAY_STORAGE_KEY = 'anomah_magic_link_relay_id';

export interface MagicLinkRelayDoc {
  relayId: string;
  status: 'pending' | 'approved';
  magicLinkUrl: string;
  createdAtMs: number;
  expiresAtMs: number;
  approvedAtMs?: number;
}

export function isValidRelayIdFormat(val: unknown): val is string {
  return typeof val === 'string' && /^[a-f0-9]{32,64}$/.test(val);
}

export function generateMagicLinkRelayId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Extracts the APK relayId from either the top-level query string or a nested
 * Firebase Auth `continueUrl` parameter.
 */
export function extractRelayIdFromUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const direct = parsed.searchParams.get('relayId');
    if (isValidRelayIdFormat(direct)) return direct;

    const continueUrl = parsed.searchParams.get('continueUrl');
    if (continueUrl) {
      const nested = new URL(continueUrl);
      const nestedRelay = nested.searchParams.get('relayId');
      if (isValidRelayIdFormat(nestedRelay)) return nestedRelay;
    }
  } catch {
    // ignore malformed URLs
  }
  return null;
}

/**
 * Builds an Android custom-scheme deep link that hands control straight back
 * to the installed Anomah Chat APK (MainActivity.handleDeepLinkIntent).
 */
export function buildApkMagicLinkDeepUrl(rawMagicLinkUrl: string): string {
  try {
    const parsed = new URL(rawMagicLinkUrl);
    const search = parsed.search || '';
    return `anomahchat://open${search}`;
  } catch {
    return 'anomahchat://open';
  }
}

export function savePendingRelayIdLocal(relayId: string): void {
  try {
    localStorage.setItem(MAGIC_LINK_RELAY_STORAGE_KEY, relayId);
  } catch {
    // ignore storage limits
  }
}

export function getPendingRelayIdLocal(): string | null {
  try {
    const id = localStorage.getItem(MAGIC_LINK_RELAY_STORAGE_KEY);
    return isValidRelayIdFormat(id) ? id : null;
  } catch {
    return null;
  }
}

export function clearPendingRelayIdLocal(): void {
  try {
    localStorage.removeItem(MAGIC_LINK_RELAY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function createMagicLinkRelay(relayId: string): Promise<MagicLinkRelayDoc> {
  if (!isValidRelayIdFormat(relayId)) {
    throw new Error('Invalid relay ID format.');
  }
  const nowMs = Date.now();
  const payload: MagicLinkRelayDoc = {
    relayId,
    status: 'pending',
    magicLinkUrl: '',
    createdAtMs: nowMs,
    expiresAtMs: nowMs + MAGIC_LINK_RELAY_TTL_MS,
  };
  await setDoc(doc(db, MAGIC_LINK_RELAY_COLLECTION, relayId), payload);
  return payload;
}

export function subscribeToMagicLinkRelay(
  relayId: string,
  callbacks: {
    onApproved: (magicLinkUrl: string) => void;
    onExpired: () => void;
  }
): Unsubscribe {
  const ref = doc(db, MAGIC_LINK_RELAY_COLLECTION, relayId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        return;
      }
      const data = snap.data() as Partial<MagicLinkRelayDoc>;
      if (typeof data.expiresAtMs === 'number' && Date.now() > data.expiresAtMs) {
        callbacks.onExpired();
        return;
      }
      if (
        data.status === 'approved' &&
        typeof data.magicLinkUrl === 'string' &&
        data.magicLinkUrl.startsWith('https://') &&
        data.magicLinkUrl.includes('oobCode=')
      ) {
        callbacks.onApproved(data.magicLinkUrl);
      }
    },
    (err) => {
      console.warn('Magic link relay listener notice:', err);
    }
  );
}

export async function approveMagicLinkRelay(
  relayId: string,
  magicLinkUrl: string
): Promise<'ok' | 'expired' | 'already_used' | 'not_found' | 'invalid'> {
  if (!isValidRelayIdFormat(relayId)) return 'invalid';
  if (
    !magicLinkUrl ||
    magicLinkUrl.length > 1800 ||
    !magicLinkUrl.startsWith('https://') ||
    !magicLinkUrl.includes('oobCode=')
  ) {
    return 'invalid';
  }

  const ref = doc(db, MAGIC_LINK_RELAY_COLLECTION, relayId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    return 'not_found';
  }
  const existing = snap.data() as Partial<MagicLinkRelayDoc>;
  if (typeof existing.expiresAtMs === 'number' && Date.now() > existing.expiresAtMs) {
    return 'expired';
  }
  if (existing.status === 'approved') {
    return 'already_used';
  }

  await updateDoc(ref, {
    status: 'approved',
    magicLinkUrl,
    approvedAtMs: Date.now(),
  });
  return 'ok';
}

export async function deleteMagicLinkRelay(relayId: string): Promise<void> {
  if (!isValidRelayIdFormat(relayId)) return;
  try {
    await deleteDoc(doc(db, MAGIC_LINK_RELAY_COLLECTION, relayId));
  } catch {
    // Already deleted or expired
  }
}
