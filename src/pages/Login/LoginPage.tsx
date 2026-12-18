import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, ArrowLeft, ShieldCheck, Mic, Sparkles } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { GoogleButton } from '../../components/auth/GoogleButton';
import { useToast } from '../../contexts/ToastContext';
import {
  loginWithUsernameAndPassword,
  signInWithGoogleAccount,
} from '../../services/auth/authService';

export default function LoginPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Invalid username or password.');
      return;
    }

    setLoading(true);
    try {
      await loginWithUsernameAndPassword({
        username: username.trim(),
        password,
        rememberMe,
      });
      showToast('Welcome back to CHATLY!', 'success');
      navigate('/chat', { replace: true });
    } catch (err: unknown) {
      setError((err as Error).message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const { needsProfileCompletion } = await signInWithGoogleAccount();
      if (needsProfileCompletion) {
        navigate('/complete-profile');
      } else {
        showToast('Welcome back to CHATLY!', 'success');
        navigate('/chat', { replace: true });
      }
    } catch (err: unknown) {
      setError((err as Error).message || 'Google sign-in failed.');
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
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0D9488] dark:text-[#2DD4BF]">
            Welcome Back
          </p>
          <h2
            className="font-display text-3xl xl:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Pick up your threads right where you left off.
          </h2>
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Voice notes & live polls
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Interactive waveforms, speed playback, and instant poll voting.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0D9488]/10 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  24h Notes & Custom Themes
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Expressive chat palettes, nicknames, and quick emoji reactions.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Private username sign-in
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Keep your email hidden behind your unique @username.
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
              Sign in to CHATLY
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              Enter your username and password to continue.
            </p>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-sm text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <GoogleButton onClick={handleGoogle} loading={googleLoading} />

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white dark:bg-[#0E1525] px-3 text-slate-500 dark:text-slate-400">
                  Or sign in with username
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                    @
                  </span>
                  <input
                    id="login-username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                    placeholder="your_username"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] pl-8 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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
              </div>

              <div className="flex items-center justify-between text-sm">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                  />
                  Remember Me
                </label>
                <Link
                  to="/forgot-password"
                  className="font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Login'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
              Don&apos;t have an account?{' '}
              <Link
                to="/register"
                className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline"
              >
                Sign Up
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
