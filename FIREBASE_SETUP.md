# CHATLY — Firebase & Services Configuration Guide

## 1. Enable Firebase Authentication Providers
1. Open the [Firebase Console](https://console.firebase.google.com/) and select project **`kinetic-fx-kj1d7`**.
2. Go to **Authentication -> Sign-in method**.
3. **Google**: Enabled automatically for web sign-in.
4. **Email/Password**: Click **Add new provider -> Email/Password**, toggle **Enable**, and click **Save** (required for Username + Password registration and login).

## 2. Configure Email OTP Provider (Gmail Relay, Resend, or SendGrid)
In **Secrets / Environment Variables**, set one of:
- `GMAIL_RELAY_URL` (e.g. your Google Apps Script Web App or custom Gmail relay webhook URL accepting JSON `{ to, subject, html, text }`), plus optional `GMAIL_RELAY_SECRET`
- OR `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `CHATLY <noreply@yourdomain.com>`)
- OR `SENDGRID_API_KEY` and `EMAIL_FROM`

Without an email provider key, Google Sign-In works immediately while Email OTP registration reports that email delivery needs configuration (no fake OTP codes are ever shown).

## 3. Deploy Storage Rules, Indexes & Cloud Functions
If using the Firebase CLI locally:
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
cd functions && npm install && npm run build && cd ..
firebase deploy --only functions
```

## 4. Optional WebRTC TURN & App Check
- Set `TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL` in server environment secrets for strict firewall NAT traversal during Voice/Video calls.
- Set `VITE_FIREBASE_APP_CHECK_SITE_KEY` (reCAPTCHA v3 site key) and `VITE_FIREBASE_VAPID_KEY` (Web Push certificate key) if enabling App Check and FCM background push.
