import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { completePasswordResetAndSignIn, verifyResetCode } from '../../services/auth/authService';
import { evaluatePasswordStrength } from '../../utils/validation';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const oobCode = searchParams.get('oobCode') || '';
  const [checking, setChecking] = useState(Boolean(oobCode));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMode, setSuccessMode] = useState<'none' | 'auto' | 'manual'>('none');
  const [loading, setLoading] = useState(false);

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (!oobCode) {
      setChecking(false);
      setError(t('auth.rpInvalid'));
      return;
    }
    verifyResetCode(oobCode)
      .then((resolvedEmail) => {
        setEmail(resolvedEmail);
        setChecking(false);
      })
      .catch(() => {
        setError(t('auth.rpExpired'));
        setChecking(false);
      });
  }, [oobCode, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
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
      const result = await completePasswordResetAndSignIn({
        oobCode,
        newPassword: password,
        email,
      });
      if (result.signedIn) {
        setSuccessMode('auto');
        showToast(t('auth.rpUpdatedToast'), 'success', t('auth.rpUpdatedToastDesc'));
        window.setTimeout(() => {
          navigate(result.needsProfileCompletion ? '/complete-profile' : '/chat', { replace: true });
        }, 700);
      } else {
        setSuccessMode('manual');
        showToast(t('auth.rpUpdatedToast'), 'success', t('auth.rpUpdatedToastManualDesc'));
        window.setTimeout(() => navigate('/login', { replace: true }), 1400);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
        setError(t('auth.rpExpired'));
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
      backLabel={t('auth.signIn')}
      kicker={t('auth.rpKicker')}
      headline={t('auth.rpHeadline')}
      caption={t('auth.rpCaption')}
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-1.5">
            {t('auth.rpTitle')}
          </h1>
          <p className="text-sm text-[#575652] dark:text-[#B4B3AC]">
            {email ? t('auth.rpUpdatingFor', { email }) : t('auth.rpSubtitle')}
          </p>
        </div>

        {checking ? (
          <div className="py-8 text-center text-sm text-[#85847E]">{t('auth.rpChecking')}</div>
        ) : successMode !== 'none' ? (
          <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/8 p-4 text-sm text-[#15803D] dark:text-emerald-300 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{successMode === 'auto' ? t('auth.rpSuccess') : t('auth.rpSuccessManual')}</span>
          </div>
        ) : error && !email ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <Link
              to="/forgot-password"
              className="block w-full text-center py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
            >
              {t('auth.rpRequestNew')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5">
                {t('auth.rpNewPwLabel')}
              </label>
              <div className="relative">
                <input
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
              <label className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5">
                {t('auth.confirmPassword')}
              </label>
              <div className="relative">
                <input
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
              {loading ? t('auth.rpUpdating') : t('auth.rpUpdateBtn')}
            </button>
          </form>
        )}
      </div>
    </AuthSplitShell>
  );
}
