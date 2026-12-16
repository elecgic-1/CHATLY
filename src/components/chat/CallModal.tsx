import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  RefreshCw,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import {
  answerIncomingCall,
  fetchIceServers,
  startOutgoingCall,
  subscribeCallSession,
  subscribeRemoteIceCandidates,
  updateCallStatus,
} from '../../services/calls/webrtcService';
import type { CallSession, CallType } from '../../types/chatly';
import { useToast } from '../../contexts/ToastContext';

interface OutgoingCallTarget {
  conversationId: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar?: string;
  participantIds: string[];
  callType: CallType;
}

interface CallModalProps {
  currentUid: string;
  currentDisplayName: string;
  currentAvatar?: string;
  incomingCall: CallSession | null;
  outgoingTarget: OutgoingCallTarget | null;
  onClose: () => void;
}

export function CallModal({
  currentUid,
  currentDisplayName,
  currentAvatar,
  incomingCall,
  outgoingTarget,
  onClose,
}: CallModalProps) {
  const { showToast } = useToast();
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [callState, setCallState] = useState<CallSession | null>(incomingCall);
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [durationSec, setDurationSec] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteDescAppliedRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  const activeCallType: CallType = outgoingTarget?.callType || incomingCall?.callType || 'voice';
  const partnerName =
    outgoingTarget?.calleeName || incomingCall?.callerName || 'CHATLY User';
  const partnerAvatar = outgoingTarget?.calleeAvatar || incomingCall?.callerAvatar;

  const cleanupMedia = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    remoteDescAppliedRef.current = false;
    pendingIceRef.current = [];
  };

  const attachLocalStream = (stream: MediaStream) => {
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  };

  const createPeerConnection = async (callType: CallType) => {
    const iceServers = await fetchIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        remoteStream.addTrack(track);
      });
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnected(true);
      } else if (
        pc.connectionState === 'disconnected' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed'
      ) {
        setConnected(false);
      }
    };

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video' ? { facingMode } : false,
    });
    attachLocalStream(stream);
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    return pc;
  };

  // Start outgoing call automatically
  useEffect(() => {
    if (!outgoingTarget) return;
    let cancelled = false;

    (async () => {
      try {
        const pc = await createPeerConnection(outgoingTarget.callType);
        if (cancelled) {
          cleanupMedia();
          return;
        }
        const callId = await startOutgoingCall({
          conversationId: outgoingTarget.conversationId,
          callerId: currentUid,
          callerName: currentDisplayName,
          callerAvatar: currentAvatar,
          calleeId: outgoingTarget.calleeId,
          participantIds: outgoingTarget.participantIds,
          callType: outgoingTarget.callType,
          pc,
        });
        if (!cancelled) {
          setActiveCallId(callId);
        }
      } catch (err: unknown) {
        showToast(
          'Could not start call',
          'error',
          (err as Error).message || 'Please allow microphone/camera permissions.'
        );
        cleanupMedia();
        onClose();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [outgoingTarget]);

  // Listen to call signaling updates & ICE candidates
  useEffect(() => {
    const id = activeCallId || incomingCall?.id;
    if (!id) return;

    const unsubCall = subscribeCallSession(id, async (session) => {
      setCallState(session);
      if (!session) return;

      if (
        session.status === 'rejected' ||
        session.status === 'ended' ||
        session.status === 'missed'
      ) {
        cleanupMedia();
        onClose();
        return;
      }

      if (
        session.status === 'accepted' &&
        session.answer?.sdp &&
        pcRef.current &&
        !remoteDescAppliedRef.current &&
        session.callerId === currentUid
      ) {
        remoteDescAppliedRef.current = true;
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription({
            type: session.answer.type as RTCSdpType,
            sdp: session.answer.sdp,
          })
        );
        for (const c of pendingIceRef.current) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        pendingIceRef.current = [];
        setConnected(true);
      }
    });

    const unsubIce = subscribeRemoteIceCandidates(id, currentUid, async (candidate) => {
      if (pcRef.current && pcRef.current.remoteDescription) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        pendingIceRef.current.push(candidate);
      }
    });

    return () => {
      unsubCall();
      unsubIce();
    };
  }, [activeCallId, incomingCall?.id, currentUid]);

  // Call duration timer
  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => {
      setDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, []);

  if (!outgoingTarget && !incomingCall) return null;

  const isIncomingRinging =
    Boolean(incomingCall) &&
    !outgoingTarget &&
    (callState?.status === 'ringing' || !activeCallId);

  const handleAccept = async () => {
    if (!incomingCall) return;
    try {
      const pc = await createPeerConnection(incomingCall.callType);
      setActiveCallId(incomingCall.id);
      remoteDescAppliedRef.current = true;
      await answerIncomingCall({
        call: incomingCall,
        currentUid,
        pc,
      });
      for (const c of pendingIceRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      pendingIceRef.current = [];
      setConnected(true);
    } catch (err: unknown) {
      showToast('Call error', 'error', (err as Error).message || 'Unable to access microphone/camera.');
      await updateCallStatus(incomingCall.id, 'ended');
      cleanupMedia();
      onClose();
    }
  };

  const handleReject = async () => {
    if (incomingCall) {
      await updateCallStatus(incomingCall.id, 'rejected');
    }
    cleanupMedia();
    onClose();
  };

  const handleEnd = async () => {
    const id = activeCallId || incomingCall?.id;
    if (id) {
      await updateCallStatus(id, 'ended');
    }
    cleanupMedia();
    onClose();
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !muted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !cameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setCameraOff(nextOff);
  };

  const switchCamera = async () => {
    if (!pcRef.current || activeCallType !== 'video') return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newTrack = newStream.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && newTrack) {
        await sender.replaceTrack(newTrack);
      }
      localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
      if (localStreamRef.current && newTrack) {
        localStreamRef.current.removeTrack(localStreamRef.current.getVideoTracks()[0]);
        localStreamRef.current.addTrack(newTrack);
      }
      setFacingMode(nextFacing);
    } catch {
      showToast('Camera switch unavailable', 'info', 'Only one camera was detected.');
    }
  };

  const formatTimer = `${String(Math.floor(durationSec / 60)).padStart(2, '0')}:${String(
    durationSec % 60
  ).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      <div className="relative w-full max-w-2xl rounded-3xl border border-slate-800 bg-slate-900 text-white overflow-hidden shadow-2xl">
        {activeCallType === 'video' && !isIncomingRinging ? (
          <div className="relative aspect-video bg-slate-950 flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            {!connected && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75">
                <Avatar src={partnerAvatar} name={partnerName} size="xl" />
                <p className="mt-4 font-display text-xl font-bold">{partnerName}</p>
                <p className="text-sm text-slate-400 mt-1">
                  {outgoingTarget ? 'Ringing...' : 'Connecting video...'}
                </p>
              </div>
            )}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-4 right-4 w-32 sm:w-40 aspect-video rounded-xl object-cover border border-slate-700 bg-slate-900 shadow-lg"
            />
          </div>
        ) : (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center">
            <Avatar src={partnerAvatar} name={partnerName} size="xl" />
            <h2 className="mt-5 font-display text-2xl font-bold">{partnerName}</h2>
            <p className="mt-1.5 text-sm text-slate-400 tabular-nums">
              {isIncomingRinging
                ? `Incoming ${activeCallType} call...`
                : connected
                  ? formatTimer
                  : 'Calling...'}
            </p>
          </div>
        )}

        <div className="px-6 py-5 bg-slate-950/90 border-t border-slate-800 flex items-center justify-center gap-4">
          {isIncomingRinging ? (
            <>
              <button
                type="button"
                onClick={handleReject}
                className="flex items-center gap-2 px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                Decline
              </button>
              <button
                type="button"
                onClick={handleAccept}
                className="flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Phone className="w-4 h-4" />
                Accept
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`p-3.5 rounded-full transition-colors cursor-pointer ${
                  muted ? 'bg-rose-600/20 text-rose-400' : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {activeCallType === 'video' && (
                <>
                  <button
                    type="button"
                    onClick={toggleCamera}
                    aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
                    className={`p-3.5 rounded-full transition-colors cursor-pointer ${
                      cameraOff
                        ? 'bg-rose-600/20 text-rose-400'
                        : 'bg-slate-800 hover:bg-slate-700 text-white'
                    }`}
                  >
                    {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={switchCamera}
                    aria-label="Switch camera"
                    className="p-3.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleEnd}
                aria-label="End call"
                className="flex items-center gap-2 px-6 py-3.5 rounded-full bg-rose-600 hover:bg-rose-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
                End Call
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
