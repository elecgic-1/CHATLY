import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

export const resolveUsernameForLogin = onCall(async (request) => {
  const username = String(request.data?.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    throw new HttpsError('invalid-argument', 'Invalid username.');
  }

  const db = getFirestore();
  const usernameSnap = await db.collection('usernames').doc(username).get();
  if (!usernameSnap.exists) {
    throw new HttpsError('unauthenticated', 'Invalid username or password.');
  }

  const uid = usernameSnap.data()!.uid as string;
  const userRecord = await getAuth().getUser(uid);
  if (!userRecord.email) {
    throw new HttpsError('unauthenticated', 'Invalid username or password.');
  }

  return { uid, email: userRecord.email, emailVerified: userRecord.emailVerified };
});
