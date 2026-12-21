import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CallModal } from '../components/chat/CallModal';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { useToast } from './ToastContext';
import { sendCallLogMessage } from '../services/messages/messageService';
import { triggerDesktopAlert } from '../services/notifications/notificationService';
import { evaluateInteractionPermission, hasDirectContact } from '../services/friends/friendService';
import { getUserPublicProfile } from '../services/users/userService';
import { prefetchIceServers } from '../services/calls/webrtcService';
import type { CallPrivacyScope, CallSession, CallType } from '../types/chatly';

export interface OutgoingCallTarget {
  conversationId: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar?: string;
  calleePrivacyAllowCalls?: CallPrivacyScope;
  hasContacted?: boolean;
  participantIds: string[];
  callType: CallType;
}

interface CallContextValue {
  startCall: (target: OutgoingCallTarget) => void;
  hasActiveCall: boolean;
}

const CallContext = createContext<CallContextValue>({
  startCall: () => {},
  hasActiveCall: false,
});

function buildOutgoingCallRoute(target: OutgoingCallTarget): string {
  const params = new URLSearchParams({
    mode: 'outgoing',
    conversationId: target.conversationId,
    calleeId: target.calleeId,
    calleeName: target.calleeName,
    callType: target.callType,
    participants: target.participantIds.join(','),
  });
  if (target.calleeAvatar) {
    params.set('calleeAvatar', target.calleeAvatar);
  }
  return `/call?${params.toString()}`;
}

function buildIncomingCallRoute(call: CallSession, autoAccept = false): string {
  const params = new URLSearchParams({
    mode: 'incoming',
    callId: call.id,
    callType: call.callType,
  });
  if (autoAccept) {
    params.set('autoAccept', '1');
  }
  return `/call?${params.toString()}`;
}

function openSeparateCallPopup(routePath: string, callType: CallType): Window | null {
  if (typeof window === 'undefined') return null;
  const width = callType === 'video' ? 840 : 440;
  const height = callType === 'video' ? 620 : 560;
  const baseX = typeof window.screenX === 'number' ? window.screenX : 100;
  const baseY = typeof window.screenY === 'number' ? window.screenY : 80;
  const outerW = window.outerWidth || width;
  const outerH = window.outerHeight || height;
  const left = Math.max(20, Math.round(baseX + (outerW - width) / 2));
  const top = Math.max(20, Math.round(baseY + (outerH - height) / 2));
  const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=no`;

  try {
    const win = window.open(routePath, 'chatly_call_window', features);
    if (!win || win.closed || typeof win.closed === 'undefined') {
      return null;
    }
    win.focus?.();
    return win;
  } catch {
    return null;
  }
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { profile, privateInfo, incomingCall, friendIds, blockedUsers, appConfig, isAdmin } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [outgoingCallTarget, setOutgoingCallTarget] = useState<OutgoingCallTarget | null>(null);
  const [latchedIncomingCall, setLatchedIncomingCall] = useState<CallSession | null>(null);
  const [dismissedCallId, setDismissedCallId] = useState<string | null>(null);
  const [desktopCallOpen, setDesktopCallOpen] = useState(false);
  const [popupCallOpen, setPopupCallOpen] = useState(false);
  const popupWindowRef = useRef<Window | null>(null);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());

  const isCallRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/call');
  const canOpenDesktopCallWindow =
    typeof window !== 'undefined' && Boolean(window.chatlyDesktop?.openCallWindow);
  const soundEnabled = privateInfo?.settings?.soundEnabled !== false;

  useEffect(() => {
    if (!profile || (appConfig?.maintenanceMode && !isAdmin)) {
      setOutgoingCallTarget(null);
      setLatchedIncomingCall(null);
      setDismissedCallId(null);
      setDesktopCallOpen(false);
      setPopupCallOpen(false);
      popupWindowRef.current = null;
      notifiedCallIdsRef.current.clear();
    } else {
      prefetchIceServers();
    }
  }, [profile?.uid, appConfig?.maintenanceMode, isAdmin]);

  useEffect(() => {
    if (isCallRoute) return;

    const offClosed = window.chatlyDesktop?.onCallWindowClosed?.(() => {
      setDesktopCallOpen(false);
    });

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('chatly_call_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'call-window-closed') {
            setDesktopCallOpen(false);
            setPopupCallOpen(false);
            popupWindowRef.current = null;
          }
        };
      }
    } catch {
      // ignore BroadcastChannel failures
    }

    return () => {
      offClosed?.();
      channel?.close();
    };
  }, [isCallRoute]);

  useEffect(() => {
    if (!popupCallOpen) return;
    const timer = window.setInterval(() => {
      if (!popupWindowRef.current || popupWindowRef.current.closed) {
        popupWindowRef.current = null;
        setPopupCallOpen(false);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [popupCallOpen]);

  useEffect(() => {
    if (
      isCallRoute ||
      !profile ||
      (appConfig?.maintenanceMode && !isAdmin) ||
      !incomingCall ||
      incomingCall.id === dismissedCallId ||
      outgoingCallTarget ||
      latchedIncomingCall ||
      desktopCallOpen ||
      popupCallOpen
    ) {
      return;
    }

    if (!notifiedCallIdsRef.current.has(incomingCall.id)) {
      notifiedCallIdsRef.current.add(incomingCall.id);
      const callerName = incomingCall.callerName || t('chat.someone');
      const isVideo = incomingCall.callType === 'video';
      const title = isVideo ? t('call.incomingVideo') : t('call.incomingVoice');
      const body = isVideo
        ? t('call.notifVideoBody', { name: callerName })
        : t('call.notifVoiceBody', { name: callerName });

      triggerDesktopAlert(title, body, {
        icon: incomingCall.callerAvatar,
        tag: `call-${incomingCall.id}`,
        force: true,
        requireInteraction: true,
        routePath: incomingCall.conversationId ? `/chat/${incomingCall.conversationId}` : undefined,
      });
      window.chatlyDesktop?.flashWindow?.();
    }

    const incomingRoute = buildIncomingCallRoute(incomingCall, false);

    if (canOpenDesktopCallWindow && window.chatlyDesktop?.openCallWindow) {
      setDismissedCallId(incomingCall.id);
      setDesktopCallOpen(true);
      window.chatlyDesktop
        .openCallWindow(incomingRoute, incomingCall.callType)
        .catch(() => {
          setDesktopCallOpen(false);
          setLatchedIncomingCall(incomingCall);
        });
      return;
    }

    const popupWin = openSeparateCallPopup(incomingRoute, incomingCall.callType);
    if (popupWin) {
      popupWindowRef.current = popupWin;
      setPopupCallOpen(true);
      setDismissedCallId(incomingCall.id);
      return;
    }

    setLatchedIncomingCall(incomingCall);
  }, [
    isCallRoute,
    profile,
    incomingCall,
    dismissedCallId,
    outgoingCallTarget,
    latchedIncomingCall,
    desktopCallOpen,
    popupCallOpen,
    canOpenDesktopCallWindow,
    t,
  ]);

  const launchCallWindow = useCallback(
    (target: OutgoingCallTarget) => {
      if (canOpenDesktopCallWindow && window.chatlyDesktop?.openCallWindow) {
        if (desktopCallOpen) {
          window.chatlyDesktop.focusCallWindow?.().catch(() => {});
          return;
        }
        setDesktopCallOpen(true);
        window.chatlyDesktop
          .openCallWindow(buildOutgoingCallRoute(target), target.callType)
          .catch(() => {
            setDesktopCallOpen(false);
            setOutgoingCallTarget(target);
          });
        return;
      }

      if (popupWindowRef.current && !popupWindowRef.current.closed) {
        popupWindowRef.current.focus?.();
        return;
      }

      const popupWin = openSeparateCallPopup(buildOutgoingCallRoute(target), target.callType);
      if (popupWin) {
        popupWindowRef.current = popupWin;
        setPopupCallOpen(true);
        return;
      }

      if (outgoingCallTarget || latchedIncomingCall) return;
      setOutgoingCallTarget(target);
    },
    [canOpenDesktopCallWindow, desktopCallOpen, outgoingCallTarget, latchedIncomingCall]
  );

  const startCall = useCallback(
    (target: OutgoingCallTarget) => {
      if (!profile || isCallRoute || (appConfig?.maintenanceMode && !isAdmin)) return;

      const isFriend = friendIds.has(target.calleeId);
      const isBlockedByMe = blockedUsers.some((b) => b.targetUid === target.calleeId);
      const notifyDenied = (reason?: 'blocked' | 'friends_only' | 'contacts_only') => {
        const desc =
          reason === 'blocked'
            ? t('friends.callBlocked')
            : reason === 'contacts_only'
              ? t('friends.callContactsOnly', { name: target.calleeName })
              : t('friends.callFriendsOnly', { name: target.calleeName });
        showToast(t('friends.callsDisabledBtn'), 'error', desc);
      };

      if (isBlockedByMe) {
        notifyDenied('blocked');
        return;
      }

      const verifyAndLaunch = async (scope: CallPrivacyScope) => {
        let hasContacted = target.hasContacted;
        if (scope === 'messaged' && !isFriend && hasContacted === undefined) {
          hasContacted = await hasDirectContact(profile.uid, target.calleeId);
        }
        const perm = evaluateInteractionPermission({
          action: 'call',
          targetProfile: { privacyAllowCalls: scope },
          isFriend,
          hasContacted,
          isBlockedByMe,
        });
        if (!perm.allowed) {
          notifyDenied(perm.reason);
          return;
        }
        launchCallWindow({
          ...target,
          calleePrivacyAllowCalls: scope,
          hasContacted,
        });
      };

      if (target.calleePrivacyAllowCalls !== undefined) {
        void verifyAndLaunch(target.calleePrivacyAllowCalls);
        return;
      }

      getUserPublicProfile(target.calleeId)
        .then((calleeProfile) => {
          return verifyAndLaunch(calleeProfile?.privacyAllowCalls || 'everyone');
        })
        .catch(() => {
          launchCallWindow(target);
        });
    },
    [profile, isCallRoute, friendIds, blockedUsers, showToast, t, launchCallWindow]
  );

  const activeIncomingCall = isCallRoute ? null : latchedIncomingCall;
  const showEmbeddedModal = Boolean(
    profile && !isCallRoute && (outgoingCallTarget || activeIncomingCall)
  );
  const hasActiveCall = Boolean(showEmbeddedModal || desktopCallOpen || popupCallOpen);

  return (
    <CallContext.Provider value={{ startCall, hasActiveCall }}>
      {children}
      {showEmbeddedModal && profile && (
        <CallModal
          key={
            outgoingCallTarget
              ? `out-${outgoingCallTarget.conversationId}-${outgoingCallTarget.callType}-${outgoingCallTarget.calleeId}`
              : `in-${activeIncomingCall?.id}`
          }
          variant="modal"
          currentUid={profile.uid}
          currentDisplayName={profile.displayName}
          currentAvatar={profile.avatar}
          incomingCall={activeIncomingCall}
          outgoingTarget={outgoingCallTarget}
          soundEnabled={soundEnabled}
          onHandOffToWindow={
            activeIncomingCall
              ? (autoAccept) => {
                  const win = openSeparateCallPopup(
                    buildIncomingCallRoute(activeIncomingCall, autoAccept),
                    activeIncomingCall.callType
                  );
                  if (!win) return false;
                  popupWindowRef.current = win;
                  setPopupCallOpen(true);
                  setDismissedCallId(activeIncomingCall.id);
                  setLatchedIncomingCall(null);
                  return true;
                }
              : undefined
          }
          onCallLog={(convId, summary) => {
            sendCallLogMessage({
              conversationId: convId,
              senderId: profile.uid,
              senderName: profile.displayName,
              summary,
            }).catch(() => {});
          }}
          onClose={() => {
            if (activeIncomingCall) {
              setDismissedCallId(activeIncomingCall.id);
              setLatchedIncomingCall(null);
            }
            setOutgoingCallTarget(null);
          }}
        />
      )}
    </CallContext.Provider>
  );
}

export function useCall() {
  return useContext(CallContext);
}
