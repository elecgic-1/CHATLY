import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { completePasswordReset, verifyResetCode } from '../../services/auth/authService';
import { evaluatePasswordStrength } from '../../utils/validation';
import { useToast } from '../../contexts/ToastContext';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const oobCode = searchParams.get('oobCode') || '';
  const [checking, setChecking] = useState(Boolean(oobCode));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (!oobCode) {
      setChecking(false);
      setError('Invalid or missing password reset link.');
      return;
    }
    verifyResetCode(oobCode)
      .then((resolvedEmail) => {
        setEmail(resolvedEmail);
        setChecking(false);
      })
      .catch(() => {
        setError('This password reset link is invalid or has expired.');
        setChecking(false);
      });
  }, [oobCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!strength.valid) {
      setError('Password must be at least 8 characters with uppercase, lowercase, and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Confirm password does not match.');
      return;
    }
    setLoading(true);
    try {
      await completePasswordReset(oobCode, password);
      setSuccess(true);
      showToast('Password updated', 'success', 'You can now sign in with your new password.');
      window.setTimeout(() => navigate('/login', { replace: true }), 1800);
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      backTo="/login"
      backLabel="Sign In"
      kicker="Security update"
      headline="Choose a fresh, strong password."
      caption="Mix uppercase, lowercase, and numbers with at least 8 characters."
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-1.5">
            New password
          </h1>
          <p className="text-sm text-[#575652] dark:text-[#B4B3AC]">
            {email ? `Updating password for ${email}` : 'Set a strong new password for your account.'}
          </p>
        </div>

        {checking ? (
          <div className="py-8 text-center text-sm text-[#85847E]">Verifying reset link...</div>
        ) : success ? (
          <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/8 p-4 text-sm text-[#15803D] dark:text-emerald-300 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Password updated! Redirecting to sign in...</span>
          </div>
        ) : error && !email ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 p-3.5 text-sm text-[#B91C1C] dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <Link
              to="/forgot-password"
              className="block w-full text-center py-2.5 px-4 rounded-xl bg-[#E5482E] hover:bg-[#CF3920] text-white text-sm font-semibold transition-colors"
            >
              Request a new link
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
                New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 pr-10 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#E5482E]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#85847E] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {password && <p className="mt-1.5 text-xs text-[#85847E]">Strength: {strength.label}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#575652] dark:text-[#B4B3AC] mb-1.5">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#E5482E]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#E5482E] hover:bg-[#CF3920] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Updating password...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </AuthSplitShell>
  );
}
