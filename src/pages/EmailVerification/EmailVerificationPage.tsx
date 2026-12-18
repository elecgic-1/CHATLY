import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertCircle, MailCheck } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  requestRegistrationOtp,
  verifyEmailOtpAndCompleteSignup,
} from '../../services/auth/authService';

export default function EmailVerificationPage() {
  const navigate = useNavigate();
  const { pendingRegistration, setPendingRegistration } = useAuth();
  const { showToast } = useToast();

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
      showToast('Welcome to CHATLY!', 'success', 'Your email has been verified.');
      navigate('/chat', { replace: true });
    } catch (err: unknown) {
      setError((err as Error).message || 'Verification failed. Please check your code.');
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
      showToast('New code sent', 'info', 'Previous verification codes are now invalid.');
    } catch (err: unknown) {
      const customErr = err as Error & { retryAfterSeconds?: number };
      if (customErr.retryAfterSeconds) {
        setCountdown(customErr.retryAfterSeconds);
      }
      setError(customErr.message || 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] chat-canvas-bg flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/register"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <ChatlyLogo size="sm" />
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 sm:p-8 shadow-sm text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <MailCheck className="w-6 h-6" />
          </div>

          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Verify Your Email
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">
            We&apos;ve sent a verification code to your email address.
          </p>
          <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-200 mb-3">
            {pendingRegistration.maskedEmail}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-[#F4F6FA] dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 mb-6">
            Didn&apos;t see the code in your inbox? Please check your{' '}
            <span className="font-semibold">Spam</span> or{' '}
            <span className="font-semibold">Junk</span> folder.
          </p>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 text-left rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-sm text-rose-700 dark:text-rose-300">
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
            <div className="flex items-center justify-center gap-2 sm:gap-3">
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
                  aria-label={`Verification digit ${index + 1}`}
                  value={digit}
                  onChange={(e) => handleDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  onPaste={handlePaste}
                  disabled={verifying}
                  className="w-11 h-13 sm:w-12 sm:h-14 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] text-center font-mono text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] tabular-nums"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={verifying || digits.join('').length !== 6}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {verifying ? 'Verifying...' : 'Verify'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
            <span className="text-slate-500 dark:text-slate-400">Expires in 15 minutes</span>
            <button
              type="button"
              onClick={handleResend}
              disabled={countdown > 0 || resending}
              className="font-semibold text-[#1D4ED8] dark:text-blue-400 disabled:text-slate-400 dark:disabled:text-slate-500 tabular-nums cursor-pointer disabled:cursor-not-allowed"
            >
              {resending
                ? 'Sending...'
                : countdown > 0
                  ? `Resend Code (${formattedCountdown})`
                  : 'Resend Code'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
