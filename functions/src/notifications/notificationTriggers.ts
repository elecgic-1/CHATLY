import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

export const onNewMessageDispatchPush = onDocumentCreated(
  'conversations/{conversationId}/messages/{messageId}',
  async (event) => {
    const msg = event.data?.data();
    if (!msg) return;
    const conversationId = event.params.conversationId;
    const db = getFirestore();

    const convSnap = await db.collection('conversations').doc(conversationId).get();
    if (!convSnap.exists) return;
    const participants = (convSnap.data()?.participants || []) as string[];
    const recipients = participants.filter((uid) => uid !== msg.senderId);

    const tokenDocs = await Promise.all(
      recipients.map((uid) => db.doc(`users/${uid}/private/info`).get())
    );

    const tokens: string[] = [];
    for (const snap of tokenDocs) {
      const fcmTokens = snap.data()?.fcmTokens;
      if (Array.isArray(fcmTokens)) {
        tokens.push(...fcmTokens);
      }
    }

    if (tokens.length > 0) {
      await getMessaging().sendEachForMulticast({
        tokens,
        notification: {
          title: msg.senderName || 'New CHATLY Message',
          body: msg.type === 'text' ? String(msg.content).slice(0, 120) : `Sent a ${msg.type}`,
        },
        data: { conversationId },
      });
    }
  }
);
