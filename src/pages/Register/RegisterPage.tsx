import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  MailCheck,
  Users,
  PhoneCall,
} from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { GoogleButton } from '../../components/auth/GoogleButton';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  EMAIL_REGEX,
  evaluatePasswordStrength,
  validateDisplayName,
  validateUsername,
} from '../../utils/validation';
import { isUsernameAvailable } from '../../services/users/userService';
import { requestRegistrationOtp, signInWithGoogleAccount } from '../../services/auth/authService';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setPendingRegistration } = useAuth();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [usernameMsg, setUsernameMsg] = useState('');
  const [formError, setFormError] = useState('');
  const [providerNotice, setProviderNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameStatus('idle');
      setUsernameMsg('');
      return;
    }
    const err = validateUsername(trimmed);
    if (err) {
      setUsernameStatus('invalid');
      setUsernameMsg(err);
      return;
    }

    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(trimmed);
        setUsernameStatus(available ? 'available' : 'taken');
        setUsernameMsg(available ? `@${trimmed} is available` : 'This username is already taken.');
      } catch {
        setUsernameStatus('idle');
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setProviderNotice('');

    const nameErr = validateDisplayName(displayName);
    if (nameErr) {
      setFormError(nameErr);
      return;
    }

    if (!EMAIL_REGEX.test(email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    const userErr = validateUsername(username);
    if (userErr) {
      setFormError(userErr);
      return;
    }

    if (!strength.valid) {
      setFormError('Password must be at least 8 characters with uppercase, lowercase, and a number.');
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Confirm password does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const available = await isUsernameAvailable(username);
      if (!available) {
        setUsernameStatus('taken');
        setUsernameMsg('This username is already taken.');
        setFormError('Please choose a different username.');
        setSubmitting(false);
        return;
      }

      const res = await requestRegistrationOtp({
        email: email.trim(),
        username: username.trim(),
        displayName: displayName.trim(),
        purpose: 'register',
      });

      setPendingRegistration({
        displayName: displayName.trim(),
        email: email.trim(),
        username: username.trim(),
        password,
        maskedEmail: res.maskedEmail,
      });

      showToast(
        'Verification code sent',
        'success',
        `Check ${res.maskedEmail} for your 6-digit code.`
      );
      navigate('/verify-email');
    } catch (err: unknown) {
      const customErr = err as Error & { errorCode?: string };
      if (customErr.errorCode === 'EMAIL_PROVIDER_NOT_CONFIGURED') {
        setProviderNotice(
          'Email OTP delivery requires GMAIL_RELAY_URL (or RESEND_API_KEY / SENDGRID_API_KEY) in AI Studio Secrets. You can also sign up immediately using Continue with Google below.'
        );
      } else {
        setFormError(customErr.message || 'Unable to register right now.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setFormError('');
    setGoogleLoading(true);
    try {
      const { needsProfileCompletion } = await signInWithGoogleAccount();
      if (needsProfileCompletion) {
        navigate('/complete-profile');
      } else {
        showToast('Welcome back to CHATLY!', 'success');
        navigate('/chat');
      }
    } catch (err: unknown) {
      setFormError((err as Error).message || 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] flex">
      {/* Left Brand Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-[42%] flex-col justify-between p-12 border-r border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0E1525] chat-canvas-bg">
        <div className="flex items-center justify-between">
          <Link to="/">
            <ChatlyLogo size="md" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </Link>
        </div>

        <div className="max-w-md space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-blue-400">
            Create Account
          </p>
          <h2
            className="font-display text-3xl xl:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Your workspace for fast, personal conversation.
          </h2>
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center shrink-0">
                <MailCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Verified 6-digit onboarding
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Register with email OTP or Google Sign-In with full username & password setup.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0D9488]/10 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Instant directory discovery
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Find friends by partial display name or @username and start chatting right away.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  HD WebRTC voice & video
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Crystal-clear 1:1 calling with instant call summary logs in chat.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          CHATLY Signal · Connect. Chat. Together.
        </p>
      </aside>

      {/* Right Form Column */}
      <div className="flex-1 flex flex-col justify-center py-10 px-4 sm:px-8">
        <div className="max-w-md w-full mx-auto">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </Link>
            <ChatlyLogo size="sm" />
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 sm:p-8 shadow-sm">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-1.5">
              Create your CHATLY account
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              Join CHATLY and start connecting with people.
            </p>

            {formError && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-sm text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {providerNotice && (
              <div className="mb-5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                <p className="font-semibold mb-1">Email Provider Configuration Required</p>
                <p>{providerNotice}</p>
              </div>
            )}

            <GoogleButton onClick={handleGoogle} loading={googleLoading} />

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white dark:bg-[#0E1525] px-3 text-slate-500 dark:text-slate-400">
                  Or register with email
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* 1. Display Name */}
              <div>
                <label
                  htmlFor="reg-displayName"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="reg-displayName"
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>

              {/* 2. Email */}
              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>

              {/* 3. Username */}
              <div>
                <label
                  htmlFor="reg-username"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                    @
                  </span>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                    placeholder="alex_rivera"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] pl-8 pr-9 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                  {usernameStatus === 'checking' && (
                    <Loader2 className="w-4 h-4 animate-spin text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                  {usernameStatus === 'available' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                  {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                    <AlertCircle className="w-4 h-4 text-rose-500 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                {usernameMsg && (
                  <p
                    className={`mt-1 text-xs ${
                      usernameStatus === 'available'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {usernameMsg}
                  </p>
                )}
              </div>

              {/* 4. Password */}
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      {[0, 1, 2, 3].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 flex-1 rounded-full transition-colors ${
                            step <= strength.score
                              ? strength.score <= 1
                                ? 'bg-rose-500'
                                : strength.score === 2
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Strength: {strength.label}</span>
                      <span>8+ chars, upper, lower, number</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Confirm Password */}
              <div>
                <label
                  htmlFor="reg-confirm"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    Passwords do not match.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Sending verification code...' : 'Continue'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
              Already have an account?{' '}
              <Link
                to="/login"
                className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline"
              >
                Sign In
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
