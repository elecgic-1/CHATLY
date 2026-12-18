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
import { playChimeSound } from '../../utils/validation';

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
  soundEnabled?: boolean;
  onCallLog?: (conversationId: string, summary: string) => void;
  onClose: () => void;
}

export function CallModal({
  currentUid,
  currentDisplayName,
  currentAvatar,
  incomingCall,
  outgoingTarget,
  soundEnabled = true,
  onCallLog,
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
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteDescAppliedRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const cancelledRef = useRef(false);
  const activeCallIdRef = useRef<string | null>(null);

  const activeCallType: CallType = outgoingTarget?.callType || incomingCall?.callType || 'voice';
  const partnerName =
    outgoingTarget?.calleeName || incomingCall?.callerName || 'CHATLY User';
  const partnerAvatar = outgoingTarget?.calleeAvatar || incomingCall?.callerAvatar;

  const isIncomingRinging =
    Boolean(incomingCall) &&
    !outgoingTarget &&
    (callState?.status === 'ringing' || !activeCallId);

  useEffect(() => {
    if (!isIncomingRinging || !soundEnabled) return;
    playChimeSound('call');
    const ringTimer = window.setInterval(() => {
      playChimeSound('call');
    }, 2400);
    return () => window.clearInterval(ringTimer);
  }, [isIncomingRinging, soundEnabled]);

  const syncMediaElements = () => {
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      remoteAudioRef.current.play().catch(() => {});
    }
  };

  // Re-attach streams whenever video elements mount (e.g., after accepting incoming call)
  useEffect(() => {
    syncMediaElements();
  }, [isIncomingRinging, connected, activeCallId, activeCallType, hasRemoteVideo]);

  const cleanupMedia = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    remoteDescAppliedRef.current = false;
    pendingIceRef.current = [];
  };

  const acquireMediaStream = async (callType: CallType): Promise<MediaStream> => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Camera and microphone require HTTPS or localhost in your browser.');
    }

    if (callType === 'video') {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        // If camera is unavailable/in-use, fall back to audio-only so call still connects
        if (
          name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          name === 'NotReadableError' ||
          name === 'TrackStartError' ||
          name === 'OverconstrainedError'
        ) {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            setCameraOff(true);
            showToast(
              'Camera unavailable',
              'info',
              'Continuing call with microphone only because no camera could be accessed.'
            );
            return audioOnly;
          } catch {
            // Try video-only if mic is missing
            return await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
          }
        }
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          throw new Error('Camera/microphone permission was denied. Please allow access in your browser.');
        }
        throw err;
      }
    }

    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error('Microphone permission was denied. Please allow microphone access in your browser.');
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error('No microphone was found on this device.');
      }
      throw err;
    }
  };

  const createPeerConnection = async (callType: CallType) => {
    const stream = await acquireMediaStream(callType);
    if (cancelledRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error('Call cancelled.');
    }

    const iceServers = await fetchIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    pc.ontrack = (event) => {
      const incomingTracks =
        event.streams && event.streams.length > 0
          ? event.streams.flatMap((s) => s.getTracks())
          : [event.track];

      incomingTracks.forEach((track) => {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
        if (track.kind === 'video') {
          setHasRemoteVideo(true);
        }
      });

      syncMediaElements();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnected(true);
      } else if (pc.connectionState === 'failed') {
        setConnected(false);
        showToast(
          'Call connection failed',
          'error',
          'Peer-to-peer connection could not be established across this network.'
        );
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
        setConnected(false);
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        setConnected(true);
      }
    };

    localStreamRef.current = stream;
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    syncMediaElements();
    return pc;
  };

  // Start outgoing call automatically
  useEffect(() => {
    if (!outgoingTarget) return;
    cancelledRef.current = false;

    (async () => {
      try {
        const pc = await createPeerConnection(outgoingTarget.callType);
        if (cancelledRef.current) {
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
        if (cancelledRef.current) {
          await updateCallStatus(callId, 'ended');
          cleanupMedia();
          return;
        }
        activeCallIdRef.current = callId;
        setActiveCallId(callId);
      } catch (err: unknown) {
        if ((err as Error)?.message !== 'Call cancelled.') {
          showToast(
            'Could not start call',
            'error',
            (err as Error).message || 'Please allow microphone/camera permissions.'
          );
        }
        cleanupMedia();
        onClose();
      }
    })();

    return () => {
      cancelledRef.current = true;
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
        syncMediaElements();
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
      cancelledRef.current = true;
      cleanupMedia();
    };
  }, []);

  if (!outgoingTarget && !incomingCall) return null;

  const handleAccept = async () => {
    if (!incomingCall) return;
    cancelledRef.current = false;
    try {
      const pc = await createPeerConnection(incomingCall.callType);
      activeCallIdRef.current = incomingCall.id;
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
      syncMediaElements();
    } catch (err: unknown) {
      if ((err as Error)?.message !== 'Call cancelled.') {
        showToast('Call error', 'error', (err as Error).message || 'Unable to access microphone/camera.');
      }
      await updateCallStatus(incomingCall.id, 'ended');
      cleanupMedia();
      onClose();
    }
  };

  const handleReject = async () => {
    cancelledRef.current = true;
    if (incomingCall) {
      await updateCallStatus(incomingCall.id, 'rejected');
      onCallLog?.(
        incomingCall.conversationId,
        `Declined ${incomingCall.callType === 'video' ? 'video' : 'voice'} call`
      );
    }
    cleanupMedia();
    onClose();
  };

  const handleEnd = async () => {
    cancelledRef.current = true;
    const id = activeCallIdRef.current || activeCallId || incomingCall?.id;
    const convId = outgoingTarget?.conversationId || incomingCall?.conversationId;
    if (id) {
      await updateCallStatus(id, 'ended');
    }
    if (convId) {
      const label = activeCallType === 'video' ? 'Video call' : 'Voice call';
      const summary =
        durationSec > 0 ? `${label} · ${formatTimer}` : `Missed ${label.toLowerCase()}`;
      onCallLog?.(convId, summary);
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
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) {
      showToast('No camera detected', 'info', 'Your device has no active camera track.');
      return;
    }
    const nextOff = !cameraOff;
    videoTracks.forEach((t) => {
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
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      if (localStreamRef.current && newTrack) {
        localStreamRef.current.addTrack(newTrack);
      }
      setFacingMode(nextFacing);
      syncMediaElements();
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
              muted
              className="w-full h-full object-cover"
            />
            {(!connected || !hasRemoteVideo) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75">
                <Avatar src={partnerAvatar} name={partnerName} size="xl" />
                <p className="mt-4 font-display text-xl font-bold">{partnerName}</p>
                <p className="text-sm text-slate-400 mt-1 tabular-nums">
                  {connected ? formatTimer : outgoingTarget ? 'Ringing...' : 'Connecting video...'}
                </p>
              </div>
            )}
            {connected && hasRemoteVideo && (
              <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-slate-950/70 text-xs font-medium text-white tabular-nums">
                {formatTimer}
              </span>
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
