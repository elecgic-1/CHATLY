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
import { isFirestoreFileUrl, resolveStoredMediaUrl } from '../storage/firestoreFileStore';
import type { AppNotification } from '../../types/chatly';

/**
 * Ephemeral one-time system alert listener.
 * Delivers each incoming notification once (via callback) and immediately
 * removes the document from Firestore so alerts are never stored or accumulated.
 */
export function subscribeOneTimeSystemAlerts(
  uid: string,
  onAlert: (alert: AppNotification) => void,
  ownerUid?: string
): Unsubscribe {
  const seenIds = new Set<string>();
  const isSub = Boolean(ownerUid && uid !== ownerUid);
  const q = isSub
    ? query(
        collection(db, 'notifications'),
        where('ownerUid', '==', ownerUid!),
        limit(20)
      )
    : query(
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
        const data = d.data() as Omit<AppNotification, 'id'>;
        if (data.userId !== uid) continue;
        seenIds.add(d.id);

        if (
          (data.type === 'system' ||
            data.type === 'mention' ||
            data.type === 'friend_request' ||
            data.type === 'friend_accepted') &&
          !data.isRead
        ) {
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

export interface DesktopAlertOptions {
  icon?: string | null;
  tag?: string;
  force?: boolean;
  requireInteraction?: boolean;
  routePath?: string;
  onClick?: () => void;
}

function isSafeNotificationIconUrl(url?: string | null): boolean {
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function triggerDesktopAlert(
  title: string,
  body: string,
  options?: DesktopAlertOptions
): void {
  if (typeof window === 'undefined') return;
  if (!options?.force && !document.hidden) return;

  // Prefer native Electron Windows Toast notifications so clicks reliably focus & open the exact chat
  if (window.chatlyDesktop?.showNotification) {
    window.chatlyDesktop.showNotification({
      title,
      body,
      tag: options?.tag,
      routePath: options?.routePath,
    });
    return;
  }

  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const show = (resolvedIcon?: string) => {
    try {
      const icon = isSafeNotificationIconUrl(resolvedIcon)
        ? resolvedIcon
        : `${window.location.origin}/favicon.png`;
      const notification = new Notification(title, {
        body,
        icon,
        tag: options?.tag,
        requireInteraction: Boolean(options?.requireInteraction),
      });
      notification.onclick = () => {
        try {
          window.chatlyDesktop?.focusWindow?.();
          window.focus();
          if (options?.routePath && options.routePath.startsWith('/')) {
            window.dispatchEvent(
              new CustomEvent('chatly:navigate', { detail: { path: options.routePath } })
            );
          } else {
            options?.onClick?.();
          }
        } finally {
          notification.close();
        }
      };
    } catch {
      // ignore notification creation failures
    }
  };

  if (options?.icon && isFirestoreFileUrl(options.icon)) {
    resolveStoredMediaUrl(options.icon)
      .then((resolved) => show(resolved || undefined))
      .catch(() => show(undefined));
    return;
  }

  show(options?.icon || undefined);
}
