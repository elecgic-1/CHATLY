import {
  collection,
  doc,
  setDoc,
  updateDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  increment,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase/config';
import type {
  ChatMessage,
  MessageAttachment,
  MessageReplyPreview,
  MessageType,
  TypingState,
} from '../../types/chatly';
import { createNotification } from '../notifications/notificationService';
import { LIMITS } from '../../utils/validation';

export function subscribeMessages(
  conversationId: string,
  pageSize: number,
  onData: (messages: ChatMessage[], oldestSnap: QueryDocumentSnapshot | null, hasMore: boolean) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    where('conversationId', '==', conversationId),
    orderBy('createdAt', 'desc'),
    limit(pageSize)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          ...(d.data() as Omit<ChatMessage, 'id'>),
          id: d.id,
        }))
        .reverse();
      const oldest = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onData(items, oldest, snap.docs.length >= pageSize);
    },
    (error) =>
      handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/messages`)
  );
}

export async function loadOlderMessages(
  conversationId: string,
  cursor: QueryDocumentSnapshot,
  pageSize = 30
): Promise<{ messages: ChatMessage[]; oldestSnap: QueryDocumentSnapshot | null; hasMore: boolean }> {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('conversationId', '==', conversationId),
      orderBy('createdAt', 'desc'),
      startAfter(cursor),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({
        ...(d.data() as Omit<ChatMessage, 'id'>),
        id: d.id,
      }))
      .reverse();
    const oldest = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      messages: items,
      oldestSnap: oldest,
      hasMore: snap.docs.length >= pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendMessage(params: {
  conversationId: string;
  senderId: string;
  senderName: string;
  participants: string[];
  content: string;
  type?: MessageType;
  attachments?: MessageAttachment[];
  replyTo?: MessageReplyPreview;
  forwarded?: boolean;
  conversationTitle?: string;
}): Promise<string> {
  const trimmed = params.content.trim().slice(0, LIMITS.MESSAGE_MAX);
  const type: MessageType = params.type || (params.attachments?.length ? params.attachments[0].kind : 'text');
  if (!trimmed && (!params.attachments || params.attachments.length === 0)) {
    throw new Error('Cannot send an empty message.');
  }

  const messageId = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 22)}`;
  const msgRef = doc(db, 'conversations', params.conversationId, 'messages', messageId);
  const convRef = doc(db, 'conversations', params.conversationId);
  const now = serverTimestamp();

  const messagePayload: Record<string, unknown> = {
    conversationId: params.conversationId,
    senderId: params.senderId,
    senderName: params.senderName.slice(0, 60),
    content: trimmed,
    type,
    readBy: [params.senderId],
    deliveredTo: [params.senderId],
    unsent: false,
    createdAt: now,
    updatedAt: now,
  };
  if (params.attachments?.length) {
    messagePayload.attachments = params.attachments.slice(0, 5);
  }
  if (params.replyTo) {
    messagePayload.replyTo = params.replyTo;
  }
  if (params.forwarded) {
    messagePayload.forwarded = true;
  }

  const previewText =
    trimmed ||
    (type === 'image'
      ? 'Sent a photo'
      : type === 'video'
        ? 'Sent a video'
        : type === 'file'
          ? `Sent a file: ${params.attachments?.[0]?.name || 'Attachment'}`
          : 'Sent a message');

  const batch = writeBatch(db);
  batch.set(msgRef, messagePayload);
  batch.update(convRef, {
    lastMessageText: previewText.slice(0, 500),
    lastMessageType: type,
    lastMessageSenderId: params.senderId,
    lastMessageAt: now,
    updatedAt: now,
  });

  for (const uid of params.participants) {
    if (uid !== params.senderId) {
      batch.update(doc(db, 'conversations', params.conversationId, 'members', uid), {
        unreadCount: increment(1),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${params.conversationId}/messages/${messageId}`);
  }

  // Clear typing status
  setTypingStatus(params.conversationId, params.senderId, params.senderName, false).catch(() => {});

  // Create notification entries for recipients
  const recipients = params.participants.filter((uid) => uid !== params.senderId);
  await Promise.all(
    recipients.map((uid) =>
      createNotification({
        userId: uid,
        senderId: params.senderId,
        type: 'message',
        title: params.conversationTitle ? `${params.senderName} in ${params.conversationTitle}` : params.senderName,
        content: previewText.slice(0, 200),
        conversationId: params.conversationId,
      }).catch(() => {})
    )
  );

  return messageId;
}

export async function markMessagesReadAndDelivered(params: {
  conversationId: string;
  currentUid: string;
  messages: ChatMessage[];
  sendReadReceipt: boolean;
}): Promise<void> {
  const needsDelivery = params.messages.filter(
    (m) => !m.pending && m.senderId !== params.currentUid && !m.deliveredTo?.includes(params.currentUid)
  );
  const needsRead = params.sendReadReceipt
    ? params.messages.filter(
        (m) => !m.pending && m.senderId !== params.currentUid && !m.readBy?.includes(params.currentUid)
      )
    : [];

  if (needsDelivery.length === 0 && needsRead.length === 0) {
    try {
      await updateDoc(doc(db, 'conversations', params.conversationId, 'members', params.currentUid), {
        unreadCount: 0,
        lastReadAt: serverTimestamp(),
      });
    } catch {
      // ignore if member doc not ready
    }
    return;
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'conversations', params.conversationId, 'members', params.currentUid), {
    unreadCount: 0,
    lastReadAt: now,
  });

  const touched = new Set<string>();
  for (const m of [...needsDelivery, ...needsRead]) {
    if (touched.has(m.id)) continue;
    touched.add(m.id);
    const msgRef = doc(db, 'conversations', params.conversationId, 'messages', m.id);
    const updateData: Record<string, unknown> = {
      deliveredTo: arrayUnion(params.currentUid),
      updatedAt: now,
    };
    if (params.sendReadReceipt) {
      updateData.readBy = arrayUnion(params.currentUid);
    }
    batch.update(msgRef, updateData);
  }

  try {
    await batch.commit();
  } catch {
    // Non-fatal background receipt sync
  }
}

export async function editMessageContent(
  conversationId: string,
  messageId: string,
  newContent: string
): Promise<void> {
  const clean = newContent.trim().slice(0, LIMITS.MESSAGE_MAX);
  if (!clean) throw new Error('Message cannot be empty.');
  const now = serverTimestamp();
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      content: clean,
      editedAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function unsendMessage(conversationId: string, messageId: string): Promise<void> {
  const now = serverTimestamp();
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      content: 'This message was unsent.',
      unsent: true,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function deleteMessageForMe(
  conversationId: string,
  messageId: string,
  uid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deletedFor: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(params: {
  conversationId: string;
  messageId: string;
  emoji: string;
  uid: string;
  currentReactions?: Record<string, string[]>;
}): Promise<void> {
  const existingUsers = params.currentReactions?.[params.emoji] || [];
  const hasReacted = existingUsers.includes(params.uid);
  const fieldPath = `reactions.${params.emoji}`;

  try {
    await updateDoc(doc(db, 'conversations', params.conversationId, 'messages', params.messageId), {
      [fieldPath]: hasReacted ? arrayRemove(params.uid) : arrayUnion(params.uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${params.conversationId}/messages/${params.messageId}`
    );
  }
}

export async function setTypingStatus(
  conversationId: string,
  uid: string,
  displayName: string,
  isTyping: boolean
): Promise<void> {
  try {
    await setDoc(doc(db, 'conversations', conversationId, 'typing', uid), {
      uid,
      displayName: displayName.slice(0, 60),
      isTyping,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal ephemeral indicator
  }
}

export function subscribeTypingStates(
  conversationId: string,
  currentUid: string,
  onData: (typingUsers: TypingState[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'conversations', conversationId, 'typing'), limit(20)),
    (snap) => {
      const nowMs = Date.now();
      const active = snap.docs
        .map((d) => d.data() as TypingState)
        .filter((t) => {
          if (t.uid === currentUid || !t.isTyping) return false;
          const tsMs = t.updatedAt?.toMillis?.() ?? nowMs;
          return nowMs - tsMs < 10000;
        });
      onData(active);
    },
    () => {
      onData([]);
    }
  );
}
