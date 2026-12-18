import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  MessageSquare,
  Mic,
  Sparkles,
  Users,
  PhoneCall,
  ShieldCheck,
  ArrowRight,
  Sun,
  Moon,
  X,
  Play,
  Check,
} from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useTheme } from '../../contexts/ThemeContext';
import { CHAT_THEMES, getChatTheme } from '../../utils/validation';
import type { ChatThemeId } from '../../types/chatly';

type InfoModalType = 'about' | 'privacy' | 'terms' | 'contact' | null;

const FEATURES = [
  {
    number: '01',
    icon: MessageSquare,
    title: 'Real-Time Signal & Receipts',
    description:
      'Instant delivery with live typing indicators, mini seen avatars, reaction tooltips, in-thread search navigation, and clickable pinned messages.',
  },
  {
    number: '02',
    icon: Mic,
    title: 'Voice Notes & Live Polls',
    description:
      'Record waveform voice messages with 1x to 2x playback speeds, and settle team or friend plans inside live interactive polls.',
  },
  {
    number: '03',
    icon: Sparkles,
    title: '24h Notes & Chat Themes',
    description:
      'Share ephemeral 24-hour status notes, assign custom member nicknames, and style every conversation with six studio color themes.',
  },
  {
    number: '04',
    icon: Users,
    title: 'Group Rooms & Media Vault',
    description:
      'Organize rooms with role-based admin controls, drag-and-drop or clipboard paste uploads, full-screen video/photo lightbox, and extracted links.',
  },
  {
    number: '05',
    icon: PhoneCall,
    title: 'HD Voice & Video Calls',
    description:
      'Peer-to-peer WebRTC calls with instant ring chimes, camera switching, mute controls, and automatic call summary logs inside your thread.',
  },
  {
    number: '06',
    icon: ShieldCheck,
    title: 'Privacy-First Identity',
    description:
      '6-digit OTP email verification, guided Google Sign-In onboarding, isolated private emails, blocking controls, and multi-device session revocation.',
  },
];

const HERO_WAVE_BARS = [24, 48, 72, 42, 86, 62, 34, 78, 92, 54, 40, 68, 80, 44, 30, 56, 70, 36];

export default function LandingPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [syncImgFailed, setSyncImgFailed] = useState(false);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const [previewThemeId, setPreviewThemeId] = useState<ChatThemeId>('signal');
  const [likedPreview, setLikedPreview] = useState(true);

  const activePreviewTheme = getChatTheme(previewThemeId);

  useEffect(() => {
    if (!infoModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [infoModal]);

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Strict 3-zone header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F4F6FA]/90 dark:bg-[#090D16]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <ChatlyLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#features"
              className="hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#experience"
              className="hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Experience
            </a>
            <a
              href="#security"
              className="hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <Link
              to="/login"
              className="hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden chat-canvas-bg">
          <div className="max-w-7xl mx-auto px-6 pt-14 pb-20 lg:pt-20 lg:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="lg:col-span-6 flex flex-col justify-center"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0D9488] dark:text-[#2DD4BF] mb-4">
                  CHATLY Signal · Messaging Studio
                </p>

                <h1
                  className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.06] mb-6"
                  style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
                >
                  Conversations built with signal, not noise.
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                  Direct threads, group rooms, waveform voice notes, live polls, 24-hour status
                  notes, custom chat themes, and HD WebRTC calls — synchronized in real time across
                  desktop and mobile.
                </p>

                <div className="flex flex-wrap items-center gap-3.5">
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-sm"
                  >
                    Get Started
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#0E1525]/80 hover:bg-white dark:hover:bg-[#131C31] text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                    aria-label="Toggle color theme"
                    className="p-3 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white/80 dark:bg-[#0E1525]/80 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-[#131C31] transition-colors cursor-pointer"
                  >
                    {resolvedTheme === 'dark' ? (
                      <Sun className="w-4 h-4" />
                    ) : (
                      <Moon className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <p className="mt-8 pt-6 border-t border-slate-200/90 dark:border-slate-800/90 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Voice Waveforms · Live Polls · 24h Status Notes · 6 Custom Themes · HD WebRTC
                </p>
              </motion.div>

              {/* Interactive CHATLY Live Preview Frame */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.08 }}
                className="lg:col-span-6"
              >
                <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-xl overflow-hidden">
                  {/* Top visual strip with hero photo */}
                  <div className="relative h-56 sm:h-64 overflow-hidden">
                    {!heroImgFailed ? (
                      <img
                        src="/src/assets/images/hero_chatly_connect_1797305371624.jpg"
                        alt="Two colleagues collaborating with CHATLY on laptop and smartphone"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#1D4ED8]/20 via-[#0D9488]/15 to-slate-900/20 flex items-center justify-center p-8">
                        <ChatlyLogo size="lg" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#090D16]/85 via-[#090D16]/25 to-transparent" />
                    <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4 text-white">
                      <div>
                        <p className="text-[11px] font-mono uppercase tracking-wider text-teal-300">
                          Product Studio · 4 online
                        </p>
                        <p className="font-display text-lg font-bold leading-tight">
                          Design & Launch Sync
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 bg-slate-950/60 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-white/10">
                        {Object.values(CHAT_THEMES).map((t) => {
                          const selected = t.id === previewThemeId;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setPreviewThemeId(t.id)}
                              title={`Preview ${t.name} theme`}
                              aria-label={`Preview ${t.name} chat theme`}
                              className="w-4 h-4 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                              style={{
                                backgroundColor: t.swatch,
                                boxShadow: selected ? '0 0 0 2px #ffffff' : undefined,
                              }}
                            >
                              {selected && <Check className="w-2.5 h-2.5 text-white" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Chat Preview Body */}
                  <div className="p-5 sm:p-6 space-y-4 chat-canvas-bg">
                    <div className="flex items-end gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#0D9488] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                        ML
                      </div>
                      <div className="max-w-[82%] rounded-2xl rounded-bl-sm bg-white dark:bg-slate-800/95 border border-slate-200/80 dark:border-slate-700/80 px-3.5 py-2.5 shadow-xs">
                        <p className="text-[11px] font-semibold text-[#0D9488] dark:text-[#2DD4BF] mb-0.5">
                          Minh Lam · Note: Shipping v2 today
                        </p>
                        <p className="text-sm text-slate-800 dark:text-slate-100">
                          Just dropped the voice walkthrough — should we lock the release slot?
                        </p>
                      </div>
                    </div>

                    {/* Outgoing voice + reaction bubble using interactive CHAT_THEMES palette */}
                    <div className="flex flex-col items-end">
                      <div
                        className={`max-w-[85%] rounded-2xl rounded-br-sm px-4 py-3 text-white shadow-sm transition-colors ${activePreviewTheme.bubbleBg}`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                            <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                          </span>
                          <div className="flex items-end gap-[3px] h-6">
                            {HERO_WAVE_BARS.map((height, idx) => (
                              <span
                                key={idx}
                                className={`w-1 rounded-full ${
                                  idx < 10 ? 'bg-white' : 'bg-white/45'
                                }`}
                                style={{ height: `${Math.round((height / 100) * 22)}px` }}
                              />
                            ))}
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-white/90 shrink-0">
                            0:18 · 1.5x
                          </span>
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLikedPreview((prev) => !prev)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs border transition-colors cursor-pointer ${
                            likedPreview
                              ? 'border-[#1D4ED8]/40 bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-300 font-semibold'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span>🔥</span>
                          <span className="font-mono tabular-nums">{likedPreview ? 3 : 2}</span>
                        </button>
                        <span className="text-[11px] text-slate-400">
                          Click swatches above or react
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section
          id="features"
          className="border-t border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] py-20"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-14">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-blue-400 mb-2">
                Core Capabilities
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-4"
                style={{ textWrap: 'balance' }}
              >
                Everything modern messaging needs, engineered for speed
              </h2>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Every thread runs on live cloud listeners, expressive media tools, and strict
                participant-scoped security rules.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.number}
                    className="group rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-[#F4F6FA] dark:bg-[#090D16] p-6 transition-colors hover:border-[#1D4ED8]/45 dark:hover:border-blue-500/40"
                  >
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {feat.number}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2">
                      {feat.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Multi-Device & Security Section */}
        <section id="experience" className="max-w-7xl mx-auto px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-sm">
                {!syncImgFailed ? (
                  <img
                    src="/src/assets/images/feature_chatly_sync_1797305370015.jpg"
                    alt="Laptop, tablet, and phone synchronized seamlessly"
                    referrerPolicy="no-referrer"
                    onError={() => setSyncImgFailed(true)}
                    className="w-full h-auto object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center">
                    <ChatlyLogo size="lg" />
                  </div>
                )}
              </div>
            </div>

            <div id="security" className="lg:col-span-6 space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0D9488] dark:text-[#2DD4BF]">
                Synchronized & Protected
              </p>
              <h2
                className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Pick up every thread seamlessly on desktop, tablet, or mobile
              </h2>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Conversations, voice notes, polls, read receipts, and active call states synchronize
                in real time. Manage active browser sessions, control who sees your online presence,
                and keep your email private behind your unique CHATLY username.
              </p>
              <div className="pt-4 grid grid-cols-3 gap-4 border-t border-slate-200/90 dark:border-slate-800">
                <div>
                  <span className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white block tabular-nums">
                    6-Digit OTP
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Hashed verification
                  </span>
                </div>
                <div>
                  <span className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white block tabular-nums">
                    WebRTC P2P
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Direct HD audio & video
                  </span>
                </div>
                <div>
                  <span className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white block tabular-nums">
                    6 Themes
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Per-chat personalization
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <ChatlyLogo size="sm" />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              · Connect. Chat. Together.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setInfoModal('about')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('terms')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('contact')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Contact
            </button>
          </div>
        </div>
      </footer>

      {infoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {infoModal === 'about' && 'About CHATLY'}
                {infoModal === 'privacy' && 'Privacy Policy'}
                {infoModal === 'terms' && 'Terms of Service'}
                {infoModal === 'contact' && 'Contact CHATLY'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-3">
              {infoModal === 'about' && (
                <p>
                  CHATLY is a real-time messaging platform designed for personal conversations,
                  organized group rooms, waveform voice notes, live polls, secure file sharing, and
                  WebRTC HD voice and video calls.
                </p>
              )}
              {infoModal === 'privacy' && (
                <p>
                  Your email address and account settings are isolated in owner-only private storage.
                  Other users can only discover your public display name, username, avatar, and bio
                  according to your privacy preferences. Passwords are never stored in the database.
                </p>
              )}
              {infoModal === 'terms' && (
                <p>
                  By creating a CHATLY account, you agree to keep your credentials secure, respect
                  group guidelines, and refrain from transmitting malicious files or unauthorized spam.
                </p>
              )}
              {infoModal === 'contact' && (
                <p>
                  For account recovery, security inquiries, or feedback, reach out via your workspace
                  administrator or email support@chatly.app.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
