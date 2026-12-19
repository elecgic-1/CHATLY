import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  RefreshCw,
  Volume2,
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

type CallPhase = 'ringing' | 'connecting' | 'connected' | 'reconnecting' | 'failed';

const HARDWARE_FALLBACK_ERRORS = new Set([
  'NotFoundError',
  'DevicesNotFoundError',
  'NotReadableError',
  'TrackStartError',
  'OverconstrainedError',
  'AbortError',
]);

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
  const [activeCallId, setActiveCallId] = useState<string | null>(incomingCall?.id || null);
  const [callState, setCallState] = useState<CallSession | null>(incomingCall);
  const [acceptedLocally, setAcceptedLocally] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [callPhase, setCallPhase] = useState<CallPhase>('ringing');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [durationSec, setDurationSec] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteDescAppliedRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallIdRef = useRef<string | null>(incomingCall?.id || null);
  const loggedRef = useRef(false);
  const closedRef = useRef(false);
  const durationRef = useRef(0);

  const activeCallType: CallType = outgoingTarget?.callType || incomingCall?.callType || 'voice';
  const partnerName =
    outgoingTarget?.calleeName || incomingCall?.callerName || 'CHATLY User';
  const partnerAvatar = outgoingTarget?.calleeAvatar || incomingCall?.callerAvatar;

  const isIncomingRinging =
    Boolean(incomingCall) &&
    !outgoingTarget &&
    !acceptedLocally &&
    callState?.status !== 'accepted';

  const connected = callPhase === 'connected';

  const formatDuration = (secs: number) =>
    `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

  useEffect(() => {
    durationRef.current = durationSec;
  }, [durationSec]);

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
      remoteAudioRef.current
        .play()
        .then(() => setAudioBlocked(false))
        .catch((err: unknown) => {
          const name = (err as { name?: string })?.name;
          if (name === 'NotAllowedError') {
            setAudioBlocked(true);
          }
        });
    }
  };

  useEffect(() => {
    syncMediaElements();
  }, [isIncomingRinging, connected, activeCallId, activeCallType, hasRemoteVideo]);

  const cleanupMedia = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    remoteDescAppliedRef.current = false;
    pendingIceRef.current = [];
  };

  const safeClose = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    cleanupMedia();
    onClose();
  };

  const postCallLogOnce = (conversationId: string | undefined, summary: string) => {
    if (loggedRef.current || !conversationId) return;
    loggedRef.current = true;
    onCallLog?.(conversationId, summary);
  };

  const acquireMediaStream = async (callType: CallType): Promise<MediaStream | null> => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Camera and microphone require HTTPS or localhost in your browser.');
    }

    if (callType === 'video') {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          throw new Error(
            'Camera/microphone permission was denied. Please allow access in your browser.'
          );
        }
        if (HARDWARE_FALLBACK_ERRORS.has(name)) {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            setCameraOff(true);
            const camReason =
              name === 'NotReadableError' || name === 'TrackStartError'
                ? 'Camera is currently in use by another app. Close it and click the camera button to retry.'
                : name === 'NotFoundError' || name === 'DevicesNotFoundError'
                  ? 'No webcam was detected. Continuing with microphone only.'
                  : 'Continuing with microphone only because no camera could be accessed.';
            showToast('Camera unavailable', 'info', camReason);
            return audioOnly;
          } catch (audioErr) {
            const audioErrName = (audioErr as { name?: string })?.name || '';
            if (audioErrName === 'NotAllowedError' || audioErrName === 'PermissionDeniedError') {
              throw new Error('Microphone permission was denied. Please allow access.');
            }
            try {
              const videoOnly = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: true,
              });
              setMuted(true);
              showToast('Microphone unavailable', 'info', 'Continuing with camera only.');
              return videoOnly;
            } catch {
              setMuted(true);
              setCameraOff(true);
              showToast(
                'Listen-only mode',
                'info',
                'No microphone or camera detected — you can still hear/watch the call.'
              );
              return null;
            }
          }
        }
        throw err;
      }
    }

    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw new Error(
          'Microphone permission was denied. Please allow microphone access in your browser.'
        );
      }
      if (HARDWARE_FALLBACK_ERRORS.has(name)) {
        setMuted(true);
        showToast(
          'Listen-only mode',
          'info',
          'No microphone detected — you can still listen to the call.'
        );
        return null;
      }
      throw err;
    }
  };

  const createPeerConnection = async (callType: CallType, isCaller: boolean) => {
    const stream = await acquireMediaStream(callType);
    if (closedRef.current) {
      stream?.getTracks().forEach((t) => t.stop());
      throw new Error('Call cancelled.');
    }

    const iceServers = await fetchIceServers();
    if (closedRef.current) {
      stream?.getTracks().forEach((t) => t.stop());
      throw new Error('Call cancelled.');
    }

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
      const state = pc.connectionState;
      if (state === 'connected') {
        setCallPhase('connected');
      } else if (state === 'connecting') {
        setCallPhase((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
      } else if (state === 'disconnected') {
        setCallPhase('reconnecting');
      } else if (state === 'failed') {
        setCallPhase('failed');
        showToast(
          'Call connection failed',
          'error',
          'Peer-to-peer connection could not be established across this network.'
        );
      }
    };

    pc.oniceconnectionstatechange = () => {
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        setCallPhase('connected');
      } else if (iceState === 'checking') {
        setCallPhase((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
      } else if (iceState === 'disconnected') {
        setCallPhase((prev) => (prev === 'connected' ? 'reconnecting' : prev));
      } else if (iceState === 'failed') {
        setCallPhase('failed');
      }
    };

    localStreamRef.current = stream;
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    }

    // Guarantee SDP m-lines exist when caller lacks mic/camera so partner can still send media
    if (isCaller) {
      const hasAudio = Boolean(stream?.getAudioTracks().length);
      const hasVideo = Boolean(stream?.getVideoTracks().length);
      if (!hasAudio) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }
      if (callType === 'video' && !hasVideo) {
        pc.addTransceiver('video', { direction: 'recvonly' });
      }
    }

    syncMediaElements();
    return pc;
  };

  // Start outgoing call automatically
  useEffect(() => {
    if (!outgoingTarget) return;
    let effectCancelled = false;

    (async () => {
      try {
        const pc = await createPeerConnection(outgoingTarget.callType, true);
        if (effectCancelled || closedRef.current) {
          pc.close();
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
        if (effectCancelled || closedRef.current) {
          await updateCallStatus(callId, 'ended');
          return;
        }
        activeCallIdRef.current = callId;
        setActiveCallId(callId);
      } catch (err: unknown) {
        if (!effectCancelled && (err as Error)?.message !== 'Call cancelled.') {
          showToast(
            'Could not start call',
            'error',
            (err as Error).message || 'Please allow microphone/camera permissions.'
          );
        }
        if (!effectCancelled) {
          safeClose();
        }
      }
    })();

    return () => {
      effectCancelled = true;
    };
  }, [outgoingTarget]);

  // 45-second unanswered ring timeout for outgoing calls
  useEffect(() => {
    if (!outgoingTarget || !activeCallId || callState?.status === 'accepted' || connected) {
      return;
    }
    const timer = window.setTimeout(async () => {
      if (closedRef.current) return;
      await updateCallStatus(activeCallId, 'missed');
      const label = outgoingTarget.callType === 'video' ? 'video call' : 'voice call';
      postCallLogOnce(outgoingTarget.conversationId, `Missed ${label}`);
      showToast('No answer', 'info', `${outgoingTarget.calleeName} did not answer.`);
      safeClose();
    }, 45_000);
    return () => window.clearTimeout(timer);
  }, [outgoingTarget, activeCallId, callState?.status, connected]);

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
        safeClose();
        return;
      }

      if (
        session.status === 'accepted' &&
        session.answer?.sdp &&
        pcRef.current &&
        !remoteDescAppliedRef.current &&
        session.callerId === currentUid
      ) {
        if (pcRef.current.signalingState !== 'have-local-offer') {
          return;
        }
        remoteDescAppliedRef.current = true;
        setCallPhase((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
        try {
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
          syncMediaElements();
        } catch {
          setCallPhase('failed');
        }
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

  // Call duration timer (starts once peer connection connects)
  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => {
      setDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    return () => {
      closedRef.current = true;
      cleanupMedia();
    };
  }, []);

  if (!outgoingTarget && !incomingCall) return null;

  const handleAccept = async () => {
    if (!incomingCall || accepting) return;
    setAccepting(true);
    setAcceptedLocally(true);
    setCallPhase('connecting');

    try {
      const pc = await createPeerConnection(incomingCall.callType, false);
      if (closedRef.current) {
        pc.close();
        return;
      }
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
      syncMediaElements();
    } catch (err: unknown) {
      if ((err as Error)?.message !== 'Call cancelled.') {
        showToast(
          'Call error',
          'error',
          (err as Error).message || 'Unable to access microphone/camera.'
        );
      }
      await updateCallStatus(incomingCall.id, 'ended');
      safeClose();
    } finally {
      setAccepting(false);
    }
  };

  const handleReject = async () => {
    if (incomingCall) {
      await updateCallStatus(incomingCall.id, 'rejected');
      postCallLogOnce(
        incomingCall.conversationId,
        `Declined ${incomingCall.callType === 'video' ? 'video' : 'voice'} call`
      );
    }
    safeClose();
  };

  const handleEnd = async () => {
    const id = activeCallIdRef.current || activeCallId || incomingCall?.id;
    const convId = outgoingTarget?.conversationId || incomingCall?.conversationId;
    if (id) {
      await updateCallStatus(id, 'ended');
    }
    const label = activeCallType === 'video' ? 'Video call' : 'Voice call';
    const summary =
      durationRef.current > 0
        ? `${label} · ${formatDuration(durationRef.current)}`
        : callState?.status === 'accepted' || acceptedLocally
          ? `${label} ended`
          : `Missed ${label.toLowerCase()}`;
    postCallLogOnce(convId, summary);
    safeClose();
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream || stream.getAudioTracks().length === 0) {
      showToast('No microphone detected', 'info', 'Your device has no active microphone track.');
      return;
    }
    const nextMuted = !muted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  };

  const toggleCamera = async () => {
    const stream = localStreamRef.current;
    const videoTracks = stream ? stream.getVideoTracks() : [];

    if (videoTracks.length === 0) {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        showToast('Camera unavailable', 'error', 'Camera access is not supported in this window.');
        return;
      }
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const newTrack = camStream.getVideoTracks()[0];
        if (!newTrack) {
          showToast('No camera detected', 'info', 'Your device did not return a video track.');
          return;
        }
        const targetStream = stream || new MediaStream();
        targetStream.addTrack(newTrack);
        localStreamRef.current = targetStream;

        const pc = pcRef.current;
        if (pc) {
          const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (videoSender) {
            await videoSender.replaceTrack(newTrack);
          } else {
            const videoTransceiver = pc
              .getTransceivers()
              .find((tr) => tr.receiver.track?.kind === 'video');
            if (videoTransceiver) {
              await videoTransceiver.sender.replaceTrack(newTrack);
              videoTransceiver.direction = 'sendrecv';
            } else {
              pc.addTrack(newTrack, targetStream);
            }
          }
        }
        setCameraOff(false);
        syncMediaElements();
      } catch (err: unknown) {
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          showToast(
            'Camera permission blocked',
            'error',
            'Allow Camera access in Windows Settings → Privacy & security → Camera.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          showToast(
            'Camera in use',
            'error',
            'Close other apps using the webcam (Zoom, Discord, Camera, browser) and try again.'
          );
        } else {
          showToast(
            'No camera detected',
            'info',
            'Check that your webcam is plugged in and enabled in Windows Device Manager.'
          );
        }
      }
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

  const formattedTimer = formatDuration(durationSec);
  const statusSubtitle = isIncomingRinging
    ? `Incoming ${activeCallType} call...`
    : callPhase === 'connected'
      ? formattedTimer
      : callPhase === 'reconnecting'
        ? 'Reconnecting...'
        : callPhase === 'failed'
          ? 'Connection failed'
          : callState?.status === 'accepted' || acceptedLocally || callPhase === 'connecting'
            ? 'Connecting...'
            : outgoingTarget
              ? 'Ringing...'
              : 'Connecting...';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0C0B]/92 backdrop-blur-md p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

      <div className="relative w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-3xl border border-[#282825] bg-[#181816] text-[#F5F4F0] overflow-hidden shadow-2xl">
        {activeCallType === 'video' && !isIncomingRinging ? (
          <div className="relative aspect-[3/4] sm:aspect-video max-h-[68dvh] bg-[#0C0C0B] flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {(!connected || !hasRemoteVideo) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0C0C0B]/78">
                <Avatar src={partnerAvatar} name={partnerName} size="xl" />
                <p className="mt-4 font-display text-xl font-semibold">{partnerName}</p>
                <p className="text-sm text-[#9A9A92] mt-1 font-mono tabular-nums">{statusSubtitle}</p>
              </div>
            )}
            {connected && hasRemoteVideo && (
              <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-[#0C0C0B]/75 border border-[#282825] text-xs font-mono font-medium text-[#F5F4F0] tabular-nums">
                {formattedTimer}
              </span>
            )}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute top-3 right-3 sm:top-auto sm:bottom-4 sm:right-4 w-24 sm:w-40 aspect-[3/4] sm:aspect-video rounded-xl object-cover border border-[#2C2C28] bg-[#181816] shadow-lg"
            />
          </div>
        ) : (
          <div className="py-12 sm:py-14 px-5 sm:px-6 flex flex-col items-center justify-center text-center">
            <Avatar src={partnerAvatar} name={partnerName} size="xl" />
            <h2 className="mt-5 font-display text-xl sm:text-2xl font-semibold tracking-tight break-words max-w-full">{partnerName}</h2>
            <p className="mt-1.5 text-sm text-[#9A9A92] font-mono tabular-nums">{statusSubtitle}</p>
          </div>
        )}

        <div className="px-4 sm:px-6 pt-4 sm:py-5 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#111110] border-t border-[#282825] flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
          {audioBlocked && !isIncomingRinging && (
            <button
              type="button"
              onClick={() => syncMediaElements()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5A524] hover:bg-[#E09215] text-[#111110] text-xs font-semibold cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Enable Audio
            </button>
          )}

          {isIncomingRinging ? (
            <>
              <button
                type="button"
                disabled={accepting}
                onClick={handleReject}
                className="flex items-center gap-2 px-6 py-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                <PhoneOff className="w-4 h-4" />
                Decline
              </button>
              <button
                type="button"
                disabled={accepting}
                onClick={handleAccept}
                className="flex items-center gap-2 px-6 py-3 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                <Phone className="w-4 h-4" />
                {accepting ? 'Connecting...' : 'Accept'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`p-3.5 rounded-full transition-colors cursor-pointer ${
                  muted ? 'bg-[#DC2626]/20 text-[#F87171]' : 'bg-[#232320] hover:bg-[#2F2F2B] text-[#F5F4F0]'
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
                        ? 'bg-[#DC2626]/20 text-[#F87171]'
                        : 'bg-[#232320] hover:bg-[#2F2F2B] text-[#F5F4F0]'
                    }`}
                  >
                    {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>
                  <button
                    type="button"
                    onClick={switchCamera}
                    aria-label="Switch camera"
                    className="p-3.5 rounded-full bg-[#232320] hover:bg-[#2F2F2B] text-[#F5F4F0] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleEnd}
                aria-label="End call"
                className="flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-medium transition-colors cursor-pointer"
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
