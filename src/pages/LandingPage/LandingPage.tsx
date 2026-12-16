import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  MessageSquare,
  ShieldCheck,
  Users,
  Image as ImageIcon,
  PhoneCall,
  Lock,
  ArrowRight,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useTheme } from '../../contexts/ThemeContext';

type InfoModalType = 'about' | 'privacy' | 'terms' | 'contact' | null;

const FEATURES = [
  {
    number: '01',
    icon: MessageSquare,
    title: 'Real-time Messaging',
    description:
      'Instant message delivery with live typing indicators, read receipts, message replies, reactions, editing, and pinning synchronized across every device.',
  },
  {
    number: '02',
    icon: Lock,
    title: 'Private Conversations',
    description:
      'One-to-one direct threads scoped strictly to participants with isolated private account metadata, user blocking, and granular privacy controls.',
  },
  {
    number: '03',
    icon: Users,
    title: 'Group Chats',
    description:
      'Create team or friend rooms with custom names and avatars, role-based admin controls, member management, and real-time group read state.',
  },
  {
    number: '04',
    icon: ImageIcon,
    title: 'Media Sharing',
    description:
      'Send compressed photos, videos, PDFs, spreadsheets, and documents with live upload progress, cancellation, and full-screen lightbox viewing.',
  },
  {
    number: '05',
    icon: PhoneCall,
    title: 'Voice & Video Calls',
    description:
      'Peer-to-peer WebRTC voice and HD video calls with incoming call rings, camera switching, mute controls, and STUN/TURN traversal.',
  },
  {
    number: '06',
    icon: ShieldCheck,
    title: 'Secure Authentication',
    description:
      'Verified email OTP onboarding, Google Sign-In, case-insensitive username login, and session revocation across active devices.',
  },
];

export default function LandingPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [syncImgFailed, setSyncImgFailed] = useState(false);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F8FAFC]/90 dark:bg-[#0F172A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <ChatlyLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#features"
              className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#sync"
              className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Multi-Device
            </a>
            <a
              href="#security"
              className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <Link
              to="/login"
              className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 pt-14 pb-20 lg:pt-20 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-sm font-semibold text-[#2563EB] dark:text-blue-400 tracking-wide mb-4">
                Connect. Chat. Together.
              </p>
              <h1
                className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08] mb-6"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', textWrap: 'balance' }}
              >
                Your conversations, closer than ever.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                CHATLY brings direct messages, group workspaces, rich media sharing, and crystal-clear
                voice and video calls into one fast, privacy-first messaging platform synchronized across
                desktop and mobile.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </Link>
                <button
                  type="button"
                  onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                  aria-label="Toggle color theme"
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-6 flex"
            >
              <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm min-h-[320px]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_chatly_connect_1797305371624.jpg"
                    alt="Two colleagues collaborating with CHATLY on laptop and smartphone"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[340px] bg-gradient-to-br from-[#2563EB]/10 via-[#6366F1]/10 to-[#8B5CF6]/10 flex items-center justify-center p-8">
                    <ChatlyLogo size="lg" />
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 text-white">
                  <div className="max-w-md space-y-2">
                    <div className="inline-block rounded-2xl rounded-bl-sm bg-white/95 text-slate-900 px-4 py-2.5 text-sm shadow-sm">
                      Are we ready for the design review call?
                    </div>
                    <div className="flex justify-end">
                      <div className="inline-block rounded-2xl rounded-br-sm bg-[#2563EB] text-white px-4 py-2.5 text-sm shadow-sm">
                        Just uploaded the deck — joining video now.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features Section */}
        <section
          id="features"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-20"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-14">
              <p className="text-sm font-semibold text-[#6366F1] dark:text-indigo-400 mb-2">
                Core Capabilities
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-4"
                style={{ textWrap: 'balance' }}
              >
                Built for focused, everyday communication
              </h2>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Every workflow is backed by real-time cloud listeners, verified user identities, and
                strict access rules.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.number}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 p-6 transition-colors hover:border-[#2563EB]/40"
                  >
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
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
        <section id="sync" className="max-w-7xl mx-auto px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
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
              <p className="text-sm font-semibold text-[#8B5CF6] dark:text-violet-400">
                Synchronized & Protected
              </p>
              <h2
                className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Pick up every thread seamlessly on desktop, tablet, or mobile
              </h2>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Your conversations, attachments, read receipts, and active call states synchronize in
                real time. Manage active device sessions, control who sees your online status, and
                keep your email address private behind your unique CHATLY username.
              </p>
              <div className="pt-2 flex flex-wrap gap-6 text-sm text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <span className="font-display font-bold text-2xl text-slate-900 dark:text-white block tabular-nums">
                    6-Digit OTP
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Hashed server verification
                  </span>
                </div>
                <div>
                  <span className="font-display font-bold text-2xl text-slate-900 dark:text-white block tabular-nums">
                    WebRTC
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Direct voice & video signaling
                  </span>
                </div>
                <div>
                  <span className="font-display font-bold text-2xl text-slate-900 dark:text-white block tabular-nums">
                    Light & Dark
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Adaptive workspace themes
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-10">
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
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('terms')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('contact')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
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
        >
          <div className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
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
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-3">
              {infoModal === 'about' && (
                <p>
                  CHATLY is a real-time messaging platform designed for fast personal conversations,
                  organized group rooms, secure file sharing, and WebRTC voice and video calls.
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
