const STORAGE_PREFIX = 'chatly_active_profile_';

function storageKey(ownerUid: string): string {
  return `${STORAGE_PREFIX}${ownerUid}`;
}

export function getActiveProfileId(ownerUid?: string | null): string | null {
  if (!ownerUid || typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(storageKey(ownerUid));
    if (val && /^[a-zA-Z0-9_-]{1,128}$/.test(val)) {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function setActiveProfileId(ownerUid: string, profileId: string): void {
  if (!ownerUid || !profileId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(ownerUid), profileId);
  } catch {
    // ignore storage errors
  }
}

export function clearActiveProfileId(ownerUid?: string | null): void {
  if (!ownerUid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(storageKey(ownerUid));
  } catch {
    // ignore storage errors
  }
}

export function createSubProfileId(ownerUid: string): string {
  const safeOwnerPrefix = ownerUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'acct';
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  return `sub_${safeOwnerPrefix}_${rand}`;
}

export function isSubProfileId(profileId?: string | null, ownerUid?: string | null): boolean {
  return Boolean(profileId && ownerUid && profileId !== ownerUid);
}
