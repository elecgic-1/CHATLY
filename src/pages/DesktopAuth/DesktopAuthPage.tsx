import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  inMemoryPersistence,
  initializeAuth,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Info,
  Laptop,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { firebaseConfig } from '../../services/firebase/config';
import { useAuth } from '../../contexts/AuthContext';
import { Avatar } from '../../components/common/Avatar';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { GoogleButton } from '../../components/auth/GoogleButton';
import { useLanguage } from '../../contexts/LanguageContext';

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
  const { t } = useLanguage();
  const { authReady, firebaseUser, profile } = useAuth();
  const [searchParams] = useSearchParams();
  const callbackParams = useMemo(() => parseValidCallbackParams(searchParams), [searchParams]);

  const [loadingMode, setLoadingMode] = useState<'none' | 'continue' | 'google'>('none');
  const [error, setError] = useState('');
  const [handedOff, setHandedOff] = useState(false);

  const loading = loadingMode !== 'none';

  const hasGoogleProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'google.com')
  );
  const accountLabel = profile?.username
    ? `@${profile.username}`
    : firebaseUser?.displayName || firebaseUser?.email || '';
  const accountName = profile?.displayName || firebaseUser?.displayName || accountLabel;
  const accountAvatar = profile?.avatar || firebaseUser?.photoURL || undefined;
  const accountEmail = firebaseUser?.email || '';

  const handleAuthError = (err: unknown) => {
    const fbErr = err as { code?: string; message?: string };
    if (fbErr.code === 'auth/unauthorized-domain') {
      const host = window.location.hostname;
      setError(
        t('auth.desktopUnauthorized', {
          host,
          project: firebaseConfig.projectId || 'project',
        })
      );
    } else if (fbErr.code === 'auth/popup-blocked') {
      setError(t('auth.desktopPopupBlocked'));
    } else if (fbErr.code === 'auth/popup-closed-by-user') {
      setError(t('auth.desktopPopupClosed'));
    } else if (fbErr.code === 'auth/user-mismatch') {
      setError(t('auth.desktopUserMismatch', { username: accountLabel }));
    } else {
      setError(fbErr.message || t('auth.desktopCouldNotSignIn'));
    }
  };

  const handleContinueAsCurrentUser = async () => {
    if (!callbackParams || !firebaseUser || !hasGoogleProvider) return;
    setError('');
    setLoadingMode('continue');
    try {
      const hintedProvider = new GoogleAuthProvider();
      if (firebaseUser.email) {
        hintedProvider.setCustomParameters({ login_hint: firebaseUser.email });
      }
      const result = await reauthenticateWithPopup(firebaseUser, hintedProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const idToken = credential?.idToken || undefined;
      const accessToken = credential?.accessToken || undefined;

      if (!idToken && !accessToken) {
        throw new Error(t('auth.desktopNoToken'));
      }

      setHandedOff(true);
      submitTokensToDesktopApp({
        port: callbackParams.port,
        state: callbackParams.state,
        idToken,
        accessToken,
      });
    } catch (err: unknown) {
      handleAuthError(err);
      setLoadingMode('none');
    }
  };

  const handleContinueWithGoogle = async () => {
    if (!callbackParams) return;
    setError('');
    setLoadingMode('google');

    let tempApp: FirebaseApp | null = null;
    let tempAuth: Auth | null = null;

    try {
      tempApp = initializeApp(
        firebaseConfig,
        `desktop-google-auth-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      );
      tempAuth = initializeAuth(tempApp, {
        persistence: inMemoryPersistence,
        popupRedirectResolver: browserPopupRedirectResolver,
      });

      const isolatedProvider = new GoogleAuthProvider();
      isolatedProvider.setCustomParameters({ prompt: 'select_account' });

      const result = await signInWithPopup(tempAuth, isolatedProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const idToken = credential?.idToken || undefined;
      const accessToken = credential?.accessToken || undefined;

      if (!idToken && !accessToken) {
        throw new Error(t('auth.desktopNoToken'));
      }

      await signOut(tempAuth).catch(() => {});
      await deleteApp(tempApp).catch(() => {});
      tempAuth = null;
      tempApp = null;

      setHandedOff(true);
      submitTokensToDesktopApp({
        port: callbackParams.port,
        state: callbackParams.state,
        idToken,
        accessToken,
      });
    } catch (err: unknown) {
      handleAuthError(err);
      setLoadingMode('none');
    } finally {
      if (tempAuth) {
        await signOut(tempAuth).catch(() => {});
      }
      if (tempApp) {
        await deleteApp(tempApp).catch(() => {});
      }
    }
  };

  return (
    <div className="min-h-dvh bg-[#ECECE8] dark:bg-[#090908] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-white dark:bg-[#141413] p-6 sm:p-8 shadow-[0_12px_40px_rgba(20,20,19,0.06)] space-y-6">
        <div className="flex items-center justify-between">
          <ChatlyLogo size="sm" />
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92]">
            <Laptop className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            {t('auth.desktopSignIn')}
          </span>
        </div>

        {!callbackParams ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{t('auth.desktopInvalidTitle')}</p>
                <p className="text-xs mt-1 opacity-90">
                  {t('auth.desktopInvalidDesc')}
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
                {t('auth.completingSignIn')}
              </h1>
              <p className="text-sm text-[#575652] dark:text-[#B4B3AC] mt-1.5">
                {t('auth.completingDesc')}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('auth.redirecting')}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
                {t('auth.desktopTitle')}
              </h1>
              <p className="text-sm text-[#575652] dark:text-[#B4B3AC] mt-1.5 leading-relaxed">
                {t('auth.desktopSubtitle')}
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {!authReady ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
              </div>
            ) : firebaseUser && hasGoogleProvider && accountLabel ? (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleContinueAsCurrentUser}
                  disabled={loading}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors disabled:opacity-60 cursor-pointer shadow-sm text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={accountAvatar} name={accountName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {loadingMode === 'continue'
                          ? t('auth.signingIn')
                          : t('auth.desktopContinueAs', { username: accountLabel })}
                      </p>
                      {accountEmail && (
                        <p className="text-[11px] text-white/80 truncate">{accountEmail}</p>
                      )}
                    </div>
                  </div>
                  {loadingMode === 'continue' ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  )}
                </button>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#E4E4E0] dark:border-[#282825]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white dark:bg-[#141413] px-3 text-[#85847E] dark:text-[#7F7E77]">
                      {t('auth.or')}
                    </span>
                  </div>
                </div>

                <GoogleButton
                  onClick={handleContinueWithGoogle}
                  disabled={loading}
                  loading={loadingMode === 'google'}
                  label={t('auth.desktopUseAnotherGoogle')}
                  loadingLabel={t('auth.signingIn')}
                />
              </div>
            ) : (
              <div className="space-y-4">
                {firebaseUser && !hasGoogleProvider && accountLabel && (
                  <div className="rounded-xl border border-[#DFDFDA] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#1A1A18] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={accountAvatar} name={accountName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92]">
                          {t('auth.desktopDetectedAccount')}
                        </p>
                        <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                          {accountLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 text-xs text-[#575652] dark:text-[#B4B3AC] leading-relaxed">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2563EB] dark:text-[#60A5FA]" />
                      <span>{t('auth.desktopPasswordAccountHint')}</span>
                    </div>
                  </div>
                )}

                <GoogleButton
                  onClick={handleContinueWithGoogle}
                  disabled={loading}
                  loading={loadingMode === 'google'}
                  label={t('auth.continueGoogle')}
                  loadingLabel={t('auth.signingIn')}
                />
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
              <ShieldCheck className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
              <span>{t('auth.desktopProtected')}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
