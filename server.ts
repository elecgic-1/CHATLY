import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase client config (non-secret project metadata)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : { projectId: '', apiKey: '' };

const adminApp =
  firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseConfig.projectId })
    : null;

const OTP_SECRET = process.env.OTP_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RESEND_COOLDOWN_MS = 120 * 1000; // 120 seconds
const MAX_OTP_ATTEMPTS = 5;
const MAX_OTP_SENDS_PER_HOUR = 6;

// Server-private directory file (never exposed publicly)
const DATA_DIR = path.resolve(__dirname, '.data');
const DIRECTORY_FILE = path.join(DATA_DIR, 'auth_directory.json');

interface DirectoryEntry {
  uid: string;
  usernameLowercase: string;
  email: string;
  emailVerified: boolean;
  provider: string;
  updatedAt: number;
}

interface OtpRecord {
  emailLower: string;
  otpHash: string;
  salt: string;
  purpose: 'register' | 'verify';
  expiresAt: number;
  used: boolean;
  attempts: number;
  lastSentAt: number;
  sendTimestamps: number[];
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const otpStore = new Map<string, OtpRecord>();
const loginRateLimits = new Map<string, RateLimitBucket>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDirectory(): Record<string, DirectoryEntry> {
  ensureDataDir();
  if (!fs.existsSync(DIRECTORY_FILE)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(DIRECTORY_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function writeDirectory(data: Record<string, DirectoryEntry>): void {
  ensureDataDir();
  fs.writeFileSync(DIRECTORY_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}

function hashOtp(otp: string, salt: string): string {
  return crypto.createHmac('sha256', OTP_SECRET).update(`${salt}:${otp}`).digest('hex');
}

function signProofToken(payload: { email: string; purpose: string; verifiedAt: number }): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', OTP_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyProofToken(token: string, expectedEmail: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', OTP_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    const ageMs = Date.now() - Number(parsed.verifiedAt || 0);
    return (
      typeof parsed.email === 'string' &&
      parsed.email.toLowerCase() === expectedEmail.toLowerCase() &&
      ageMs >= 0 &&
      ageMs <= 15 * 60 * 1000
    );
  } catch {
    return false;
  }
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = loginRateLimits.get(key);
  if (!bucket || now > bucket.resetAt) {
    loginRateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

async function sendOtpEmail(toEmail: string, otpCode: string, displayName: string): Promise<{ ok: boolean; error?: string }> {
  const gmailRelayUrl = process.env.GMAIL_RELAY_URL?.trim();
  const gmailRelaySecret = process.env.GMAIL_RELAY_SECRET?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const sendgridKey = process.env.SENDGRID_API_KEY?.trim();
  const fromAddress = process.env.EMAIL_FROM?.trim() || 'CHATLY <onboarding@resend.dev>';

  const subject = `${otpCode} is your CHATLY verification code`;
  const plainText = `Hi ${displayName}, your CHATLY verification code is ${otpCode}. This code expires in 15 minutes.`;
  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
      <div style="font-size: 22px; font-weight: 700; color: #2563EB; letter-spacing: -0.02em; margin-bottom: 16px;">CHATLY</div>
      <h1 style="font-size: 20px; font-weight: 600; color: #0f172a; margin: 0 0 8px;">Verify your email address</h1>
      <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 24px;">
        Hi ${displayName.replace(/[<>&"']/g, '')}, use the 6-digit verification code below to finish setting up your CHATLY account. This code expires in 15 minutes.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; text-align: center; margin-bottom: 24px;">
        <span style="font-family: 'JetBrains Mono', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: #0f172a;">${otpCode}</span>
      </div>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin: 0;">
        If you did not request this code, you can safely ignore this email. Never share this code with anyone.
      </p>
    </div>
  `;

  if (gmailRelayUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(gmailRelayUrl);
    } catch {
      return { ok: false, error: 'GMAIL_RELAY_URL is not a valid URL.' };
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return { ok: false, error: 'GMAIL_RELAY_URL must use http or https.' };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (gmailRelaySecret) {
      headers['Authorization'] = `Bearer ${gmailRelaySecret}`;
      headers['x-relay-secret'] = gmailRelaySecret;
    }

    const resp = await fetch(parsedUrl.toString(), {
      method: 'POST',
      redirect: 'follow',
      headers,
      body: JSON.stringify({
        to: toEmail,
        subject,
        html: htmlContent,
        htmlBody: htmlContent,
        text: plainText,
        body: plainText,
        from: fromAddress,
      }),
    });

    const rawText = await resp.text();
    if (!resp.ok) {
      return { ok: false, error: `Gmail Relay error (${resp.status}): ${rawText}` };
    }
    try {
      const json = JSON.parse(rawText);
      if (json && (json.ok === false || json.success === false || json.error)) {
        return { ok: false, error: `Gmail Relay error: ${json.error || 'Relay rejected request'}` };
      }
    } catch {
      // Non-JSON 2xx response from Apps Script/relay is acceptable
    }
    return { ok: true };
  }

  if (resendKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [toEmail],
        subject,
        html: htmlContent,
      }),
    });
    if (!resp.ok) {
      const text = await resp.text();
      return { ok: false, error: `Resend API error (${resp.status}): ${text}` };
    }
    return { ok: true };
  }

  if (sendgridKey) {
    const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sendgridKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: toEmail }] }],
        from: { email: fromAddress.includes('<') ? fromAddress.match(/<(.+)>/)?.[1] || fromAddress : fromAddress, name: 'CHATLY' },
        subject,
        content: [{ type: 'text/html', value: htmlContent }],
      }),
    });
    if (!resp.ok) {
      const text = await resp.text();
      return { ok: false, error: `SendGrid API error (${resp.status}): ${text}` };
    }
    return { ok: true };
  }

  return {
    ok: false,
    error: 'EMAIL_PROVIDER_NOT_CONFIGURED',
  };
}

async function verifyBearerToken(req: express.Request): Promise<{ uid: string; email?: string; email_verified?: boolean } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ') || !adminApp) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      email_verified: decoded.email_verified,
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Health & capabilities check (never exposes secrets)
  app.get('/api/system/capabilities', (_req, res) => {
    const hasGmailRelay = Boolean(process.env.GMAIL_RELAY_URL?.trim());
    const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
    const hasSendgrid = Boolean(process.env.SENDGRID_API_KEY?.trim());
    const hasTurn = Boolean(process.env.TURN_URL?.trim());
    res.json({
      emailOtpConfigured: hasGmailRelay || hasResend || hasSendgrid,
      emailProvider: hasGmailRelay ? 'gmail_relay' : hasResend ? 'resend' : hasSendgrid ? 'sendgrid' : null,
      turnConfigured: hasTurn,
      firebaseProjectId: firebaseConfig.projectId || null,
    });
  });

  // Check if username or email is already in backend directory
  app.post('/api/auth/check-availability', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const dir = readDirectory();

    let usernameTaken = false;
    let emailTaken = false;

    if (username) {
      const key = username.toLowerCase();
      usernameTaken = Boolean(dir[key]);
    }
    if (email) {
      emailTaken = Object.values(dir).some((entry) => entry.email.toLowerCase() === email);
    }

    res.json({ usernameTaken, emailTaken });
  });

  // Request or resend 6-digit OTP email
  app.post('/api/otp/send', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : 'there';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const purpose = req.body?.purpose === 'verify' ? 'verify' : 'register';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ message: 'Please enter a valid email address.' });
      return;
    }

    const dir = readDirectory();
    if (purpose === 'register') {
      if (Object.values(dir).some((entry) => entry.email.toLowerCase() === email)) {
        res.status(409).json({ message: 'An account with this email already exists.' });
        return;
      }
      if (username && dir[username.toLowerCase()]) {
        res.status(409).json({ message: 'This username is already taken.' });
        return;
      }
    }

    const now = Date.now();
    const existing = otpStore.get(email);
    const oneHourAgo = now - 60 * 60 * 1000;
    const recentSends = (existing?.sendTimestamps || []).filter((ts) => ts > oneHourAgo);

    if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      res.status(429).json({
        errorCode: 'RESEND_COOLDOWN',
        retryAfterSeconds: waitSeconds,
        message: `Please wait ${waitSeconds}s before requesting a new code.`,
      });
      return;
    }

    if (recentSends.length >= MAX_OTP_SENDS_PER_HOUR) {
      res.status(429).json({
        errorCode: 'RATE_LIMITED',
        message: 'Too many verification code requests. Please try again later.',
      });
      return;
    }

    // Generate cryptographically random 6-digit OTP & invalidate prior OTP
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(otpCode, salt);

    const dispatch = await sendOtpEmail(email, otpCode, displayName);
    if (!dispatch.ok) {
      if (dispatch.error === 'EMAIL_PROVIDER_NOT_CONFIGURED') {
        res.status(503).json({
          errorCode: 'EMAIL_PROVIDER_NOT_CONFIGURED',
          message:
            'Email OTP provider is not configured. Add GMAIL_RELAY_URL (or RESEND_API_KEY / SENDGRID_API_KEY) in server environment secrets to send real verification codes.',
        });
        return;
      }
      res.status(502).json({
        errorCode: 'EMAIL_DISPATCH_FAILED',
        message: 'Unable to deliver verification email right now. Please check email provider settings.',
      });
      return;
    }

    otpStore.set(email, {
      emailLower: email,
      otpHash,
      salt,
      purpose,
      expiresAt: now + OTP_TTL_MS,
      used: false,
      attempts: 0,
      lastSentAt: now,
      sendTimestamps: [...recentSends, now],
    });

    res.json({
      sent: true,
      maskedEmail: maskEmail(email),
      expiresInSeconds: OTP_TTL_MS / 1000,
      cooldownSeconds: RESEND_COOLDOWN_MS / 1000,
    });
  });

  // Verify 6-digit OTP
  app.post('/api/otp/verify', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

    if (!email || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ message: 'Please enter a valid 6-digit verification code.' });
      return;
    }

    const record = otpStore.get(email);
    if (!record) {
      res.status(400).json({ message: 'No active verification code found. Please request a new code.' });
      return;
    }

    if (record.used) {
      res.status(400).json({ message: 'This verification code has already been used. Please request a new one.' });
      return;
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(email);
      res.status(400).json({ message: 'This verification code has expired. Please request a new code.' });
      return;
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      record.used = true;
      res.status(429).json({ message: 'Too many invalid attempts. Please request a new verification code.' });
      return;
    }

    const candidateHash = hashOtp(otp, record.salt);
    const candidateBuf = Buffer.from(candidateHash, 'hex');
    const expectedBuf = Buffer.from(record.otpHash, 'hex');

    if (candidateBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
      record.attempts += 1;
      const remaining = MAX_OTP_ATTEMPTS - record.attempts;
      res.status(400).json({
        message: remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many invalid attempts. Please request a new verification code.',
      });
      return;
    }

    record.used = true;
    const verificationProof = signProofToken({
      email,
      purpose: record.purpose,
      verifiedAt: Date.now(),
    });

    res.json({ verified: true, verificationProof });
  });

  // Sync username -> email lookup directory (authenticated with Firebase ID token)
  app.post('/api/auth/sync-directory', async (req, res) => {
    const decoded = await verifyBearerToken(req);
    if (!decoded) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const previousUsername = typeof req.body?.previousUsername === 'string' ? req.body.previousUsername.trim() : '';
    const verificationProof = typeof req.body?.verificationProof === 'string' ? req.body.verificationProof : '';
    const provider = typeof req.body?.provider === 'string' ? req.body.provider : 'password';

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      res.status(400).json({ message: 'Invalid username format.' });
      return;
    }

    const email = decoded.email;
    if (!email) {
      res.status(400).json({ message: 'Authenticated account must have an email.' });
      return;
    }

    const isVerified = Boolean(decoded.email_verified) || (verificationProof ? verifyProofToken(verificationProof, email) : false);

    const dir = readDirectory();
    const key = username.toLowerCase();

    if (dir[key] && dir[key].uid !== decoded.uid) {
      res.status(409).json({ message: 'Username is already claimed by another user.' });
      return;
    }

    // Remove previous username mapping owned by this UID if renamed
    if (previousUsername && previousUsername.toLowerCase() !== key) {
      const prevKey = previousUsername.toLowerCase();
      if (dir[prevKey]?.uid === decoded.uid) {
        delete dir[prevKey];
      }
    }

    dir[key] = {
      uid: decoded.uid,
      usernameLowercase: key,
      email,
      emailVerified: isVerified || Boolean(dir[key]?.emailVerified),
      provider,
      updatedAt: Date.now(),
    };

    writeDirectory(dir);
    res.json({ synced: true, emailVerified: dir[key].emailVerified });
  });

  // Secure Username + Password Login Verification (never leaks emails on failed lookup)
  app.post('/api/auth/login-username', async (req, res) => {
    const ip = req.ip || 'unknown';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ message: 'Username and password are required.' });
      return;
    }

    if (!checkRateLimit(`login:${ip}:${username.toLowerCase()}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ message: 'Too many login attempts. Please try again in 15 minutes.' });
      return;
    }

    const dir = readDirectory();
    const entry = dir[username.toLowerCase()];

    if (!entry) {
      res.status(401).json({ message: 'Invalid username or password.' });
      return;
    }

    if (!firebaseConfig.apiKey) {
      res.status(500).json({ message: 'Firebase Web API key is not configured.' });
      return;
    }

    // Verify password directly with Firebase Authentication Identity Toolkit
    const authResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: entry.email,
          password,
          returnSecureToken: true,
        }),
      }
    );

    if (!authResp.ok) {
      res.status(401).json({ message: 'Invalid username or password.' });
      return;
    }

    if (!entry.emailVerified) {
      res.status(403).json({
        errorCode: 'EMAIL_NOT_VERIFIED',
        email: entry.email,
        maskedEmail: maskEmail(entry.email),
        message: 'Please verify your email address before signing in.',
      });
      return;
    }

    res.json({ ok: true, email: entry.email });
  });

  // WebRTC ICE server configuration (STUN + optional TURN)
  app.get('/api/rtc/ice-servers', async (req, res) => {
    const decoded = await verifyBearerToken(req);
    if (!decoded) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ];

    if (process.env.TURN_URL?.trim()) {
      iceServers.push({
        urls: process.env.TURN_URL.trim(),
        username: process.env.TURN_USERNAME?.trim() || undefined,
        credential: process.env.TURN_CREDENTIAL?.trim() || undefined,
      });
    }

    res.json({ iceServers });
  });

  // Vite middleware in dev, static assets in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CHATLY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
