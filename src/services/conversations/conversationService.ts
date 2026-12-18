import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase/config';
import type { ChatThemeId, Conversation, ConversationMember } from '../../types/chatly';
import { createNotification } from '../notifications/notificationService';
import { LIMITS } from '../../utils/validation';

export async function getOrCreateDirectConversation(
  currentUid: string,
  targetUid: string
): Promise<string> {
  if (currentUid === targetUid) {
    throw new Error('Cannot start a direct chat with yourself.');
  }
  const sorted = [currentUid, targetUid].sort();
  const directKey = `${sorted[0]}_${sorted[1]}`;
  const conversationId = `dm_${directKey}`;
  const convRef = doc(db, 'conversations', conversationId);

  try {
    const existing = await getDoc(convRef);
    if (existing.exists()) {
      return conversationId;
    }
  } catch {
    // Doc might not exist yet -> proceed to create
  }

  const now = serverTimestamp();
  try {
    await setDoc(convRef, {
      type: 'direct',
      directKey,
      participants: sorted,
      adminIds: sorted,
      createdBy: currentUid,
      lastMessageText: '',
      lastMessageType: 'text',
      lastMessageSenderId: '',
      createdAt: now,
      updatedAt: now,
    });

    const batch = writeBatch(db);
    for (const uid of sorted) {
      batch.set(doc(db, 'conversations', conversationId, 'members', uid), {
        uid,
        role: 'admin',
        muted: false,
        unreadCount: 0,
        joinedAt: now,
      });
    }
    await batch.commit();
    return conversationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${conversationId}`);
  }
}

export async function createGroupConversation(params: {
  creatorUid: string;
  creatorName: string;
  groupName: string;
  memberUids: string[];
  groupAvatar?: string;
}): Promise<string> {
  const cleanName = params.groupName.trim().slice(0, LIMITS.GROUP_NAME_MAX);
  if (!cleanName) {
    throw new Error('Group name is required.');
  }

  const uniqueParticipants = Array.from(new Set([params.creatorUid, ...params.memberUids])).slice(0, 50);
  if (uniqueParticipants.length < 2) {
    throw new Error('Please select at least 1 other member for a group chat.');
  }

  const conversationId = `grp_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const convRef = doc(db, 'conversations', conversationId);
  const now = serverTimestamp();

  const payload: Record<string, unknown> = {
    type: 'group',
    participants: uniqueParticipants,
    adminIds: [params.creatorUid],
    groupName: cleanName,
    createdBy: params.creatorUid,
    lastMessageText: `${params.creatorName} created the group "${cleanName}"`,
    lastMessageType: 'system',
    lastMessageSenderId: params.creatorUid,
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
  };
  if (params.groupAvatar) {
    payload.groupAvatar = params.groupAvatar.slice(0, 1000);
  }

  try {
    await setDoc(convRef, payload);

    const batch = writeBatch(db);
    for (const uid of uniqueParticipants) {
      batch.set(doc(db, 'conversations', conversationId, 'members', uid), {
        uid,
        role: uid === params.creatorUid ? 'admin' : 'member',
        muted: false,
        unreadCount: uid === params.creatorUid ? 0 : 1,
        joinedAt: now,
      });
    }

    const sysMsgId = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    batch.set(doc(db, 'conversations', conversationId, 'messages', sysMsgId), {
      conversationId,
      senderId: params.creatorUid,
      senderName: params.creatorName,
      content: `${params.creatorName} created the group "${cleanName}"`,
      type: 'system',
      readBy: [params.creatorUid],
      deliveredTo: [params.creatorUid],
      unsent: false,
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();

    // Notify added members
    await Promise.all(
      uniqueParticipants
        .filter((uid) => uid !== params.creatorUid)
        .map((uid) =>
          createNotification({
            userId: uid,
            senderId: params.creatorUid,
            type: 'group_added',
            title: `Added to ${cleanName}`,
            content: `${params.creatorName} added you to the group conversation "${cleanName}".`,
            conversationId,
          })
        )
    );

    return conversationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${conversationId}`);
  }
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<Conversation, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => {
        const bMs = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
        const aMs = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
        return bMs - aMs;
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'conversations')
  );
}

export function subscribeConversationMembers(
  conversationId: string,
  onData: (members: ConversationMember[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'conversations', conversationId, 'members'), limit(50)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ConversationMember));
    },
    (error) =>
      handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/members`)
  );
}

export async function updateGroupDetails(params: {
  conversationId: string;
  groupName?: string;
  groupAvatar?: string;
}): Promise<void> {
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof params.groupName === 'string') {
    updates.groupName = params.groupName.trim().slice(0, LIMITS.GROUP_NAME_MAX);
  }
  if (typeof params.groupAvatar === 'string') {
    updates.groupAvatar = params.groupAvatar.slice(0, 1000);
  }
  try {
    await updateDoc(doc(db, 'conversations', params.conversationId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${params.conversationId}`);
  }
}

export async function addGroupMember(params: {
  conversationId: string;
  actorUid: string;
  actorName: string;
  targetUid: string;
  groupName: string;
}): Promise<void> {
  const now = serverTimestamp();
  try {
    await updateDoc(doc(db, 'conversations', params.conversationId), {
      participants: arrayUnion(params.targetUid),
      updatedAt: now,
    });
    await setDoc(doc(db, 'conversations', params.conversationId, 'members', params.targetUid), {
      uid: params.targetUid,
      role: 'member',
      muted: false,
      unreadCount: 1,
      joinedAt: now,
    });
    await createNotification({
      userId: params.targetUid,
      senderId: params.actorUid,
      type: 'group_added',
      title: `Added to ${params.groupName}`,
      content: `${params.actorName} added you to "${params.groupName}".`,
      conversationId: params.conversationId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${params.conversationId}`);
  }
}

export async function removeGroupMember(conversationId: string, targetUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      participants: arrayRemove(targetUid),
      adminIds: arrayRemove(targetUid),
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(db, 'conversations', conversationId, 'members', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function leaveGroup(conversationId: string, currentUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      participants: arrayRemove(currentUid),
      adminIds: arrayRemove(currentUid),
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(db, 'conversations', conversationId, 'members', currentUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function setGroupAdminRole(
  conversationId: string,
  targetUid: string,
  makeAdmin: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      adminIds: makeAdmin ? arrayUnion(targetUid) : arrayRemove(targetUid),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'conversations', conversationId, 'members', targetUid), {
      role: makeAdmin ? 'admin' : 'member',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function toggleMuteConversation(
  conversationId: string,
  uid: string,
  muted: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'members', uid), {
      muted,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}/members/${uid}`);
  }
}

export async function pinConversationMessage(
  conversationId: string,
  messageId: string,
  messageText: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: messageId,
      pinnedMessageText: messageText.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function unpinConversationMessage(conversationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: '',
      pinnedMessageText: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function updateConversationCustomization(params: {
  conversationId: string;
  themeId?: ChatThemeId;
  quickEmoji?: string;
  nicknames?: Record<string, string>;
}): Promise<void> {
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (params.themeId) {
    updates.themeId = params.themeId;
  }
  if (typeof params.quickEmoji === 'string' && params.quickEmoji.trim()) {
    updates.quickEmoji = params.quickEmoji.trim().slice(0, 16);
  }
  if (params.nicknames) {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.nicknames)) {
      const trimmed = v.trim().slice(0, 40);
      if (trimmed) {
        cleaned[k] = trimmed;
      }
    }
    updates.nicknames = cleaned;
  }
  try {
    await updateDoc(doc(db, 'conversations', params.conversationId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${params.conversationId}`);
  }
}

export async function deleteConversation(conversationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}`);
  }
}
