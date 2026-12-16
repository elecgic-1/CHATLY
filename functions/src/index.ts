import { getApps, initializeApp } from 'firebase-admin/app';

if (!getApps().length) {
  initializeApp();
}

export { requestEmailOtp, verifyEmailOtp } from './otp/otpService';
export { resolveUsernameForLogin } from './auth/usernameLookup';
export { onNewMessageDispatchPush } from './notifications/notificationTriggers';
