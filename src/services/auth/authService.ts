import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithCredential,
  signOut,
  sendPasswordResetEmail,
  confirmPasswordReset,
  verifyPasswordResetCode,
  updateProfile,
  updatePassword,
  linkWithCredential,
  reauthenticateWithPopup,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  fetchSignInMethodsForEmail,
} from 'firebase/auth';
import { auth, firebaseConfig, googleProvider } from '../firebase/config';
import {
  createCompleteUserProfile,
  getUserPublicProfile,
  removeCurrentDeviceSession,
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

export function isDesktopExternalAuthAvailable(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.chatlyDesktop?.isDesktop &&
      window.chatlyDesktop?.startGoogleAuth &&
      window.chatlyDesktop?.onGoogleAuthResult &&
      window.chatlyDesktop?.onGoogleAuthError
  );
}

async function signInWithDesktopSystemBrowser(): Promise<{
  uid: string;
  needsProfileCompletion: boolean;
}> {
  const bridge = window.chatlyDesktop;
  if (
    !bridge?.startGoogleAuth ||
    !bridge?.onGoogleAuthResult ||
    !bridge?.onGoogleAuthError
  ) {
    throw new Error('Desktop browser sign-in bridge is unavailable.');
  }

  await setPersistence(auth, browserLocalPersistence);

  const tokens = await new Promise<{ idToken: string | null; accessToken: string | null }>(
    (resolve, reject) => {
      let settled = false;
      let offResult: (() => void) | undefined;
      let offError: (() => void) | undefined;

      const cleanup = () => {
        window.clearTimeout(timer);
        offResult?.();
        offError?.();
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        bridge.cancelGoogleAuth?.().catch(() => {});
        reject(new Error('Google sign-in timed out. Please try again.'));
      }, 5 * 60 * 1000);

      offResult = bridge.onGoogleAuthResult!((payload) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(payload);
      });

      offError = bridge.onGoogleAuthError!((payload) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(payload?.message || 'Google sign-in was cancelled.'));
      });

      bridge.startGoogleAuth!().catch((err: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err instanceof Error ? err : new Error('Could not open your browser for sign-in.'));
      });
    }
  );

  if (!tokens.idToken && !tokens.accessToken) {
    throw new Error('Google sign-in did not return valid credentials.');
  }

  const credential = GoogleAuthProvider.credential(
    tokens.idToken || undefined,
    tokens.accessToken || undefined
  );
  const result = await signInWithCredential(auth, credential);
  const existingProfile = await getUserPublicProfile(result.user.uid);
  return {
    uid: result.user.uid,
    needsProfileCompletion: !existingProfile,
  };
}

export async function signInWithGoogleAccount(): Promise<{
  uid: string;
  needsProfileCompletion: boolean;
}> {
  try {
    if (isDesktopExternalAuthAvailable()) {
      return await signInWithDesktopSystemBrowser();
    }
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
    if (fbErr.code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Domain "${host}" is not authorized in Firebase Authentication yet. Add "${host}" in Firebase Console (Project: ${firebaseConfig.projectId || 'your-project'}) → Authentication → Settings → Authorized domains.`
      );
    }
    if (fbErr.code === 'auth/popup-blocked') {
      throw new Error('The Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
    }
    if (fbErr.code === 'auth/operation-not-allowed') {
      throw new Error('Google sign-in is not enabled in Firebase Console. Enable Authentication → Sign-in method → Google.');
    }
    if (fbErr.code === 'auth/popup-closed-by-user') {
      throw new Error('Google sign-in window was closed before completing.');
    }
    throw err;
  }
}

export async function completeGoogleUserSetup(params: {
  displayName: string;
  username: string;
  password: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Your Google session expired. Please sign in with Google again.');
  }

  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  const credential = EmailAuthProvider.credential(user.email, params.password);

  const attachOrUpdatePassword = async () => {
    if (hasPasswordProvider) {
      await updatePassword(user, params.password);
      return;
    }
    try {
      await linkWithCredential(user, credential);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/provider-already-linked') {
        await updatePassword(user, params.password);
        return;
      }
      throw err;
    }
  };

  try {
    await attachOrUpdatePassword();
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleProvider);
      await attachOrUpdatePassword();
    } else if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password sign-in is not enabled in Firebase Console yet. Enable Authentication → Sign-in method → Email/Password so Google accounts can also set a password.'
      );
    } else {
      throw err;
    }
  }

  await updateProfile(user, {
    displayName: params.displayName.trim(),
  });

  await createCompleteUserProfile({
    uid: user.uid,
    displayName: params.displayName.trim(),
    username: params.username.trim(),
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    provider: 'google.com',
    avatar: user.photoURL || undefined,
  });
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
    await Promise.allSettled([
      setPresenceStatus(uid, false),
      removeCurrentDeviceSession(uid),
    ]);
  }
  await signOut(auth);
}
