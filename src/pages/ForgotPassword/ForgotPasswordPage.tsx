import React, { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { sendForgotPasswordEmail } from '../../services/auth/authService';
import { EMAIL_REGEX } from '../../utils/validation';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      await sendForgotPasswordEmail(email.trim());
      setSent(true);
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      backTo="/login"
      backLabel="Back to Login"
      kicker="Account recovery"
      headline="Get back into your conversations safely."
      caption="We'll send a time-limited reset link to the email attached to your account."
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-1.5">
            Reset password
          </h1>
          <p className="text-sm text-[#575652] dark:text-[#B4B3AC]">
            Enter your registered email address to receive a reset link.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {sent ? (
          <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/8 p-4 text-sm text-[#15803D] dark:text-emerald-300 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold mb-1">Check your inbox</p>
              <p className="text-xs leading-relaxed opacity-90">
                If an account is registered with that email address, a password reset link has been
                sent. Check your Spam folder if you don&apos;t see it.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="fp-email"
                className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5"
              >
                Registered Email
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#85847E] focus:outline-none focus:ring-2 focus:ring-[#E5482E]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#E5482E] hover:bg-[#CF3920] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Sending reset link...' : 'Send Reset Link'}
            </button>
          </form>
        )}
      </div>
    </AuthSplitShell>
  );
}
