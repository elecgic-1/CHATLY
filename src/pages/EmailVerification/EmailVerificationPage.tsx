import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, MailCheck } from 'lucide-react';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  requestRegistrationOtp,
  verifyEmailOtpAndCompleteSignup,
} from '../../services/auth/authService';

export default function EmailVerificationPage() {
  const navigate = useNavigate();
  const { pendingRegistration, setPendingRegistration } = useAuth();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState<number>(120);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!pendingRegistration) {
      navigate('/register', { replace: true });
    }
  }, [pendingRegistration, navigate]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  if (!pendingRegistration) return null;

  const formattedCountdown = `${String(Math.floor(countdown / 60)).padStart(2, '0')}:${String(
    countdown % 60
  ).padStart(2, '0')}`;

  const submitOtp = async (code: string) => {
    if (verifying || code.length !== 6) return;
    setError('');
    setVerifying(true);
    try {
      await verifyEmailOtpAndCompleteSignup({
        email: pendingRegistration.email,
        otp: code,
        password: pendingRegistration.password,
        displayName: pendingRegistration.displayName,
        username: pendingRegistration.username,
      });
      setPendingRegistration(null);
      showToast(t('auth.welcomeNewToast'), 'success', t('auth.veVerifiedDesc'));
      navigate('/chat', { replace: true });
    } catch (err: unknown) {
      setError((err as Error).message || t('auth.veFailed'));
      setVerifying(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, idx) => {
        next[idx] = c;
      });
      setDigits(next);
      const focusIdx = Math.min(5, chars.length);
      inputRefs.current[focusIdx]?.focus();
      if (chars.length === 6) {
        submitOtp(next.join(''));
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    const joined = next.join('');
    if (joined.length === 6 && !next.includes('')) {
      submitOtp(joined);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((c, idx) => {
      next[idx] = c;
    });
    setDigits(next);
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
    if (pasted.length === 6) {
      submitOtp(pasted);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || resending) return;
    setError('');
    setResending(true);
    try {
      const res = await requestRegistrationOtp({
        email: pendingRegistration.email,
        username: pendingRegistration.username,
        displayName: pendingRegistration.displayName,
        purpose: 'register',
      });
      setDigits(['', '', '', '', '', '']);
      setCountdown(res.cooldownSeconds || 120);
      inputRefs.current[0]?.focus();
      showToast(t('auth.veNewCodeToast'), 'info', t('auth.veNewCodeDesc'));
    } catch (err: unknown) {
      const customErr = err as Error & { retryAfterSeconds?: number };
      if (customErr.retryAfterSeconds) {
        setCountdown(customErr.retryAfterSeconds);
      }
      setError(customErr.message || t('auth.veResendFailed'));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthSplitShell
      backTo="/register"
      backLabel={t('common.back')}
      kicker={t('auth.veKicker')}
      headline={t('auth.veHeadline')}
      caption={t('auth.veCaption')}
    >
      <div className="space-y-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mx-auto">
          <MailCheck className="w-6 h-6" />
        </div>

        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-2">
            {t('auth.veTitle')}
          </h1>
          <p className="text-sm text-[#575652] dark:text-[#B4B3AC]">
            {t('auth.veSubtitle')}
          </p>
          <p className="font-mono text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] mt-1">
            {pendingRegistration.maskedEmail}
          </p>
          <p className="text-xs text-[#575652] dark:text-[#B4B3AC] mt-3">
            {t('auth.veSpamHint')}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 text-left rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitOtp(digits.join(''));
          }}
          className="space-y-6"
        >
          <div className="flex items-center justify-center gap-2 sm:gap-2.5">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                aria-label={t('auth.veDigitAria', { n: index + 1 })}
                value={digit}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={handlePaste}
                disabled={verifying}
                className="w-11 h-14 sm:w-12 sm:h-14 rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] text-center font-mono text-xl font-semibold text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB] tabular-nums"
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={verifying || digits.join('').length !== 6}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {verifying ? t('auth.veVerifying') : t('auth.veVerifyBtn')}
          </button>
        </form>

        <div className="pt-5 border-t border-[#E4E4E0] dark:border-[#282825] flex items-center justify-between text-xs">
          <span className="text-[#85847E]">{t('auth.veExpires')}</span>
          <button
            type="button"
            onClick={handleResend}
            disabled={countdown > 0 || resending}
            className="font-semibold text-[#2563EB] dark:text-[#60A5FA] disabled:text-[#85847E] tabular-nums cursor-pointer disabled:cursor-not-allowed"
          >
            {resending
              ? t('auth.veSending')
              : countdown > 0
                ? t('auth.veResendIn', { time: formattedCountdown })
                : t('auth.veResendBtn')}
          </button>
        </div>
      </div>
    </AuthSplitShell>
  );
}
