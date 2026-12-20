import { deleteUser, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/config';
import { logAdminAction } from '../admin/adminService';
import type {
  AccountDeletionRecord,
  Conversation,
  UserPublicProfile,
} from '../../types/chatly';

export const ACCOUNT_DELETION_GRACE_MS = 24 * 60 * 60 * 1000;

export function isDeletionExpired(record?: AccountDeletionRecord | null): boolean {
  if (!record || !record.scheduledDeleteAt || typeof record.scheduledDeleteAt.toMillis !== 'function') {
    return false;
  }
  return record.scheduledDeleteAt.toMillis() <= Date.now();
}

export function formatDeletionRemaining(
  record: AccountDeletionRecord,
  isVi: boolean
): string {
  const targetMs = record.scheduledDeleteAt?.toMillis?.() || 0;
  const diffMs = Math.max(0, targetMs - Date.now());
  if (diffMs <= 0) {
    return isVi ? 'Đã đến hạn xóa' : 'Ready for purge';
  }
  const totalSec = Math.ceil(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (hours > 0) {
    return isVi ? `${hours}g ${minutes}p` : `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return isVi ? `${minutes}p ${seconds}s` : `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

async function fetchDeletionNoticeReason(uid: string): Promise<string | undefined> {
  try {
    const snap = await getDoc(doc(db, 'accountDeletions', uid, 'private', 'notice'));
    if (!snap.exists()) return undefined;
    const raw = snap.data()?.reason;
    return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function subscribeOwnAccountDeletion(
  uid: string,
  callback: (record: AccountDeletionRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'accountDeletions', uid),
    async (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data() as AccountDeletionRecord;
      if (data.deletedBy === 'admin' || data.hasNotice) {
        const reason = await fetchDeletionNoticeReason(uid);
        callback({ ...data, reason });
        return;
      }
      callback(data);
    },
    () => {
      callback(null);
    }
  );
}

export async function verifyOwnEmailForDeletion(params: {
  email: string;
  otp: string;
}): Promise<string> {
  const resp = await fetch('/api/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email.trim(),
      otp: params.otp.trim(),
    }),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.verified) {
    throw new Error(data?.message || 'Invalid verification code.');
  }
  return String(data.verificationProof || '');
}

export async function scheduleSelfAccountDeletion(
  uid: string,
  profile: Pick<UserPublicProfile, 'username' | 'displayName'>
): Promise<void> {
  const scheduledDeleteAt = Timestamp.fromMillis(Date.now() + ACCOUNT_DELETION_GRACE_MS);
  try {
    await setDoc(doc(db, 'accountDeletions', uid), {
      uid,
      username: (profile.username || '').slice(0, 24),
      displayName: (profile.displayName || '').slice(0, 60),
      deletedBy: 'self',
      hasNotice: false,
      requestedBy: uid,
      requestedAt: serverTimestamp(),
      scheduledDeleteAt,
      purged: false,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `accountDeletions/${uid}`);
  }
}

export async function cancelSelfAccountDeletion(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'accountDeletions', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `accountDeletions/${uid}`);
  }
}

export async function scheduleAdminAccountDeletion(
  actorUid: string,
  target: UserPublicProfile,
  message?: string
): Promise<void> {
  const cleanMessage = (message ?? '').trim().slice(0, 400);
  const scheduledDeleteAt = Timestamp.fromMillis(Date.now() + ACCOUNT_DELETION_GRACE_MS);
  try {
    await setDoc(doc(db, 'accountDeletions', target.uid), {
      uid: target.uid,
      username: (target.username || '').slice(0, 24),
      displayName: (target.displayName || '').slice(0, 60),
      deletedBy: 'admin',
      hasNotice: Boolean(cleanMessage),
      requestedBy: actorUid,
      requestedAt: serverTimestamp(),
      scheduledDeleteAt,
      purged: false,
    });

    const noticeRef = doc(db, 'accountDeletions', target.uid, 'private', 'notice');
    if (cleanMessage) {
      await setDoc(noticeRef, {
        reason: cleanMessage,
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(noticeRef).catch(() => {});
    }

    await logAdminAction({
      actorUid,
      action: 'schedule_delete_user',
      targetId: target.uid,
      targetLabel: `@${target.username}`,
      details: cleanMessage
        ? `Scheduled 24h account deletion: ${cleanMessage}`
        : 'Scheduled 24h account deletion',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `accountDeletions/${target.uid}`);
  }
}

export async function cancelAdminAccountDeletion(
  actorUid: string,
  target: UserPublicProfile
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'accountDeletions', target.uid, 'private', 'notice')).catch(() => {});
    await deleteDoc(doc(db, 'accountDeletions', target.uid));
    await logAdminAction({
      actorUid,
      action: 'cancel_delete_user',
      targetId: target.uid,
      targetLabel: `@${target.username}`,
      details: 'Cancelled scheduled account deletion',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `accountDeletions/${target.uid}`);
  }
}

export async function fetchAllAccountDeletionsAdmin(): Promise<AccountDeletionRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'accountDeletions'), limit(150)));
    const records = snap.docs.map((d) => d.data() as AccountDeletionRecord);
    const enriched = await Promise.all(
      records.map(async (rec) => {
        if (rec.hasNotice || rec.deletedBy === 'admin') {
          const reason = await fetchDeletionNoticeReason(rec.uid);
          return { ...rec, reason };
        }
        return rec;
      })
    );
    return enriched.sort(
      (a, b) => (b.requestedAt?.toMillis?.() || 0) - (a.requestedAt?.toMillis?.() || 0)
    );
  } catch {
    return [];
  }
}

async function purgeDirectoryEntry(targetUid: string): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/auth/purge-directory', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ targetUid }),
    });
  } catch {
    // non-fatal
  }
}

async function removeUserFromConversation(
  conv: Conversation,
  targetUid: string,
  includePurgedMarker: boolean
): Promise<void> {
  if (conv.type === 'direct') {
    await deleteDoc(doc(db, 'conversations', conv.id)).catch(() => {});
    return;
  }

  const remaining = conv.participants.filter((id) => id !== targetUid);
  if (remaining.length === 0) {
    await deleteDoc(doc(db, 'conversations', conv.id)).catch(() => {});
    return;
  }

  let remainingAdmins = conv.adminIds.filter((id) => id !== targetUid);
  if (remainingAdmins.length === 0) {
    remainingAdmins = [remaining[0]];
  }

  const patch: Record<string, unknown> = {
    participants: remaining,
    adminIds: remainingAdmins,
    updatedAt: serverTimestamp(),
  };
  if (conv.createdBy === targetUid) {
    patch.createdBy = remainingAdmins[0];
  }
  if (includePurgedMarker) {
    patch.lastPurgedUid = targetUid;
  }

  await updateDoc(doc(db, 'conversations', conv.id), patch).catch(() => {});
  await deleteDoc(doc(db, 'conversations', conv.id, 'members', targetUid)).catch(() => {});
}

export async function executeExpiredAccountPurge(
  targetUid: string,
  options: {
    mode: 'self' | 'admin';
    actorUid?: string;
    usernameLowercase?: string;
  }
): Promise<void> {
  let usernameLower = (options.usernameLowercase || '').trim().toLowerCase();
  if (!usernameLower) {
    try {
      const userSnap = await getDoc(doc(db, 'users', targetUid));
      if (userSnap.exists()) {
        usernameLower = String(userSnap.data()?.usernameLowercase || '').toLowerCase();
      }
    } catch {
      // ignore
    }
  }
  if (!usernameLower) {
    try {
      const delSnap = await getDoc(doc(db, 'accountDeletions', targetUid));
      if (delSnap.exists()) {
        usernameLower = String(delSnap.data()?.username || '').toLowerCase();
      }
    } catch {
      // ignore
    }
  }

  // 1. Delete all direct chats with anyone & leave all groups
  try {
    const convSnap = await getDocs(
      query(
        collection(db, 'conversations'),
        where('participants', 'array-contains', targetUid),
        limit(200)
      )
    );
    await Promise.allSettled(
      convSnap.docs.map((d) => {
        const conv = { id: d.id, ...(d.data() as Omit<Conversation, 'id'>) };
        return removeUserFromConversation(conv, targetUid, true);
      })
    );
  } catch {
    // continue cleanup
  }

  // 2. Delete user subcollections (sessions, blockedUsers, private/info)
  await deleteDoc(doc(db, 'users', targetUid, 'private', 'info')).catch(() => {});

  for (const subCol of ['sessions', 'blockedUsers'] as const) {
    try {
      const subSnap = await getDocs(collection(db, 'users', targetUid, subCol));
      if (!subSnap.empty) {
        const batch = writeBatch(db);
        subSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      // ignore
    }
  }

  // 3. Delete username reservation & public profile
  if (usernameLower) {
    await deleteDoc(doc(db, 'usernames', usernameLower)).catch(() => {});
  }
  await deleteDoc(doc(db, 'users', targetUid)).catch(() => {});

  if (options.mode === 'admin') {
    await deleteDoc(doc(db, 'bannedUsers', targetUid)).catch(() => {});
    await deleteDoc(doc(db, 'kickedUsers', targetUid)).catch(() => {});
  }

  // 4. Mark deletion record as purged (keeps Firebase Auth re-entry blocked if deleteUser requires recent login)
  await updateDoc(doc(db, 'accountDeletions', targetUid), {
    purged: true,
    purgedAt: serverTimestamp(),
  }).catch(() => {});

  // 5. Purge server directory mapping so username & email are freed
  await purgeDirectoryEntry(targetUid);

  if (options.mode === 'admin' && options.actorUid) {
    await logAdminAction({
      actorUid: options.actorUid,
      action: 'purge_deleted_user',
      targetId: targetUid,
      targetLabel: usernameLower ? `@${usernameLower}` : targetUid,
      details: '24h grace period elapsed; purged profile, direct chats, and group memberships',
    });
  }

  // 6. If executed by the signed-in owner, delete Firebase Auth account or sign out
  if (options.mode === 'self' && auth.currentUser?.uid === targetUid) {
    try {
      await deleteUser(auth.currentUser);
    } catch {
      await signOut(auth).catch(() => {});
    }
  }
}

export async function sweepExpiredDeletionsAdmin(
  actorUid: string,
  records: AccountDeletionRecord[]
): Promise<number> {
  const expired = records.filter((r) => !r.purged && isDeletionExpired(r));
  if (expired.length === 0) return 0;
  for (const rec of expired) {
    await executeExpiredAccountPurge(rec.uid, {
      mode: 'admin',
      actorUid,
      usernameLowercase: rec.username?.toLowerCase(),
    });
  }
  return expired.length;
}

export async function sweepExpiredDeletionsForPartner(
  currentUid: string,
  conversations: Conversation[]
): Promise<void> {
  if (!currentUid || conversations.length === 0) return;
  try {
    const snap = await getDocs(query(collection(db, 'accountDeletions'), limit(150)));
    const expiredUids = new Set<string>();
    snap.docs.forEach((d) => {
      const rec = d.data() as AccountDeletionRecord;
      if (isDeletionExpired(rec) && rec.uid !== currentUid) {
        expiredUids.add(rec.uid);
      }
    });
    if (expiredUids.size === 0) return;

    const tasks: Promise<void>[] = [];
    for (const conv of conversations) {
      for (const participantUid of conv.participants) {
        if (expiredUids.has(participantUid)) {
          tasks.push(removeUserFromConversation(conv, participantUid, true));
        }
      }
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  } catch {
    // non-blocking background sweep
  }
}
