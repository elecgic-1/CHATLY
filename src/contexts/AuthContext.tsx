import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../services/firebase/config';
import {
  getUserPrivateInfo,
  getUserPublicProfile,
  registerCurrentDeviceSession,
  setPresenceStatus,
  subscribeBlockedUsers,
  subscribeDeviceSessions,
  subscribeUserProfile,
  getCurrentSessionId,
} from '../services/users/userService';
import { subscribeNotifications } from '../services/notifications/notificationService';
import { subscribeIncomingCalls } from '../services/calls/webrtcService';
import {
  getBannedRecord,
  verifyIsAdminUid,
} from '../services/admin/adminService';
import type {
  AppNotification,
  BannedUserRecord,
  BlockedUserRecord,
  CallSession,
  PendingRegistrationData,
  UserPrivateInfo,
  UserPublicProfile,
} from '../types/chatly';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserPublicProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  banRecord: BannedUserRecord | null;
  needsProfileCompletion: boolean;
  blockedUsers: BlockedUserRecord[];
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  incomingCall: CallSession | null;
  pendingRegistration: PendingRegistrationData | null;
  setPendingRegistration: (data: PendingRegistrationData | null) => void;
  refreshPrivateInfo: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  authReady: false,
  firebaseUser: null,
  profile: null,
  privateInfo: null,
  isAdmin: false,
  banRecord: null,
  needsProfileCompletion: false,
  blockedUsers: [],
  notifications: [],
  unreadNotificationsCount: 0,
  incomingCall: null,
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
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistrationData | null>(null);
  const { setTheme } = useTheme();
  const setThemeRef = useRef(setTheme);
  setThemeRef.current = setTheme;

  const refreshPrivateInfo = async () => {
    if (!auth.currentUser) return;
    const info = await getUserPrivateInfo(auth.currentUser.uid);
    setPrivateInfo(info);
    if (info?.settings?.theme) {
      setThemeRef.current(info.settings.theme);
    }
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setBanRecord(null);
        setBlockedUsers([]);
        setNotifications([]);
        setIncomingCall(null);
        setProfileLoaded(true);
        setAuthReady(true);
        return;
      }

      setProfileLoaded(false);
      try {
        const [pub, priv, adminFlag, banned] = await Promise.all([
          getUserPublicProfile(user.uid),
          getUserPrivateInfo(user.uid),
          verifyIsAdminUid(user.uid),
          getBannedRecord(user.uid),
        ]);
        setProfile(pub);
        setPrivateInfo(priv);
        setIsAdmin(adminFlag);
        setBanRecord(banned);
        if (priv?.settings?.theme) {
          setThemeRef.current(priv.settings.theme);
        }
      } catch {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setBanRecord(null);
      } finally {
        setProfileLoaded(true);
        setAuthReady(true);
      }
    });
    return unsubscribeAuth;
  }, []);

  // Subscribe to profile, presence, blocked users, notifications, incoming calls, and device sessions
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid) return;

    const unsubProfile = subscribeUserProfile(uid, (nextProfile) => {
      setProfile(nextProfile);
      setProfileLoaded(true);
    });

    if (!profile) {
      return () => unsubProfile();
    }

    setPresenceStatus(uid, true);
    registerCurrentDeviceSession(uid).catch(() => {});

    const currentSessionId = getCurrentSessionId();
    const unsubSessions = subscribeDeviceSessions(uid, (sessions) => {
      const mine = sessions.find((s) => s.sessionId === currentSessionId);
      if (mine?.revoked) {
        signOut(auth).catch(() => {});
      }
    });

    const unsubBlocked = subscribeBlockedUsers(uid, setBlockedUsers);
    const unsubNotifications = subscribeNotifications(uid, setNotifications);
    const unsubCalls = subscribeIncomingCalls(uid, setIncomingCall);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setPresenceStatus(uid, true);
      } else {
        setPresenceStatus(uid, false);
      }
    };

    const handleUnload = () => {
      setPresenceStatus(uid, false);
    };

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setPresenceStatus(uid, true);
      }
    }, 60_000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      unsubProfile();
      unsubSessions();
      unsubBlocked();
      unsubNotifications();
      unsubCalls();
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
      setPresenceStatus(uid, false);
    };
  }, [authReady, firebaseUser?.uid, Boolean(profile)]);

  const needsProfileCompletion = Boolean(authReady && firebaseUser && profileLoaded && !profile);
  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        privateInfo,
        isAdmin,
        banRecord,
        needsProfileCompletion,
        blockedUsers,
        notifications,
        unreadNotificationsCount,
        incomingCall,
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
