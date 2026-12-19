import {
  collection,
  doc,
  deleteDoc,
  updateDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app, db } from '../firebase/config';
import type { AppNotification } from '../../types/chatly';

/**
 * Ephemeral one-time system alert listener.
 * Delivers each incoming notification once (via callback) and immediately
 * removes the document from Firestore so alerts are never stored or accumulated.
 */
export function subscribeOneTimeSystemAlerts(
  uid: string,
  onAlert: (alert: AppNotification) => void
): Unsubscribe {
  const seenIds = new Set<string>();
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    limit(20)
  );

  return onSnapshot(
    q,
    (snap) => {
      for (const change of snap.docChanges()) {
        if (change.type !== 'added') continue;
        const d = change.doc;
        if (seenIds.has(d.id)) continue;
        seenIds.add(d.id);

        const data = d.data() as Omit<AppNotification, 'id'>;
        if (data.type === 'system' && !data.isRead) {
          onAlert({ ...data, id: d.id });
        }
        // Delete immediately so no notifications persist in Firestore
        deleteDoc(doc(db, 'notifications', d.id)).catch(() => {});
      }
    },
    () => {
      // Ignore transient listener errors for ephemeral alerts
    }
  );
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
