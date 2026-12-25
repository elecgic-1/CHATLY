import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import {
  completePasswordReset,
  extractResetCode,
  sendForgotPasswordEmail,
  verifyForgotPasswordPair,
} from '../../services/auth/authService';
import { EMAIL_REGEX, evaluatePasswordStrength } from '../../utils/validation';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [targetAuthEmail, setTargetAuthEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedUsername = username.trim().replace(/^@+/, '');
    const trimmedEmail = email.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(trimmedUsername)) {
      setError(t('auth.fpPairMismatch'));
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError(t('auth.invalidEmail'));
      return;
    }

    setLoading(true);
    try {
      const { authEmail } = await verifyForgotPasswordPair({
        username: trimmedUsername,
        email: trimmedEmail,
      });
      setTargetAuthEmail(authEmail);
      await sendForgotPasswordEmail(authEmail);
      setStep('reset');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setError((err as Error).message || t('auth.fpFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setError('');
    setResending(true);
    try {
      await sendForgotPasswordEmail(targetAuthEmail || email.trim());
      setCooldown(RESEND_COOLDOWN_SECONDS);
      showToast(t('auth.fpSentTitle'), 'success');
    } catch (err: unknown) {
      setError((err as Error).message || t('auth.fpFailed'));
    } finally {
      setResending(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedCode = extractResetCode(resetCode);
    if (!parsedCode) {
      setError(t('auth.fpCodeRequired'));
      return;
    }
    if (!strength.valid) {
      setError(t('auth.pwRules'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.pwMismatch'));
      return;
    }

    setLoading(true);
    try {
      await completePasswordReset(parsedCode, password);
      showToast(t('auth.rpUpdatedToast'), 'success', t('auth.rpUpdatedToastDesc'));
      navigate('/login', { replace: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (
        code === 'auth/expired-action-code' ||
        code === 'auth/invalid-action-code'
      ) {
        setError(t('auth.fpInvalidCode'));
      } else {
        setError((err as Error).message || t('auth.rpFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      backTo="/login"
      backLabel={t('auth.fpBackLabel')}
      kicker={t('auth.fpKicker')}
      headline={t('auth.fpHeadline')}
      caption={t('auth.fpCaption')}
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-1.5">
            {t('auth.fpTitle')}
          </h1>
          <p className="text-sm text-[#575652] dark:text-[#B4B3AC]">
            {t('auth.fpDesc')}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleSendEmail} className="space-y-4">
            <div>
              <label
                htmlFor="fp-username"
                className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5"
              >
                {t('auth.fpUsernameLabel')}
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#85847E] text-sm">
                  @
                </span>
                <input
                  id="fp-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                  placeholder={t('auth.usernamePlaceholder')}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] pl-8 pr-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#85847E] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="fp-email"
                className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5"
              >
                {t('auth.fpEmailLabel')}
              </label>
              <input
                id="fp-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#85847E] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? t('auth.fpSending') : t('auth.fpSendBtn')}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/8 p-4 text-sm text-[#15803D] dark:text-emerald-300 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-2">
                <p className="font-semibold">{t('auth.fpSentTitle')}</p>
                <p className="text-xs leading-relaxed opacity-90">
                  {t('auth.fpSentDesc', { email: email.trim() })}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={cooldown > 0 || resending}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-2 disabled:opacity-60 disabled:no-underline cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {cooldown > 0
                      ? t('auth.fpResendCooldown', { seconds: cooldown })
                      : t('auth.fpResendBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('request');
                      setError('');
                      setTargetAuthEmail('');
                      setResetCode('');
                      setPassword('');
                      setConfirmPassword('');
                    }}
                    className="text-xs font-medium text-[#575652] dark:text-[#B4B3AC] hover:underline cursor-pointer"
                  >
                    {t('auth.fpChangeEmail')}
                  </button>
                </div>
              </div>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="fp-code"
                  className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5"
                >
                  {t('auth.fpCodeLabel')}
                </label>
                <input
                  id="fp-code"
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder={t('auth.fpCodePlaceholder')}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 py-2.5 text-sm font-mono text-[#141413] dark:text-[#F5F4F0] placeholder:font-sans placeholder:text-[#85847E] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="fp-new-password"
                  className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5"
                >
                  {t('auth.rpNewPwLabel')}
                </label>
                <div className="relative">
                  <input
                    id="fp-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 pr-10 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#85847E] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password && (
                  <p className="mt-1.5 text-xs text-[#85847E]">
                    {t('auth.strengthLabel', { label: strength.label })}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="fp-confirm-password"
                  className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5"
                >
                  {t('auth.confirmPassword')}
                </label>
                <div className="relative">
                  <input
                    id="fp-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 pr-10 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#85847E] cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? t('auth.rpUpdating') : t('auth.fpSubmitReset')}
              </button>
            </form>
          </div>
        )}
      </div>
    </AuthSplitShell>
  );
}
