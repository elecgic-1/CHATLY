import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  confirmPasswordReset,
  verifyPasswordResetCode,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  fetchSignInMethodsForEmail,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  createCompleteUserProfile,
  getUserPublicProfile,
  setPresenceStatus,
} from '../users/userService';

export async function requestRegistrationOtp(params: {
  email: string;
  username: string;
  displayName: string;
  purpose?: 'register' | 'verify';
}): Promise<{ maskedEmail: string; cooldownSeconds: number; expiresInSeconds: number }> {
  const resp = await fetch('/api/otp/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email.trim(),
      username: params.username.trim(),
      displayName: params.displayName.trim(),
      purpose: params.purpose || 'register',
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    const err = new Error(data.message || 'Failed to send verification code.') as Error & {
      errorCode?: string;
      retryAfterSeconds?: number;
    };
    err.errorCode = data.errorCode;
    err.retryAfterSeconds = data.retryAfterSeconds;
    throw err;
  }
  return data;
}

export async function verifyEmailOtpAndCompleteSignup(params: {
  email: string;
  otp: string;
  password: string;
  displayName: string;
  username: string;
}): Promise<void> {
  const verifyResp = await fetch('/api/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email.trim(),
      otp: params.otp.trim(),
    }),
  });
  const verifyData = await verifyResp.json();
  if (!verifyResp.ok) {
    throw new Error(verifyData.message || 'Invalid verification code.');
  }

  let credential;
  try {
    credential = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password sign-in is not enabled in Firebase Console yet. Enable Authentication > Sign-in method > Email/Password in your Firebase Console, or use Continue with Google.'
      );
    }
    if (code === 'auth/email-already-in-use') {
      throw new Error('This email address is already registered. Please sign in instead.');
    }
    throw err;
  }

  await updateProfile(credential.user, {
    displayName: params.displayName.trim(),
  });

  await createCompleteUserProfile({
    uid: credential.user.uid,
    displayName: params.displayName.trim(),
    username: params.username.trim(),
    email: params.email.trim(),
    emailVerified: true,
    provider: 'password',
    verificationProof: verifyData.verificationProof,
  });
}

export async function loginWithUsernameAndPassword(params: {
  username: string;
  password: string;
  rememberMe: boolean;
}): Promise<void> {
  await setPersistence(auth, params.rememberMe ? browserLocalPersistence : browserSessionPersistence);

  const resp = await fetch('/api/auth/login-username', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: params.username.trim(),
      password: params.password,
    }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    const err = new Error(data.message || 'Invalid username or password.') as Error & {
      errorCode?: string;
      email?: string;
      maskedEmail?: string;
    };
    err.errorCode = data.errorCode;
    err.email = data.email;
    err.maskedEmail = data.maskedEmail;
    throw err;
  }

  await signInWithEmailAndPassword(auth, data.email, params.password);
}

export async function signInWithGoogleAccount(): Promise<{
  uid: string;
  needsProfileCompletion: boolean;
}> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const existingProfile = await getUserPublicProfile(result.user.uid);
    return {
      uid: result.user.uid,
      needsProfileCompletion: !existingProfile,
    };
  } catch (err: unknown) {
    const fbErr = err as { code?: string; customData?: { email?: string } };
    if (fbErr.code === 'auth/account-exists-with-different-credential' && fbErr.customData?.email) {
      const methods = await fetchSignInMethodsForEmail(auth, fbErr.customData.email);
      throw new Error(
        `An account already exists with ${fbErr.customData.email} using ${methods.join(', ') || 'password'}. Sign in with your username and password first to keep your account secure.`
      );
    }
    if (fbErr.code === 'auth/popup-closed-by-user') {
      throw new Error('Google sign-in window was closed before completing.');
    }
    throw err;
  }
}

export async function sendForgotPasswordEmail(email: string): Promise<void> {
  const actionCodeSettings = {
    url: `${window.location.origin}/reset-password`,
    handleCodeInApp: true,
  };
  try {
    await sendPasswordResetEmail(auth, email.trim(), actionCodeSettings);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    // Never reveal whether an email exists in the system
    if (code === 'auth/user-not-found') {
      return;
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    }
    throw err;
  }
}

export async function verifyResetCode(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function completePasswordReset(oobCode: string, newPassword: string): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function changeCurrentPassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('You must be signed in with an email/password account to change password.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

export async function logoutCurrentUser(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    await setPresenceStatus(uid, false);
  }
  await signOut(auth);
}
