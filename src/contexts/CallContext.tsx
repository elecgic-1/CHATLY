import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CallModal } from '../components/chat/CallModal';
import { useAuth } from './AuthContext';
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

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { profile, privateInfo, incomingCall } = useAuth();
  const [outgoingCallTarget, setOutgoingCallTarget] = useState<OutgoingCallTarget | null>(null);
  const [latchedIncomingCall, setLatchedIncomingCall] = useState<CallSession | null>(null);
  const [dismissedCallId, setDismissedCallId] = useState<string | null>(null);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());

  const soundEnabled = privateInfo?.settings?.soundEnabled !== false;

  useEffect(() => {
    if (!profile) {
      setOutgoingCallTarget(null);
      setLatchedIncomingCall(null);
      setDismissedCallId(null);
      notifiedCallIdsRef.current.clear();
    }
  }, [profile?.uid]);

  useEffect(() => {
    if (
      profile &&
      incomingCall &&
      incomingCall.id !== dismissedCallId &&
      !outgoingCallTarget &&
      !latchedIncomingCall
    ) {
      setLatchedIncomingCall(incomingCall);

      if (!notifiedCallIdsRef.current.has(incomingCall.id)) {
        notifiedCallIdsRef.current.add(incomingCall.id);
        const callerName = incomingCall.callerName || 'Someone';
        const isVideo = incomingCall.callType === 'video';
        const title = isVideo ? 'Incoming video call' : 'Incoming voice call';
        const body = `${callerName} is calling you (${isVideo ? 'Video' : 'Voice'})`;

        // Always notify immediately for incoming calls on desktop/browser, even if the app window is open
        triggerDesktopAlert(title, body, {
          icon: incomingCall.callerAvatar,
          tag: `call-${incomingCall.id}`,
          force: true,
          requireInteraction: true,
        });
        window.chatlyDesktop?.flashWindow?.();
      }
    }
  }, [profile, incomingCall, dismissedCallId, outgoingCallTarget, latchedIncomingCall]);

  const startCall = useCallback(
    (target: OutgoingCallTarget) => {
      if (!profile || outgoingCallTarget || latchedIncomingCall) return;
      setOutgoingCallTarget(target);
    },
    [profile, outgoingCallTarget, latchedIncomingCall]
  );

  const activeIncomingCall = latchedIncomingCall;
  const hasActiveCall = Boolean(profile && (outgoingCallTarget || activeIncomingCall));

  return (
    <CallContext.Provider value={{ startCall, hasActiveCall }}>
      {children}
      {hasActiveCall && profile && (
        <CallModal
          key={
            outgoingCallTarget
              ? `out-${outgoingCallTarget.conversationId}-${outgoingCallTarget.callType}-${outgoingCallTarget.calleeId}`
              : `in-${activeIncomingCall?.id}`
          }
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
