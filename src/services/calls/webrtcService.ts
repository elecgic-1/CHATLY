import {
  collection,
  doc,
  setDoc,
  updateDoc,
  addDoc,
  writeBatch,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from '../firebase/config';
import { resolveOwnerUids } from '../users/accountProfilesService';
import type { CallSession, CallType } from '../../types/chatly';

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
    ],
  },
];

const ICE_CACHE_TTL_MS = 10 * 60 * 1000;
const ICE_FETCH_TIMEOUT_MS = 1500;
let iceServersCache: { servers: RTCIceServer[]; expiresAt: number } | null = null;
let iceServersInFlight: Promise<RTCIceServer[]> | null = null;

export async function fetchIceServers(): Promise<RTCIceServer[]> {
  if (iceServersCache && iceServersCache.expiresAt > Date.now()) {
    return iceServersCache.servers;
  }
  if (iceServersInFlight) {
    return iceServersInFlight;
  }

  iceServersInFlight = (async (): Promise<RTCIceServer[]> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), ICE_FETCH_TIMEOUT_MS);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Missing token');
      const resp = await fetch('/api/rtc/ice-servers', {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          iceServersCache = {
            servers: data.iceServers,
            expiresAt: Date.now() + ICE_CACHE_TTL_MS,
          };
          return data.iceServers;
        }
      }
    } catch {
      // Fall back quickly to public STUN so calls never stall on slow server wakeups
    } finally {
      window.clearTimeout(timer);
      iceServersInFlight = null;
    }
    return DEFAULT_STUN_SERVERS;
  })();

  return iceServersInFlight;
}

export function prefetchIceServers(): void {
  if (iceServersCache && iceServersCache.expiresAt > Date.now()) return;
  void fetchIceServers();
}

function buildIceCandidatePayload(senderId: string, candidate: RTCIceCandidateInit) {
  const payload: Record<string, unknown> = {
    senderId,
    candidate: candidate.candidate || '',
    createdAt: serverTimestamp(),
  };
  if (typeof candidate.sdpMid === 'string' && candidate.sdpMid.length > 0) {
    payload.sdpMid = candidate.sdpMid.slice(0, 64);
  }
  if (typeof candidate.sdpMLineIndex === 'number' && Number.isInteger(candidate.sdpMLineIndex)) {
    payload.sdpMLineIndex = candidate.sdpMLineIndex;
  }
  return payload;
}

export async function startOutgoingCall(params: {
  conversationId: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  calleeId: string;
  participantIds: string[];
  callType: CallType;
  pc: RTCPeerConnection;
  onCallIdReady?: (callId: string) => void;
}): Promise<string> {
  const callId = `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const callRef = doc(db, 'calls', callId);
  const candidatesRef = collection(db, 'calls', callId, 'candidates');

  // Queue ICE candidates until call doc exists in Firestore
  const pendingCandidates: RTCIceCandidateInit[] = [];
  let docCreated = false;

  pcBindIce(params.pc, (candidate) => {
    if (!candidate.candidate) return;
    if (!docCreated) {
      pendingCandidates.push(candidate);
      return;
    }
    addDoc(candidatesRef, buildIceCandidatePayload(params.callerId, candidate)).catch(() => {});
  });

  const offer = await params.pc.createOffer();
  await params.pc.setLocalDescription(offer);

  const now = serverTimestamp();
  const participantIds = Array.from(
    new Set([params.callerId, params.calleeId, ...params.participantIds])
  ).slice(0, 10);
  const ownerUids = await resolveOwnerUids(participantIds);
  const payload: Record<string, unknown> = {
    conversationId: params.conversationId,
    callerId: params.callerId,
    callerName: params.callerName.slice(0, 60),
    calleeId: params.calleeId,
    participantIds,
    ownerUids,
    callType: params.callType,
    status: 'ringing',
    offer: { type: offer.type, sdp: offer.sdp || '' },
    createdAt: now,
    updatedAt: now,
  };
  if (params.callerAvatar) {
    payload.callerAvatar = params.callerAvatar.slice(0, 1000);
  }

  try {
    await setDoc(callRef, payload);
    docCreated = true;
    params.onCallIdReady?.(callId);

    // Flush all already-gathered candidates in one batch without blocking signaling listener
    if (pendingCandidates.length > 0) {
      const queued = pendingCandidates.splice(0, pendingCandidates.length);
      const batch = writeBatch(db);
      for (const c of queued) {
        batch.set(doc(candidatesRef), buildIceCandidatePayload(params.callerId, c));
      }
      batch.commit().catch(() => {
        for (const c of queued) {
          addDoc(candidatesRef, buildIceCandidatePayload(params.callerId, c)).catch(() => {});
        }
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `calls/${callId}`);
  }

  return callId;
}

export async function answerIncomingCall(params: {
  call: CallSession;
  currentUid: string;
  pc: RTCPeerConnection;
}): Promise<void> {
  const callRef = doc(db, 'calls', params.call.id);
  const candidatesRef = collection(db, 'calls', params.call.id, 'candidates');

  pcBindIce(params.pc, (candidate) => {
    if (!candidate.candidate) return;
    addDoc(candidatesRef, buildIceCandidatePayload(params.currentUid, candidate)).catch(() => {});
  });

  if (params.call.offer?.sdp) {
    await params.pc.setRemoteDescription(
      new RTCSessionDescription({
        type: params.call.offer.type as RTCSdpType,
        sdp: params.call.offer.sdp,
      })
    );
  }

  const answer = await params.pc.createAnswer();
  await params.pc.setLocalDescription(answer);

  try {
    await updateDoc(callRef, {
      status: 'accepted',
      answer: { type: answer.type, sdp: answer.sdp || '' },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `calls/${params.call.id}`);
  }
}

export async function sendCallOffer(
  callId: string,
  offer: RTCSessionDescriptionInit
): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      offer: { type: offer.type, sdp: offer.sdp || '' },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `calls/${callId}`);
  }
}

export async function sendCallAnswer(
  callId: string,
  answer: RTCSessionDescriptionInit
): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      answer: { type: answer.type, sdp: answer.sdp || '' },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `calls/${callId}`);
  }
}

export async function updateCallStatus(
  callId: string,
  status: 'rejected' | 'ended' | 'missed'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Call may already be in terminal state
  }
}

export function subscribeIncomingCalls(
  uid: string,
  onCall: (call: CallSession | null) => void,
  ownerUid?: string
): Unsubscribe {
  const isSub = Boolean(ownerUid && uid !== ownerUid);
  const q = isSub
    ? query(collection(db, 'calls'), where('ownerUids', 'array-contains', ownerUid!))
    : query(collection(db, 'calls'), where('participantIds', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const incoming = snap.docs
        .map((d) => ({ ...(d.data() as Omit<CallSession, 'id'>), id: d.id }))
        .filter((c) => {
          if (c.status !== 'ringing' || c.calleeId !== uid) return false;
          const createdMs = c.createdAt?.toMillis?.() ?? nowMs;
          // Ignore abandoned ringing docs older than 3 minutes
          return nowMs - createdMs < 3 * 60 * 1000;
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))[0];
      onCall(incoming || null);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'calls')
  );
}

export function subscribeCallSession(
  callId: string,
  onUpdate: (call: CallSession | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      onUpdate(
        snap.exists() ? ({ ...(snap.data() as Omit<CallSession, 'id'>), id: snap.id }) : null
      );
    },
    (error) => handleFirestoreError(error, OperationType.GET, `calls/${callId}`)
  );
}

export function subscribeRemoteIceCandidates(
  callId: string,
  localUid: string,
  onCandidate: (init: RTCIceCandidateInit) => void
): Unsubscribe {
  const seenIds = new Set<string>();
  return onSnapshot(
    collection(db, 'calls', callId, 'candidates'),
    (snap) => {
      for (const change of snap.docChanges()) {
        if (change.type === 'added' && !seenIds.has(change.doc.id)) {
          seenIds.add(change.doc.id);
          const data = change.doc.data();
          if (data.senderId !== localUid && typeof data.candidate === 'string' && data.candidate) {
            const candidateInit: RTCIceCandidateInit = {
              candidate: data.candidate,
            };
            if (typeof data.sdpMid === 'string' && data.sdpMid.length > 0) {
              candidateInit.sdpMid = data.sdpMid;
            }
            if (typeof data.sdpMLineIndex === 'number') {
              candidateInit.sdpMLineIndex = data.sdpMLineIndex;
            }
            onCandidate(candidateInit);
          }
        }
      }
    },
    () => {}
  );
}

function pcBindIce(
  pc: RTCPeerConnection,
  onLocalCandidate: (init: RTCIceCandidateInit) => void
): void {
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      onLocalCandidate(event.candidate.toJSON());
    }
  };
}
