import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase/config';
import type { AccountProfile, UserPublicProfile } from '../../types/chatly';
import { DEFAULT_USER_SETTINGS } from './userService';
import { createSubProfileId } from './activeProfile';
import { LIMITS } from '../../utils/validation';

const ownerUidCache = new Map<string, string>();

export function cacheOwnerUid(profileId: string, ownerUid: string): void {
  if (profileId && ownerUid) {
    ownerUidCache.set(profileId, ownerUid);
  }
}

export async function resolveOwnerUid(profileId: string): Promise<string> {
  if (!profileId) return '';
  if (!profileId.startsWith('sub_')) {
    return profileId;
  }
  const cached = ownerUidCache.get(profileId);
  if (cached) return cached;
  try {
    const snap = await getDoc(doc(db, 'users', profileId));
    if (snap.exists()) {
      const data = snap.data() as Partial<UserPublicProfile>;
      const resolved = typeof data.ownerUid === 'string' && data.ownerUid ? data.ownerUid : profileId;
      ownerUidCache.set(profileId, resolved);
      return resolved;
    }
  } catch {
    // Fallback to profileId itself
  }
  return profileId;
}

export async function resolveOwnerUids(profileIds: string[]): Promise<string[]> {
  const unique = Array.from(new Set(profileIds.filter(Boolean)));
  const resolved = await Promise.all(unique.map((id) => resolveOwnerUid(id)));
  return Array.from(new Set(resolved.filter(Boolean)));
}

export async function listAccountProfiles(ownerUid: string): Promise<AccountProfile[]> {
  if (!ownerUid) return [];
  const path = `accountProfiles/${ownerUid}/profiles`;
  try {
    const snap = await getDocs(query(collection(db, 'accountProfiles', ownerUid, 'profiles'), limit(20)));
    const items = snap.docs.map((d) => d.data() as AccountProfile);
    items.sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0);
    });
    return items;
  } catch (error) {
    console.warn(`Failed to list ${path}:`, error);
    return [];
  }
}

export async function ensurePrimaryAccountProfile(
  ownerUid: string,
  pub: UserPublicProfile
): Promise<AccountProfile | null> {
  if (!ownerUid || !pub?.username) return null;
  const ref = doc(db, 'accountProfiles', ownerUid, 'profiles', ownerUid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as AccountProfile;
      // Keep registry metadata fresh if the user updated display name/username/avatar elsewhere
      const needsSync =
        existing.displayName !== pub.displayName ||
        existing.username !== pub.username ||
        (existing.avatar || '') !== (pub.avatar || '');
      if (needsSync) {
        const updates: Record<string, unknown> = {
          displayName: pub.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
          username: pub.username.slice(0, LIMITS.USERNAME_MAX),
          usernameLowercase: pub.usernameLowercase || pub.username.toLowerCase(),
          updatedAt: serverTimestamp(),
        };
        if (pub.avatar) {
          updates.avatar = pub.avatar.slice(0, 1000);
        }
        await updateDoc(ref, updates).catch(() => {});
      }
      return {
        ...existing,
        displayName: pub.displayName,
        username: pub.username,
        usernameLowercase: pub.usernameLowercase || pub.username.toLowerCase(),
        avatar: pub.avatar,
      };
    }

    const now = serverTimestamp();
    const payload: Record<string, unknown> = {
      profileId: ownerUid,
      ownerUid,
      displayName: pub.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
      username: pub.username.slice(0, LIMITS.USERNAME_MAX),
      usernameLowercase: (pub.usernameLowercase || pub.username.toLowerCase()).slice(0, LIMITS.USERNAME_MAX),
      isPrimary: true,
      createdAt: now,
      updatedAt: now,
    };
    if (pub.avatar) {
      payload.avatar = pub.avatar.slice(0, 1000);
    }
    await setDoc(ref, payload);
    return {
      profileId: ownerUid,
      ownerUid,
      displayName: pub.displayName,
      username: pub.username,
      usernameLowercase: pub.usernameLowercase || pub.username.toLowerCase(),
      avatar: pub.avatar,
      isPrimary: true,
      createdAt: pub.createdAt,
      updatedAt: pub.updatedAt,
    };
  } catch (error) {
    console.warn('Could not ensure primary account profile entry:', error);
    return null;
  }
}

export async function syncAccountProfileMeta(
  ownerUid: string,
  profileId: string,
  updates: { displayName?: string; username?: string; avatar?: string }
): Promise<void> {
  if (!ownerUid || !profileId) return;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
    payload.displayName = updates.displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
  }
  if (typeof updates.username === 'string' && updates.username.trim()) {
    const clean = updates.username.trim().slice(0, LIMITS.USERNAME_MAX);
    payload.username = clean;
    payload.usernameLowercase = clean.toLowerCase();
  }
  if (typeof updates.avatar === 'string') {
    payload.avatar = updates.avatar.slice(0, 1000);
  }
  try {
    await updateDoc(doc(db, 'accountProfiles', ownerUid, 'profiles', profileId), payload);
  } catch {
    // Non-fatal if registry entry isn't initialized yet
  }
}

export async function createSubAccountProfile(params: {
  ownerUid: string;
  ownerEmail: string;
  emailVerified: boolean;
  provider: 'password' | 'google.com';
  displayName: string;
  username: string;
  avatar?: string;
}): Promise<AccountProfile> {
  const cleanName = params.displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
  const cleanUsername = params.username.trim().slice(0, LIMITS.USERNAME_MAX);
  const usernameLower = cleanUsername.toLowerCase();

  if (!cleanName) {
    throw new Error('Display name is required.');
  }
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
    throw new Error('Username must be 3-24 characters using letters, numbers, or underscores.');
  }

  const usernameSnap = await getDoc(doc(db, 'usernames', usernameLower));
  if (usernameSnap.exists()) {
    throw new Error('This username is already taken. Please choose another.');
  }

  const existing = await listAccountProfiles(params.ownerUid);
  if (existing.length >= 10) {
    throw new Error('You can create up to 10 accounts per email.');
  }

  const subId = createSubProfileId(params.ownerUid);
  const now = serverTimestamp();
  const batch = writeBatch(db);

  const publicDoc: Record<string, unknown> = {
    uid: subId,
    ownerUid: params.ownerUid,
    displayName: cleanName,
    displayNameLowercase: cleanName.toLowerCase(),
    username: cleanUsername,
    usernameLowercase: usernameLower,
    bio: '',
    isOnline: true,
    lastSeen: now,
    privacyOnlineStatus: 'everyone',
    privacyLastSeen: 'everyone',
    privacyReadReceipts: true,
    privacyAllowMessages: 'everyone',
    privacyAllowCalls: 'everyone',
    privacyFriendRequests: 'everyone',
    createdAt: now,
    updatedAt: now,
  };
  const safeAvatar = params.avatar?.trim().slice(0, 1000) || '';
  if (safeAvatar) {
    publicDoc.avatar = safeAvatar;
  }

  const registryDoc: Record<string, unknown> = {
    profileId: subId,
    ownerUid: params.ownerUid,
    displayName: cleanName,
    username: cleanUsername,
    usernameLowercase: usernameLower,
    isPrimary: false,
    createdAt: now,
    updatedAt: now,
  };
  if (safeAvatar) {
    registryDoc.avatar = safeAvatar;
  }

  batch.set(doc(db, 'users', subId), publicDoc);
  batch.set(doc(db, 'users', subId, 'private', 'info'), {
    uid: subId,
    ownerUid: params.ownerUid,
    email: params.ownerEmail.trim().toLowerCase(),
    emailVerified: params.emailVerified,
    provider: params.provider,
    settings: DEFAULT_USER_SETTINGS,
    updatedAt: now,
  });
  batch.set(doc(db, 'usernames', usernameLower), {
    uid: subId,
    ownerUid: params.ownerUid,
    username: cleanUsername,
    createdAt: now,
  });
  batch.set(doc(db, 'accountProfiles', params.ownerUid, 'profiles', subId), registryDoc);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `accountProfiles/${params.ownerUid}/profiles/${subId}`);
  }

  cacheOwnerUid(subId, params.ownerUid);

  const createdSnap = await getDoc(doc(db, 'accountProfiles', params.ownerUid, 'profiles', subId));
  return createdSnap.data() as AccountProfile;
}
