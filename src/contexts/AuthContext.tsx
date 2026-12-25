import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../services/firebase/config';
import {
  getUserPrivateInfo,
  getUserPublicProfile,
  registerCurrentDeviceSession,
  deleteDeviceSession,
  setPresenceStatus,
  subscribeBlockedUsers,
  subscribeDeviceSessions,
  subscribeUserProfile,
  getCurrentSessionId,
} from '../services/users/userService';
import {
  subscribeFriendRequests,
  subscribeFriends,
} from '../services/friends/friendService';
import {
  executeExpiredAccountPurge,
  isDeletionExpired,
  subscribeOwnAccountDeletion,
} from '../services/users/accountDeletionService';
import {
  subscribeOneTimeSystemAlerts,
  triggerDesktopAlert,
} from '../services/notifications/notificationService';
import { subscribeIncomingCalls } from '../services/calls/webrtcService';
import {
  getBannedRecord,
  subscribeOwnBan,
  subscribeOwnKick,
  subscribePublicAppConfig,
  verifyIsAdminUid,
} from '../services/admin/adminService';
import type {
  AccountDeletionRecord,
  AdminAppConfig,
  BannedUserRecord,
  BlockedUserRecord,
  CallSession,
  FriendRecord,
  FriendRequestRecord,
  PendingRegistrationData,
  UserPrivateInfo,
  UserPublicProfile,
} from '../types/chatly';
import { useTheme } from './ThemeContext';
import { useToast } from './ToastContext';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserPublicProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  banRecord: BannedUserRecord | null;
  deletionRecord: AccountDeletionRecord | null;
  deletionNoticeDismissed: boolean;
  dismissDeletionNotice: () => void;
  purgingDeletedAccount: boolean;
  needsProfileCompletion: boolean;
  blockedUsers: BlockedUserRecord[];
  friends: FriendRecord[];
  friendIds: Set<string>;
  friendRequests: FriendRequestRecord[];
  incomingFriendRequestsCount: number;
  incomingCall: CallSession | null;
  appConfig: AdminAppConfig | null;
  pendingRegistration: PendingRegistrationData | null;
  setPendingRegistration: (data: PendingRegistrationData | null) => void;
  refreshPrivateInfo: () => Promise<void>;
}

const EMPTY_FRIEND_IDS = new Set<string>();

const AuthContext = createContext<AuthContextValue>({
  authReady: false,
  firebaseUser: null,
  profile: null,
  privateInfo: null,
  isAdmin: false,
  banRecord: null,
  deletionRecord: null,
  deletionNoticeDismissed: false,
  dismissDeletionNotice: () => {},
  purgingDeletedAccount: false,
  needsProfileCompletion: false,
  blockedUsers: [],
  friends: [],
  friendIds: EMPTY_FRIEND_IDS,
  friendRequests: [],
  incomingFriendRequestsCount: 0,
  incomingCall: null,
  appConfig: null,
  pendingRegistration: null,
  setPendingRegistration: () => {},
  refreshPrivateInfo: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [banRecord, setBanRecord] = useState<BannedUserRecord | null>(null);
  const [deletionRecord, setDeletionRecord] = useState<AccountDeletionRecord | null>(null);
  const [deletionNoticeDismissed, setDeletionNoticeDismissed] = useState(false);
  const [purgingDeletedAccount, setPurgingDeletedAccount] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [appConfig, setAppConfig] = useState<AdminAppConfig | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistrationData | null>(null);
  const { setTheme } = useTheme();
  const { showToast } = useToast();
  const setThemeRef = useRef(setTheme);
  setThemeRef.current = setTheme;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const purgeTriggeredRef = useRef<string | null>(null);
  const prevDeletionIdRef = useRef<string | null>(null);
  const syncedDirectoryKeyRef = useRef<string>('');

  const refreshPrivateInfo = async () => {
    if (!auth.currentUser) return;
    const info = await getUserPrivateInfo(auth.currentUser.uid);
    setPrivateInfo(info);
    if (info?.settings?.theme) {
      setThemeRef.current(info.settings.theme);
    }
  };

  const triggerAccountPurgeOnce = async (
    uid: string,
    usernameLowercase?: string
  ) => {
    if (purgeTriggeredRef.current === uid) return;
    purgeTriggeredRef.current = uid;
    setPurgingDeletedAccount(true);
    try {
      await executeExpiredAccountPurge(uid, {
        mode: 'self',
        usernameLowercase,
      });
      const isVi = (() => {
        try {
          return localStorage.getItem('chatly_language') === 'vi';
        } catch {
          return false;
        }
      })();
      showToastRef.current(
        isVi ? 'Tài khoản đã bị xóa vĩnh viễn' : 'Account permanently deleted',
        'info',
        isVi
          ? 'Thời hạn 24 giờ đã kết thúc. Dữ liệu và đoạn chat đã được dọn dẹp.'
          : 'The 24-hour notice window ended. Your profile and direct chats were removed.'
      );
    } finally {
      setPurgingDeletedAccount(false);
    }
  };

  useEffect(() => {
    const unsubConfig = subscribePublicAppConfig(setAppConfig);
    return unsubConfig;
  }, []);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setDeletionNoticeDismissed(false);
      prevDeletionIdRef.current = null;

      if (!user) {
        purgeTriggeredRef.current = null;
        syncedDirectoryKeyRef.current = '';
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setBanRecord(null);
        setDeletionRecord(null);
        setPurgingDeletedAccount(false);
        setBlockedUsers([]);
        setFriends([]);
        setFriendRequests([]);
        setIncomingCall(null);
        setProfileLoaded(true);
        setAuthReady(true);
        return;
      }

      setProfileLoaded(false);
      try {
        const [pub, priv, adminFlag, banned, deletionSnap] = await Promise.all([
          getUserPublicProfile(user.uid),
          getUserPrivateInfo(user.uid),
          verifyIsAdminUid(user.uid),
          getBannedRecord(user.uid),
          getDoc(doc(db, 'accountDeletions', user.uid)).catch(() => null),
        ]);

        const delData =
          deletionSnap && deletionSnap.exists()
            ? (deletionSnap.data() as AccountDeletionRecord)
            : null;

        if (delData && (delData.purged || isDeletionExpired(delData))) {
          setDeletionRecord(delData);
          setProfile(null);
          setPrivateInfo(null);
          setIsAdmin(false);
          setBanRecord(null);
          setProfileLoaded(true);
          setAuthReady(true);
          await triggerAccountPurgeOnce(user.uid, delData.username || pub?.usernameLowercase);
          return;
        }

        setProfile(pub);
        setPrivateInfo(priv);
        setIsAdmin(adminFlag);
        setBanRecord(banned);
        setDeletionRecord(delData);
        if (priv?.settings?.theme) {
          setThemeRef.current(priv.settings.theme);
        }
      } catch {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setBanRecord(null);
        setDeletionRecord(null);
      } finally {
        setProfileLoaded(true);
        setAuthReady(true);
      }
    });
    return unsubscribeAuth;
  }, []);

  // Subscribe to profile, presence, blocked users, notifications, incoming calls, device sessions, and account deletion
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid) return;

    const unsubProfile = subscribeUserProfile(uid, (nextProfile) => {
      setProfile(nextProfile);
      setProfileLoaded(true);
    });

    const unsubDeletion = subscribeOwnAccountDeletion(uid, (rec) => {
      setDeletionRecord(rec);
      if (rec && (rec.purged || isDeletionExpired(rec))) {
        triggerAccountPurgeOnce(uid, rec.username || profile?.usernameLowercase);
        return;
      }
      if (rec) {
        const markerKey = `${rec.uid}:${rec.requestedAt?.toMillis?.() || 0}:${rec.deletedBy}`;
        if (prevDeletionIdRef.current !== markerKey) {
          prevDeletionIdRef.current = markerKey;
          setDeletionNoticeDismissed(false);
        }
      } else {
        prevDeletionIdRef.current = null;
      }
    });

    if (!profile) {
      return () => {
        unsubProfile();
        unsubDeletion();
      };
    }

    setPresenceStatus(uid, true);
    registerCurrentDeviceSession(uid).catch(() => {});

    // Self-heal the backend username->email lookup directory (e.g. after migrating to Cloudflare KV)
    const dirSyncKey = `${uid}:${profile.usernameLowercase}`;
    if (firebaseUser?.email && profile.usernameLowercase && syncedDirectoryKeyRef.current !== dirSyncKey) {
      syncedDirectoryKeyRef.current = dirSyncKey;
      firebaseUser
        .getIdToken()
        .then((idToken) =>
          fetch('/api/auth/sync-directory', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              username: profile.username,
              provider: firebaseUser.providerData?.[0]?.providerId || 'password',
            }),
          })
        )
        .catch(() => {
          syncedDirectoryKeyRef.current = '';
        });
    }

    const currentSessionId = getCurrentSessionId();
    const sessionKey = `chatly_session_started_at_${uid}`;
    let sessionStartedAt = Date.now();
    try {
      const stored = Number(sessionStorage.getItem(sessionKey));
      if (Number.isFinite(stored) && stored > 0) {
        sessionStartedAt = stored;
      } else {
        sessionStorage.setItem(sessionKey, String(sessionStartedAt));
      }
    } catch {
      // ignore storage failures
    }

    const forceKickSignOut = (reason?: string) => {
      try {
        sessionStorage.removeItem(sessionKey);
      } catch {
        // ignore
      }
      const isVi = (() => {
        try {
          return localStorage.getItem('chatly_language') === 'vi';
        } catch {
          return false;
        }
      })();
      showToastRef.current(
        isVi ? 'Bạn đã bị quản trị viên đăng xuất' : 'Signed out by administrator',
        'error',
        reason || (isVi ? 'Vui lòng đăng nhập lại để tiếp tục.' : 'Please sign in again to continue.')
      );
      deleteDeviceSession(uid, currentSessionId)
        .catch(() => {})
        .finally(() => {
          signOut(auth).catch(() => {});
        });
    };

    const unsubSessions = subscribeDeviceSessions(uid, (sessions) => {
      const mine = sessions.find((s) => s.sessionId === currentSessionId);
      if (mine?.revoked) {
        forceKickSignOut();
      }
    });

    const unsubKick = subscribeOwnKick(uid, (record) => {
      const kickedMs = record?.kickedAt?.toMillis?.() || 0;
      if (kickedMs > sessionStartedAt) {
        forceKickSignOut(record?.reason);
      }
    });

    const unsubBan = subscribeOwnBan(uid, (record) => {
      setBanRecord(record);
    });

    const unsubBlocked = subscribeBlockedUsers(uid, setBlockedUsers);
    const unsubFriends = subscribeFriends(uid, setFriends);
    const unsubFriendRequests = subscribeFriendRequests(uid, setFriendRequests);
    const unsubSystemAlerts = subscribeOneTimeSystemAlerts(uid, (alert) => {
      const openTarget =
        alert.type === 'mention' && alert.conversationId
          ? () => {
              window.dispatchEvent(
                new CustomEvent('chatly:navigate', {
                  detail: { path: `/chat/${alert.conversationId}` },
                })
              );
            }
          : alert.type === 'friend_request' || alert.type === 'friend_accepted'
            ? () => {
                window.dispatchEvent(
                  new CustomEvent('chatly:navigate', {
                    detail: {
                      path: alert.type === 'friend_request' ? '/friends?tab=requests' : '/friends',
                    },
                  })
                );
              }
            : undefined;
      const isVi = (() => {
        try {
          return localStorage.getItem('chatly_language') === 'vi';
        } catch {
          return false;
        }
      })();
      const toastTitle =
        alert.type === 'mention'
          ? isVi
            ? `${alert.title || 'Thành viên'} đã nhắc đến bạn`
            : `${alert.title || 'Someone'} mentioned you`
          : alert.type === 'friend_request'
            ? isVi
              ? `${alert.title || 'Ai đó'} đã gửi lời mời kết bạn`
              : `${alert.title || 'Someone'} sent you a friend request`
            : alert.type === 'friend_accepted'
              ? isVi
                ? `${alert.title || 'Ai đó'} đã chấp nhận lời mời kết bạn`
                : `${alert.title || 'Someone'} accepted your friend request`
              : alert.title || 'Chatly';

      showToastRef.current(toastTitle, 'info', alert.content || undefined, {
        onClick: openTarget,
      });
      const routePath =
        alert.type === 'mention' && alert.conversationId
          ? `/chat/${alert.conversationId}`
          : alert.type === 'friend_request'
            ? '/friends?tab=requests'
            : alert.type === 'friend_accepted'
              ? '/friends'
              : undefined;
      triggerDesktopAlert(toastTitle, alert.content || '', {
        tag:
          alert.type === 'mention'
            ? `mention_${alert.conversationId || uid}`
            : alert.type === 'friend_request' || alert.type === 'friend_accepted'
              ? `friend_${alert.senderId}`
              : undefined,
        routePath,
        onClick: openTarget,
      });
    });
    const unsubCalls = subscribeIncomingCalls(uid, setIncomingCall);

    let systemAway = false;

    const handleVisibility = () => {
      if (!systemAway && document.visibilityState === 'visible') {
        setPresenceStatus(uid, true);
      } else {
        setPresenceStatus(uid, false);
      }
    };

    const handleUnload = () => {
      setPresenceStatus(uid, false);
    };

    const unsubPower = window.chatlyDesktop?.onPowerStateChange?.((state) => {
      if (state === 'locked' || state === 'suspended') {
        systemAway = true;
        setPresenceStatus(uid, false);
      } else if (state === 'unlocked' || state === 'resumed') {
        systemAway = false;
        if (document.visibilityState === 'visible') {
          setPresenceStatus(uid, true);
        }
      }
    });

    const heartbeat = window.setInterval(() => {
      if (!systemAway && document.visibilityState === 'visible') {
        setPresenceStatus(uid, true);
      }
    }, 60_000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      unsubProfile();
      unsubDeletion();
      unsubSessions();
      unsubKick();
      unsubBan();
      unsubBlocked();
      unsubFriends();
      unsubFriendRequests();
      unsubSystemAlerts();
      unsubCalls();
      unsubPower?.();
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
      setPresenceStatus(uid, false);
    };
  }, [authReady, firebaseUser?.uid, Boolean(profile)]);

  // Automatically execute purge if 24-hour deadline elapses while user has an open session
  useEffect(() => {
    if (!firebaseUser?.uid || !deletionRecord || deletionRecord.purged) return;
    const msLeft = (deletionRecord.scheduledDeleteAt?.toMillis?.() || 0) - Date.now();
    if (msLeft <= 0) {
      triggerAccountPurgeOnce(
        firebaseUser.uid,
        deletionRecord.username || profile?.usernameLowercase
      );
      return;
    }
    const timer = window.setTimeout(() => {
      triggerAccountPurgeOnce(
        firebaseUser.uid,
        deletionRecord.username || profile?.usernameLowercase
      );
    }, Math.min(msLeft, 2_147_483_000));
    return () => window.clearTimeout(timer);
  }, [firebaseUser?.uid, deletionRecord, profile?.usernameLowercase]);

  const accountAlreadyExpired = Boolean(
    purgingDeletedAccount || deletionRecord?.purged || isDeletionExpired(deletionRecord)
  );
  const needsProfileCompletion = Boolean(
    authReady && firebaseUser && profileLoaded && !profile && !accountAlreadyExpired
  );

  const friendIds = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);
  const incomingFriendRequestsCount = useMemo(
    () =>
      firebaseUser?.uid
        ? friendRequests.filter((r) => r.status === 'pending' && r.toUid === firebaseUser.uid)
            .length
        : 0,
    [friendRequests, firebaseUser?.uid]
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        privateInfo,
        isAdmin,
        banRecord,
        deletionRecord,
        deletionNoticeDismissed,
        dismissDeletionNotice: () => setDeletionNoticeDismissed(true),
        purgingDeletedAccount,
        needsProfileCompletion,
        blockedUsers,
        friends,
        friendIds,
        friendRequests,
        incomingFriendRequestsCount,
        incomingCall,
        appConfig,
        pendingRegistration,
        setPendingRegistration,
        refreshPrivateInfo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
