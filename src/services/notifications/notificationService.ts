import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  writeBatch,
  getDocs,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, db, OperationType, handleFirestoreError } from '../firebase/config';
import type { AppNotification, NotificationType } from '../../types/chatly';

export async function createNotification(params: {
  userId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  content: string;
  conversationId?: string;
}): Promise<void> {
  if (params.userId === params.senderId) return;
  const id = `notif_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const payload: Record<string, unknown> = {
    userId: params.userId,
    senderId: params.senderId,
    type: params.type,
    title: params.title.slice(0, 120),
    content: params.content.slice(0, 400),
    isRead: false,
    createdAt: serverTimestamp(),
  };
  if (params.conversationId) {
    payload.conversationId = params.conversationId;
  }

  try {
    await setDoc(doc(db, 'notifications', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as Omit<AppNotification, 'id'>),
        id: d.id,
      }));
      items.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(50))
    );
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      if (!d.data().isRead) {
        batch.update(d.ref, { isRead: true });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

export async function requestPushNotificationsPermission(uid: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (vapidKey) {
    try {
      const supported = await isSupported();
      if (supported) {
        const messaging = getMessaging(app);
        const token = await getToken(messaging, { vapidKey });
        if (token) {
          await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
            fcmTokens: [token],
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      console.warn('FCM registration skipped:', err);
    }
  }
  return true;
}

export function triggerDesktopAlert(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted' && document.hidden) {
    new Notification(title, { body });
  }
}
