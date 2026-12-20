import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CallModal } from '../components/chat/CallModal';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { sendCallLogMessage } from '../services/messages/messageService';
import { triggerDesktopAlert } from '../services/notifications/notificationService';
import type { CallSession, CallType } from '../types/chatly';

export interface OutgoingCallTarget {
  conversationId: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar?: string;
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

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { profile, privateInfo, incomingCall } = useAuth();
  const { t } = useLanguage();
  const [outgoingCallTarget, setOutgoingCallTarget] = useState<OutgoingCallTarget | null>(null);
  const [latchedIncomingCall, setLatchedIncomingCall] = useState<CallSession | null>(null);
  const [dismissedCallId, setDismissedCallId] = useState<string | null>(null);
  const [desktopCallOpen, setDesktopCallOpen] = useState(false);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());

  const isCallRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/call');
  const canOpenDesktopCallWindow =
    typeof window !== 'undefined' && Boolean(window.chatlyDesktop?.openCallWindow);
  const soundEnabled = privateInfo?.settings?.soundEnabled !== false;

  useEffect(() => {
    if (!profile) {
      setOutgoingCallTarget(null);
      setLatchedIncomingCall(null);
      setDismissedCallId(null);
      setDesktopCallOpen(false);
      notifiedCallIdsRef.current.clear();
    }
  }, [profile?.uid]);

  useEffect(() => {
    if (isCallRoute || !canOpenDesktopCallWindow) return;
    const offClosed = window.chatlyDesktop?.onCallWindowClosed?.(() => {
      setDesktopCallOpen(false);
    });
    return () => {
      offClosed?.();
    };
  }, [isCallRoute, canOpenDesktopCallWindow]);

  useEffect(() => {
    if (
      isCallRoute ||
      !profile ||
      !incomingCall ||
      incomingCall.id === dismissedCallId ||
      outgoingCallTarget ||
      latchedIncomingCall ||
      desktopCallOpen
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
      });
      window.chatlyDesktop?.flashWindow?.();
    }

    if (canOpenDesktopCallWindow && window.chatlyDesktop?.openCallWindow) {
      setDismissedCallId(incomingCall.id);
      setDesktopCallOpen(true);
      const route = `/call?mode=incoming&callId=${encodeURIComponent(incomingCall.id)}`;
      window.chatlyDesktop
        .openCallWindow(route, incomingCall.callType)
        .catch(() => {
          setDesktopCallOpen(false);
          setLatchedIncomingCall(incomingCall);
        });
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
    canOpenDesktopCallWindow,
    t,
  ]);

  const startCall = useCallback(
    async (target: OutgoingCallTarget) => {
      if (!profile || isCallRoute) return;

      if (canOpenDesktopCallWindow && window.chatlyDesktop?.openCallWindow) {
        const alreadyOpen = await window.chatlyDesktop.isCallWindowOpen?.().catch(() => false);
        if (alreadyOpen || desktopCallOpen) {
          await window.chatlyDesktop.focusCallWindow?.().catch(() => {});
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

      if (outgoingCallTarget || latchedIncomingCall) return;
      setOutgoingCallTarget(target);
    },
    [
      profile,
      isCallRoute,
      canOpenDesktopCallWindow,
      desktopCallOpen,
      outgoingCallTarget,
      latchedIncomingCall,
    ]
  );

  const activeIncomingCall = isCallRoute ? null : latchedIncomingCall;
  const showEmbeddedModal = Boolean(
    profile && !isCallRoute && (outgoingCallTarget || activeIncomingCall)
  );
  const hasActiveCall = Boolean(showEmbeddedModal || desktopCallOpen);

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
