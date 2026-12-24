import { isValidPinFormat } from './appLock';
import type { UserSettings } from '../types/chatly';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashHiddenPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`chatly-hidden:${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function hasHiddenChatPin(settings?: Partial<UserSettings> | null): boolean {
  return Boolean(
    settings?.hiddenChatPinSalt &&
      typeof settings.hiddenChatPinSalt === 'string' &&
      settings.hiddenChatPinSalt.length >= 8 &&
      settings?.hiddenChatPinHash &&
      typeof settings.hiddenChatPinHash === 'string' &&
      settings.hiddenChatPinHash.length >= 32
  );
}

export async function createHiddenChatPinFields(
  pin: string
): Promise<{ hiddenChatPinSalt: string; hiddenChatPinHash: string }> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const hiddenChatPinSalt = bytesToHex(saltBytes);
  const hiddenChatPinHash = await hashHiddenPin(pin, hiddenChatPinSalt);
  return { hiddenChatPinSalt, hiddenChatPinHash };
}

export async function verifyHiddenChatPin(
  pin: string,
  settings?: Partial<UserSettings> | null
): Promise<boolean> {
  if (!hasHiddenChatPin(settings)) return false;
  if (!isValidPinFormat(pin)) return false;
  const computed = await hashHiddenPin(pin, settings!.hiddenChatPinSalt!);
  return computed === settings!.hiddenChatPinHash;
}
