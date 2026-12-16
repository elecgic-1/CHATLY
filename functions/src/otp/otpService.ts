import * as crypto from 'node:crypto';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

const OTP_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 120 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(code: string, salt: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${salt}:${code}`).digest('hex');
}

export const requestEmailOtp = onCall(async (request) => {
  const email = String(request.data?.email || '').trim().toLowerCase();
  const displayName = String(request.data?.displayName || 'there').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Valid email is required.');
  }

  const db = getFirestore();
  const docRef = db.collection('otpVerifications').doc(crypto.createHash('sha256').update(email).digest('hex'));
  const existing = await docRef.get();
  const now = Date.now();

  if (existing.exists) {
    const data = existing.data()!;
    if (now - (data.lastSentAt || 0) < RESEND_COOLDOWN_MS) {
      throw new HttpsError('resource-exhausted', 'Please wait 120 seconds before requesting another code.');
    }
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const secret = process.env.OTP_SIGNING_SECRET || 'configure-otp-signing-secret';
  const otpHash = hashCode(otpCode, salt, secret);

  const gmailRelayUrl = process.env.GMAIL_RELAY_URL?.trim();
  const gmailRelaySecret = process.env.GMAIL_RELAY_SECRET?.trim();
  const resendKey = process.env.RESEND_API_KEY;
  const html = `<p>Hi ${displayName}, your CHATLY verification code is <strong>${otpCode}</strong>. It expires in 15 minutes.</p>`;
  const subject = `${otpCode} is your CHATLY verification code`;

  if (gmailRelayUrl) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (gmailRelaySecret) {
      headers['Authorization'] = `Bearer ${gmailRelaySecret}`;
      headers['x-relay-secret'] = gmailRelaySecret;
    }
    const resp = await fetch(gmailRelayUrl, {
      method: 'POST',
      redirect: 'follow',
      headers,
      body: JSON.stringify({ to: email, subject, html, htmlBody: html }),
    });
    if (!resp.ok) {
      throw new HttpsError('internal', 'Failed to send verification email via Gmail relay.');
    }
  } else {
    if (!resendKey) {
      throw new HttpsError('failed-precondition', 'GMAIL_RELAY_URL or RESEND_API_KEY is not configured in Functions environment.');
    }

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'CHATLY <onboarding@resend.dev>',
        to: [email],
        subject,
        html,
      }),
    });

    if (!resp.ok) {
      throw new HttpsError('internal', 'Failed to send verification email.');
    }
  }

  await docRef.set({
    emailHash: crypto.createHash('sha256').update(email).digest('hex'),
    otpHash,
    salt,
    expiresAt: now + OTP_TTL_MS,
    used: false,
    attempts: 0,
    lastSentAt: now,
  });

  return { sent: true, cooldownSeconds: 120 };
});

export const verifyEmailOtp = onCall(async (request) => {
  const email = String(request.data?.email || '').trim().toLowerCase();
  const otp = String(request.data?.otp || '').trim();
  if (!email || !/^\d{6}$/.test(otp)) {
    throw new HttpsError('invalid-argument', 'Valid email and 6-digit code are required.');
  }

  const db = getFirestore();
  const docRef = db.collection('otpVerifications').doc(crypto.createHash('sha256').update(email).digest('hex'));
  const snap = await docRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Verification code not found.');
  }

  const data = snap.data()!;
  if (data.used || Date.now() > data.expiresAt) {
    throw new HttpsError('failed-precondition', 'Verification code expired or already used.');
  }
  if ((data.attempts || 0) >= MAX_ATTEMPTS) {
    throw new HttpsError('resource-exhausted', 'Maximum verification attempts exceeded.');
  }

  const secret = process.env.OTP_SIGNING_SECRET || 'configure-otp-signing-secret';
  const expected = Buffer.from(data.otpHash, 'hex');
  const candidate = Buffer.from(hashCode(otp, data.salt, secret), 'hex');
  if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
    await docRef.update({ attempts: FieldValue.increment(1) });
    throw new HttpsError('invalid-argument', 'Incorrect verification code.');
  }

  await docRef.update({ used: true, verifiedAt: Date.now() });
  return { verified: true };
});
