import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type { ScheduledMessageRecord } from '../../types/chatly';
import { LIMITS } from '../../utils/validation';
import { resolveOwnerUid } from '../users/accountProfilesService';

export async function createScheduledMessage(params: {
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  sendAtMs: number;
}): Promise<string> {
  const cleanContent = params.content.trim().slice(0, LIMITS.MESSAGE_MAX);
  if (!cleanContent) {
    throw new Error('Message cannot be empty.');
  }
  const minTime = Date.now() + 30_000;
  if (!Number.isFinite(params.sendAtMs) || params.sendAtMs < minTime) {
    throw new Error('Scheduled time must be at least 1 minute in the future.');
  }

  const scheduledId = `sched_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const now = serverTimestamp();
  const ownerUid = await resolveOwnerUid(params.senderId);

  try {
    const payload: Record<string, unknown> = {
      id: scheduledId,
      conversationId: params.conversationId,
      senderId: params.senderId,
      senderName: (params.senderName || 'User').trim().slice(0, 60),
      content: cleanContent,
      sendAt: Timestamp.fromMillis(params.sendAtMs),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    if (ownerUid && ownerUid !== params.senderId) {
      payload.ownerUid = ownerUid;
    }
    await setDoc(doc(db, 'scheduledMessages', scheduledId), payload);
    return scheduledId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `scheduledMessages/${scheduledId}`);
  }
}

export function subscribeUserScheduledMessages(
  uid: string,
  onData: (items: ScheduledMessageRecord[]) => void,
  ownerUid?: string
): Unsubscribe {
  const isSub = Boolean(ownerUid && uid !== ownerUid);
  const q = isSub
    ? query(
        collection(db, 'scheduledMessages'),
        where('ownerUid', '==', ownerUid!),
        limit(100)
      )
    : query(
        collection(db, 'scheduledMessages'),
        where('senderId', '==', uid),
        limit(100)
      );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as Omit<ScheduledMessageRecord, 'id'>),
          id: d.id,
        }))
        .filter((item) => item.status === 'pending' && item.senderId === uid)
        .sort((a, b) => (a.sendAt?.toMillis?.() || 0) - (b.sendAt?.toMillis?.() || 0));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export async function markScheduledMessageSent(scheduledId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'scheduledMessages', scheduledId), {
      status: 'sent',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if already updated
  }
}

export async function cancelScheduledMessage(scheduledId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'scheduledMessages', scheduledId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scheduledMessages/${scheduledId}`);
  }
}

export async function deleteScheduledMessage(scheduledId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'scheduledMessages', scheduledId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `scheduledMessages/${scheduledId}`);
  }
}
