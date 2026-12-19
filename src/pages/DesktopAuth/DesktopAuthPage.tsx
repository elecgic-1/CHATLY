import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { AlertCircle, CheckCircle2, ExternalLink, Laptop, ShieldCheck } from 'lucide-react';
import { auth, firebaseConfig, googleProvider } from '../../services/firebase/config';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { GoogleButton } from '../../components/auth/GoogleButton';

function parseValidCallbackParams(searchParams: URLSearchParams): {
  port: number;
  state: string;
} | null {
  const rawPort = (searchParams.get('port') || '').trim();
  const rawState = (searchParams.get('state') || '').trim();

  if (!/^\d{1,5}$/.test(rawPort)) return null;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  if (!/^[a-f0-9]{32,128}$/i.test(rawState)) return null;

  return { port, state: rawState };
}

function submitTokensToDesktopApp(params: {
  port: number;
  state: string;
  idToken?: string;
  accessToken?: string;
}) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = `http://127.0.0.1:${params.port}/auth/callback`;
  form.style.display = 'none';

  const appendField = (name: string, value: string) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  };

  appendField('state', params.state);
  if (params.idToken) appendField('idToken', params.idToken);
  if (params.accessToken) appendField('accessToken', params.accessToken);

  document.body.appendChild(form);
  form.submit();
}

export default function DesktopAuthPage() {
  const [searchParams] = useSearchParams();
  const callbackParams = useMemo(() => parseValidCallbackParams(searchParams), [searchParams]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [handedOff, setHandedOff] = useState(false);

  const handleContinueWithGoogle = async () => {
    if (!callbackParams) return;
    setError('');
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const idToken = credential?.idToken || undefined;
      const accessToken = credential?.accessToken || undefined;

      if (!idToken && !accessToken) {
        throw new Error('Google did not return a sign-in token. Please try again.');
      }

      setHandedOff(true);
      submitTokensToDesktopApp({
        port: callbackParams.port,
        state: callbackParams.state,
        idToken,
        accessToken,
      });
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        setError(
          `Domain "${host}" is not authorized in Firebase Authentication (${firebaseConfig.projectId || 'project'}).`
        );
      } else if (fbErr.code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Please allow popups and try again.');
      } else if (fbErr.code === 'auth/popup-closed-by-user') {
        setError('Sign-in window was closed before completing.');
      } else {
        setError(fbErr.message || 'Could not sign in with Google.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#ECECE8] dark:bg-[#090908] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-white dark:bg-[#141413] p-6 sm:p-8 shadow-[0_12px_40px_rgba(20,20,19,0.06)] space-y-6">
        <div className="flex items-center justify-between">
          <ChatlyLogo size="sm" />
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92]">
            <Laptop className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            Desktop Sign-In
          </span>
        </div>

        {!callbackParams ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Invalid or expired sign-in link</p>
                <p className="text-xs mt-1 opacity-90">
                  Please click Continue with Google inside the Chatly desktop app to start a new
                  sign-in session.
                </p>
              </div>
            </div>
          </div>
        ) : handedOff ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-[#141413] dark:text-[#F5F4F0]">
                Returning to Chatly
              </h1>
              <p className="text-sm text-[#575652] dark:text-[#B4B3AC] mt-1.5">
                Sending your Google sign-in securely to the desktop app. You can close this tab if
                it doesn&apos;t redirect automatically.
              </p>
            </div>
            <a
              href="chatly://open"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Open Chatly App
            </a>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
                Sign in to Chatly Desktop
              </h1>
              <p className="text-sm text-[#575652] dark:text-[#B4B3AC] mt-1.5 leading-relaxed">
                Continue with Google here in your browser, and we&apos;ll send your session right
                back to the Chatly desktop app.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <GoogleButton
              onClick={handleContinueWithGoogle}
              loading={loading}
              label="Continue with Google"
              loadingLabel="Signing in..."
            />

            <div className="flex items-center gap-2 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
              <ShieldCheck className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
              <span>Protected one-time local handoff back to your Chatly app.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
