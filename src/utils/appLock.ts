const STORAGE_KEY = 'chatly_app_lock_v1';
const SESSION_LOCK_KEY = 'chatly_app_locked_state';
const EVENT_NAME = 'chatly-app-lock-change';

interface StoredAppLockConfig {
  salt: string;
  hash: string;
  autoLockMinutes: number; // 0 = manual only
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function readConfig(): StoredAppLockConfig | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAppLockConfig>;
    if (
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 8 &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length >= 32
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        autoLockMinutes:
          typeof parsed.autoLockMinutes === 'number' && parsed.autoLockMinutes >= 0
            ? parsed.autoLockMinutes
            : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function emitChange(): void {
  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  } catch {
    // ignore
  }
}

export function subscribeAppLockChange(listener: () => void): () => void {
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener('storage', listener);
  };
}

export function hasAppLockPin(): boolean {
  return Boolean(readConfig());
}

export function getAppLockAutoMinutes(): number {
  return readConfig()?.autoLockMinutes ?? 0;
}

export function setAppLockAutoMinutes(minutes: number): void {
  const existing = readConfig();
  if (!existing) return;
  const safe = [0, 1, 5, 15, 30].includes(minutes) ? minutes : 0;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...existing, autoLockMinutes: safe })
    );
    emitChange();
  } catch {
    // ignore
  }
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export async function setAppLockPin(pin: string, autoLockMinutes = 5): Promise<void> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const hash = await hashPinWithSalt(pin, salt);
  const safeMinutes = [0, 1, 5, 15, 30].includes(autoLockMinutes) ? autoLockMinutes : 0;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ salt, hash, autoLockMinutes: safeMinutes })
  );
  setAppLocked(false);
  emitChange();
}

export async function verifyAppLockPin(pin: string): Promise<boolean> {
  const cfg = readConfig();
  if (!cfg) return true;
  if (!isValidPinFormat(pin)) return false;
  const computed = await hashPinWithSalt(pin, cfg.salt);
  return computed === cfg.hash;
}

export function removeAppLockPin(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_LOCK_KEY);
    emitChange();
  } catch {
    // ignore
  }
}

export function isAppLocked(): boolean {
  if (!hasAppLockPin()) return false;
  try {
    return window.sessionStorage.getItem(SESSION_LOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAppLocked(locked: boolean): void {
  try {
    if (locked && hasAppLockPin()) {
      window.sessionStorage.setItem(SESSION_LOCK_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SESSION_LOCK_KEY);
    }
    emitChange();
  } catch {
    // ignore
  }
}
