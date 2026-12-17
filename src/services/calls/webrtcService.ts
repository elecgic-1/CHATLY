import {
  collection,
  doc,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from '../firebase/config';
import type { CallSession, CallType } from '../../types/chatly';
import { createNotification } from '../notifications/notificationService';

export async function fetchIceServers(): Promise<RTCIceServer[]> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('Missing token');
    const resp = await fetch('/api/rtc/ice-servers', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        return data.iceServers;
      }
    }
  } catch {
    // Fall back to public STUN
  }
  return [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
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
}): Promise<string> {
  const callId = `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const callRef = doc(db, 'calls', callId);
  const candidatesRef = collection(db, 'calls', callId, 'candidates');

  // Queue ICE candidates once call doc exists
  const pendingCandidates: RTCIceCandidateInit[] = [];
  let docCreated = false;

  pcBindIce(params.pc, (candidate) => {
    if (!docCreated) {
      pendingCandidates.push(candidate);
      return;
    }
    addDoc(candidatesRef, {
      senderId: params.callerId,
      candidate: candidate.candidate || '',
      sdpMid: candidate.sdpMid || '',
      sdpMLineIndex: candidate.sdpMLineIndex ?? 0,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  });

  const offer = await params.pc.createOffer();
  await params.pc.setLocalDescription(offer);

  const now = serverTimestamp();
  const payload: Record<string, unknown> = {
    conversationId: params.conversationId,
    callerId: params.callerId,
    callerName: params.callerName.slice(0, 60),
    calleeId: params.calleeId,
    participantIds: Array.from(new Set([params.callerId, params.calleeId, ...params.participantIds])).slice(0, 10),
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

    for (const c of pendingCandidates) {
      await addDoc(candidatesRef, {
        senderId: params.callerId,
        candidate: c.candidate || '',
        sdpMid: c.sdpMid || '',
        sdpMLineIndex: c.sdpMLineIndex ?? 0,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `calls/${callId}`);
  }

  createNotification({
    userId: params.calleeId,
    senderId: params.callerId,
    type: 'incoming_call',
    title: `Incoming ${params.callType} call`,
    content: `${params.callerName} is calling you on CHATLY.`,
    conversationId: params.conversationId,
  }).catch(() => {});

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
    addDoc(candidatesRef, {
      senderId: params.currentUid,
      candidate: candidate.candidate || '',
      sdpMid: candidate.sdpMid || '',
      sdpMLineIndex: candidate.sdpMLineIndex ?? 0,
      createdAt: serverTimestamp(),
    }).catch(() => {});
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
  onCall: (call: CallSession | null) => void
): Unsubscribe {
  const q = query(
    collection(db, 'calls'),
    where('participantIds', 'array-contains', uid)
  );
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
      onUpdate(snap.exists() ? ({ ...(snap.data() as Omit<CallSession, 'id'>), id: snap.id }) : null);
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
          if (data.senderId !== localUid && data.candidate) {
            onCandidate({
              candidate: data.candidate,
              sdpMid: data.sdpMid,
              sdpMLineIndex: data.sdpMLineIndex,
            });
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
