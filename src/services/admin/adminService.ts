import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  deleteField,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type {
  AdminAppConfig,
  AdminAuditLog,
  BannedUserRecord,
  Conversation,
  UploadedFileRecord,
  UserPublicProfile,
} from '../../types/chatly';

export const ADMIN_USERNAME = 'elecgic';

export interface AdminOverviewStats {
  totalUsers: number;
  onlineUsers: number;
  totalConversations: number;
  totalGroups: number;
  totalCalls: number;
  totalBanned: number;
  totalFiles: number;
  totalStorageBytes: number;
}

export async function verifyIsAdminUid(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'usernames', ADMIN_USERNAME));
    return snap.exists() && snap.data()?.uid === uid;
  } catch {
    return false;
  }
}

export function isBanActive(record?: BannedUserRecord | null): boolean {
  if (!record) return false;
  if (record.expiresAt && typeof record.expiresAt.toMillis === 'function') {
    return record.expiresAt.toMillis() > Date.now();
  }
  return true;
}

export function formatBanSecondsLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return 'PERM';
  if (safe < 60) return `${safe}s`;
  if (safe < 3600) {
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }
  if (safe < 86400) {
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    if (s > 0 && h < 2) return `${h}h ${m}m ${s}s`;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(safe / 86400);
  const h = Math.floor((safe % 86400) / 3600);
  return h > 0 ? `${d}d ${h}h` : `${d}d`;
}

export function formatBanDurationRemaining(record?: BannedUserRecord | null): string {
  if (!record) return '';
  if (!record.expiresAt || typeof record.expiresAt.toMillis !== 'function') {
    return 'PERM';
  }
  const diffMs = record.expiresAt.toMillis() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalSeconds = Math.ceil(diffMs / 1000);
  return `${formatBanSecondsLabel(totalSeconds)} left`;
}

export async function getBannedRecord(uid: string): Promise<BannedUserRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'bannedUsers', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as BannedUserRecord;
    if (!isBanActive(data)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function logAdminAction(params: {
  actorUid: string;
  action: string;
  targetId?: string;
  targetLabel?: string;
  details?: string;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      actorUid: params.actorUid,
      action: params.action.slice(0, 60),
      createdAt: serverTimestamp(),
    };
    if (params.targetId) payload.targetId = params.targetId.slice(0, 128);
    if (params.targetLabel) payload.targetLabel = params.targetLabel.slice(0, 120);
    if (params.details) payload.details = params.details.slice(0, 400);
    await addDoc(collection(db, 'adminLogs'), payload);
  } catch (err) {
    console.warn('Admin audit log write skipped:', err);
  }
}

export async function fetchAllUsersAdmin(maxUsers = 150): Promise<UserPublicProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(Math.min(maxUsers, 150)));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserPublicProfile)
      .sort((a, b) => {
        const at = a.createdAt?.toMillis?.() || 0;
        const bt = b.createdAt?.toMillis?.() || 0;
        return bt - at;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchBannedUsersAdmin(): Promise<BannedUserRecord[]> {
  try {
    const q = query(collection(db, 'bannedUsers'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as BannedUserRecord)
      .sort((a, b) => (b.bannedAt?.toMillis?.() || 0) - (a.bannedAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bannedUsers');
  }
}

export async function fetchConversationsAdmin(maxCount = 200): Promise<Conversation[]> {
  try {
    const q = query(collection(db, 'conversations'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'conversations');
  }
}

export async function fetchUploadedFilesAdmin(maxCount = 200): Promise<UploadedFileRecord[]> {
  try {
    const q = query(collection(db, 'uploadedFiles'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UploadedFileRecord, 'id'>) }))
      .sort((a, b) => (b.size || 0) - (a.size || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'uploadedFiles');
  }
}

export async function fetchAdminLogs(maxCount = 100): Promise<AdminAuditLog[]> {
  try {
    const q = query(
      collection(db, 'adminLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminLogs');
  }
}

export async function fetchCallsCountAdmin(): Promise<number> {
  try {
    const agg = await getCountFromServer(collection(db, 'calls'));
    return agg.data().count;
  } catch {
    return 0;
  }
}

export async function fetchAdminConfig(): Promise<AdminAppConfig> {
  const fallback: AdminAppConfig = {
    maintenanceMode: false,
    maintenanceMessage: '',
    minDesktopVersion: '1.0.0',
    desktopDownloadUrl: '',
    updatedBy: '',
    updatedAt: null,
  };
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'app'));
    if (!snap.exists()) return fallback;
    return { ...fallback, ...(snap.data() as Partial<AdminAppConfig>) };
  } catch {
    return fallback;
  }
}

export async function fetchPublicDesktopDownloadUrl(): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'app'));
    if (!snap.exists()) return '';
    const raw = snap.data()?.desktopDownloadUrl;
    if (typeof raw !== 'string') return '';
    const clean = raw.trim();
    return /^https?:\/\//i.test(clean) ? clean : '';
  } catch {
    return '';
  }
}

export async function saveAdminConfig(
  actorUid: string,
  config: Pick<
    AdminAppConfig,
    'maintenanceMode' | 'maintenanceMessage' | 'minDesktopVersion' | 'desktopDownloadUrl'
  >
): Promise<void> {
  const cleanUrl = config.desktopDownloadUrl.trim();
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Download URL must start with http:// or https://');
  }
  try {
    await setDoc(doc(db, 'adminConfig', 'app'), {
      maintenanceMode: Boolean(config.maintenanceMode),
      maintenanceMessage: config.maintenanceMessage.trim().slice(0, 300),
      minDesktopVersion: (config.minDesktopVersion.trim() || '1.0.0').slice(0, 32),
      desktopDownloadUrl: cleanUrl.slice(0, 500),
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction({
      actorUid,
      action: 'update_config',
      targetId: 'app',
      targetLabel: 'System Config',
      details: `maintenance=${config.maintenanceMode}, desktopMin=${config.minDesktopVersion || '1.0.0'}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'adminConfig/app');
  }
}

export async function banUserAdmin(
  actorUid: string,
  target: UserPublicProfile,
  reason: string,
  durationSeconds = 0
): Promise<void> {
  const trimmedReason = reason.trim().slice(0, 300) || 'Banned by administrator.';
  const normalizedSeconds =
    Number.isFinite(durationSeconds) && durationSeconds > 0
      ? Math.min(Math.round(durationSeconds), 315_360_000)
      : 0;
  const expiresAt =
    normalizedSeconds > 0
      ? Timestamp.fromMillis(Date.now() + normalizedSeconds * 1000)
      : null;
  const durationLabel = formatBanSecondsLabel(normalizedSeconds);

  try {
    await setDoc(doc(db, 'bannedUsers', target.uid), {
      uid: target.uid,
      username: target.username.slice(0, 24),
      displayName: target.displayName.slice(0, 60),
      reason: trimmedReason,
      bannedBy: actorUid,
      bannedAt: serverTimestamp(),
      durationSeconds: normalizedSeconds,
      expiresAt,
    });
    await logAdminAction({
      actorUid,
      action: 'ban_user',
      targetId: target.uid,
      targetLabel: `@${target.username}`,
      details: `[${durationLabel}] ${trimmedReason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bannedUsers/${target.uid}`);
  }
}

export async function unbanUserAdmin(
  actorUid: string,
  targetUid: string,
  targetLabel?: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bannedUsers', targetUid));
    await logAdminAction({
      actorUid,
      action: 'unban_user',
      targetId: targetUid,
      targetLabel: targetLabel || targetUid,
      details: 'Account unbanned',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `bannedUsers/${targetUid}`);
  }
}

export async function cleanupExpiredBansAdmin(records: BannedUserRecord[]): Promise<void> {
  const expired = records.filter((r) => !isBanActive(r));
  if (expired.length === 0) return;
  await Promise.allSettled(
    expired.map((r) => deleteDoc(doc(db, 'bannedUsers', r.uid)))
  );
}

export async function clearUserNoteAndBioAdmin(
  actorUid: string,
  target: UserPublicProfile,
  clearBio: boolean
): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      statusNote: deleteField(),
      statusNoteAt: deleteField(),
      updatedAt: serverTimestamp(),
    };
    if (clearBio) {
      patch.bio = '';
    }
    await updateDoc(doc(db, 'users', target.uid), patch);
    await logAdminAction({
      actorUid,
      action: clearBio ? 'clear_note_bio' : 'clear_status_note',
      targetId: target.uid,
      targetLabel: `@${target.username}`,
      details: clearBio ? 'Cleared status note and bio' : 'Cleared 24h status note',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
  }
}

export async function deleteConversationAdmin(
  actorUid: string,
  conv: Conversation
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', conv.id));
    await logAdminAction({
      actorUid,
      action: 'delete_conversation',
      targetId: conv.id,
      targetLabel: conv.groupName || `${conv.type} (${conv.participants.length} members)`,
      details: `Removed ${conv.type} conversation`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${conv.id}`);
  }
}

export async function deleteUploadedFileAdmin(
  actorUid: string,
  file: UploadedFileRecord
): Promise<void> {
  try {
    const chunksSnap = await getDocs(collection(db, 'uploadedFiles', file.id, 'chunks'));
    const batch = writeBatch(db);
    chunksSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'uploadedFiles', file.id));
    await batch.commit();
    await logAdminAction({
      actorUid,
      action: 'delete_file',
      targetId: file.id,
      targetLabel: file.name,
      details: `Freed ${file.size} bytes (${file.chunkCount} chunks)`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `uploadedFiles/${file.id}`);
  }
}

export async function sendBroadcastNotificationAdmin(params: {
  actorUid: string;
  recipientUids: string[];
  title: string;
  content: string;
}): Promise<number> {
  const cleanTitle = params.title.trim().slice(0, 120);
  const cleanContent = params.content.trim().slice(0, 400);
  if (!cleanTitle || !cleanContent) {
    throw new Error('Title and message are required.');
  }
  const uniqueUids = Array.from(new Set(params.recipientUids.filter(Boolean)));
  if (uniqueUids.length === 0) return 0;

  try {
    // Firestore writeBatch limit is 500 operations; chunk safely at 400.
    const chunkSize = 400;
    for (let i = 0; i < uniqueUids.length; i += chunkSize) {
      const slice = uniqueUids.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const uid of slice) {
        const ref = doc(collection(db, 'notifications'));
        batch.set(ref, {
          userId: uid,
          senderId: params.actorUid,
          type: 'system',
          title: cleanTitle,
          content: cleanContent,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await logAdminAction({
      actorUid: params.actorUid,
      action: 'broadcast_notification',
      targetLabel: `${uniqueUids.length} users`,
      details: `${cleanTitle} — ${cleanContent}`,
    });
    return uniqueUids.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'notifications');
  }
}
