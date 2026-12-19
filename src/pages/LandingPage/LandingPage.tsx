import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Play, Check, Sun, Moon, X } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useTheme } from '../../contexts/ThemeContext';
import { CHAT_THEMES, getChatTheme } from '../../utils/validation';
import type { ChatThemeId } from '../../types/chatly';

type InfoModalType = 'about' | 'privacy' | 'terms' | 'contact' | null;

const HERO_WAVE_BARS = [24, 48, 72, 42, 86, 62, 34, 78, 92, 54, 40, 68, 80, 44, 30, 56, 70, 36];

const CAPABILITIES = [
  {
    index: '01',
    title: 'Real-time conversations',
    body: 'Direct threads and organized group rooms with instant read avatars, replies, edits, pinning, and inline search.',
    span: 'lg:col-span-7',
    tone: 'surface',
  },
  {
    index: '02',
    title: 'Voice notes & live polls',
    body: 'Record waveform voice messages with playback speed controls and decide together with live multi-option polls.',
    span: 'lg:col-span-5',
    tone: 'sunken',
  },
  {
    index: '03',
    title: 'HD voice & video calls',
    body: 'Peer-to-peer WebRTC calling that rings across every screen with automatic mic/camera fallback and in-thread call logs.',
    span: 'lg:col-span-5',
    tone: 'sunken',
  },
  {
    index: '04',
    title: 'Personal identity & control',
    body: 'Unique @username discovery, 24-hour status notes, custom per-chat palettes, avatar cropping, and multi-device session revocation.',
    span: 'lg:col-span-7',
    tone: 'surface',
  },
];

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
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5]/92 dark:bg-[#111110]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <ChatlyLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#575652] dark:text-[#B4B3AC]">
            <a href="#features" className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#preview" className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0">
              Experience
            </a>
            <a href="#privacy" className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0">
              Privacy
            </a>
            <Link to="/login" className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0">
              Sign In
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to="/register"
              className="px-4 py-2 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] hover:bg-[#E5482E] dark:hover:bg-[#F06047] text-white dark:text-[#141413] dark:hover:text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split Section */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-5 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#E5482E] dark:text-[#F06047] mb-5">
                  Personal &amp; group messaging
                </p>

                <h1
                  className="font-display font-bold tracking-[-0.03em] text-[#141413] dark:text-[#F5F4F0] leading-[1.04] mb-6"
                  style={{ fontSize: 'clamp(2.4rem, 4.5vw, 4rem)', textWrap: 'balance' }}
                >
                  A calmer place for real conversation.
                </h1>

                <p className="text-base text-[#575652] dark:text-[#B4B3AC] leading-relaxed max-w-md mb-8">
                  Built for speed without the clutter. Send direct messages, run group threads,
                  share waveform voice notes, launch polls, and hop into HD voice or video calls.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#E5482E] hover:bg-[#CF3920] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Create Account
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] hover:bg-[#EFEFEC] dark:hover:bg-[#222220] text-[#141413] dark:text-[#F5F4F0] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                    aria-label="Toggle color theme"
                    className="p-3 rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] text-[#575652] dark:text-[#B4B3AC] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
                  >
                    {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-[#E4E4E0] dark:border-[#282825] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#85847E] dark:text-[#7F7E77]">
                <span>Voice waveforms</span>
                <span aria-hidden="true">·</span>
                <span>Live polls</span>
                <span aria-hidden="true">·</span>
                <span>24h notes</span>
                <span aria-hidden="true">·</span>
                <span>HD WebRTC calls</span>
              </div>
            </motion.div>

            {/* Right Dominant Visual */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.06 }}
              className="lg:col-span-7 flex"
            >
              <div className="relative w-full min-h-[340px] lg:min-h-[460px] rounded-2xl overflow-hidden bg-[#EFEFEC] dark:bg-[#181816] border border-[#E4E4E0] dark:border-[#282825]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_chatly_editorial_1797639880974.jpg"
                    alt="Two people messaging and collaborating in a sunlit studio"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-12 paper-grid-bg">
                    <ChatlyLogo size="lg" />
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </section>

        {/* Interactive Thread Preview Section */}
        <section
          id="preview"
          className="border-y border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] py-20"
        >
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#E5482E] dark:text-[#F06047]">
                Make it yours
              </p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F5F4F0] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Every thread carries its own tone and palette.
              </h2>
              <p className="text-sm sm:text-base text-[#575652] dark:text-[#B4B3AC] leading-relaxed">
                Switch between six refined conversation themes, customize quick reaction emojis,
                pin important updates, and listen to voice notes at your own pace.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                {Object.values(CHAT_THEMES).map((t) => {
                  const selected = t.id === previewThemeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreviewThemeId(t.id)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#141413] dark:border-[#F5F4F0] bg-[#EFEFEC] dark:bg-[#282825] text-[#141413] dark:text-[#F5F4F0]'
                          : 'border-[#E4E4E0] dark:border-[#282825] text-[#575652] dark:text-[#B4B3AC] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: t.swatch }}
                      >
                        {selected && <Check className="w-2 h-2 text-white" />}
                      </span>
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] overflow-hidden chat-canvas-bg p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-[#E4E4E0] dark:border-[#282825]">
                  <div>
                    <p className="font-display font-semibold text-base text-[#141413] dark:text-[#F5F4F0]">
                      Design &amp; Launch Sync
                    </p>
                    <p className="text-xs text-[#85847E] dark:text-[#7F7E77] font-mono tabular-nums">
                      4 members · active now
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#85847E] dark:text-[#7F7E77]">
                    {activePreviewTheme.name}
                  </span>
                </div>

                <div className="flex items-end gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#141413] dark:bg-[#282825] text-white text-xs font-display font-semibold flex items-center justify-center shrink-0">
                    ML
                  </div>
                  <div className="max-w-[78%] rounded-2xl rounded-bl-sm bg-white dark:bg-[#181816] border border-[#E4E4E0] dark:border-[#282825] px-4 py-3">
                    <p className="text-xs font-medium text-[#85847E] dark:text-[#7F7E77] mb-1">
                      Minh Lam · 14:12
                    </p>
                    <p className="text-sm text-[#141413] dark:text-[#F5F4F0] leading-relaxed">
                      Uploaded the updated layouts and dropped a short voice note below. Ready to lock?
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end">
                  <div
                    className={`max-w-[85%] rounded-2xl rounded-br-sm px-4 py-3 text-white transition-colors ${activePreviewTheme.bubbleBg}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      </span>
                      <div className="flex items-end gap-[3px] h-6">
                        {HERO_WAVE_BARS.map((height, idx) => (
                          <span
                            key={idx}
                            className={`w-[3px] rounded-full ${idx < 10 ? 'bg-white' : 'bg-white/40'}`}
                            style={{ height: `${Math.round((height / 100) * 22)}px` }}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-white/90 shrink-0">
                        0:18 · 1.5x
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLikedPreview((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                        likedPreview
                          ? 'border-[#E5482E]/40 bg-[#E5482E]/10 text-[#E5482E] dark:text-[#F06047] font-semibold'
                          : 'border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] text-[#575652] dark:text-[#B4B3AC]'
                      }`}
                    >
                      <span>👍</span>
                      <span className="font-mono tabular-nums">{likedPreview ? 3 : 2}</span>
                    </button>
                    <span className="text-[11px] text-[#85847E] dark:text-[#7F7E77]">
                      14:13 · Seen
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Capabilities Bento */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-20">
          <div className="max-w-xl mb-12">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#E5482E] dark:text-[#F06047] mb-3">
              Core capabilities
            </p>
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F5F4F0]"
              style={{ textWrap: 'balance' }}
            >
              Everything needed for everyday messaging.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.index}
                className={`${cap.span} rounded-2xl border border-[#E4E4E0] dark:border-[#282825] p-8 flex flex-col justify-between min-h-[210px] ${
                  cap.tone === 'surface'
                    ? 'bg-white dark:bg-[#181816]'
                    : 'bg-[#EFEFEC] dark:bg-[#151513]'
                }`}
              >
                <span className="font-mono text-xs text-[#85847E] dark:text-[#7F7E77] tabular-nums">
                  {cap.index}
                </span>
                <div className="mt-8">
                  <h3 className="font-display text-xl font-bold tracking-tight text-[#141413] dark:text-[#F5F4F0] mb-2">
                    {cap.title}
                  </h3>
                  <p className="text-sm text-[#575652] dark:text-[#B4B3AC] leading-relaxed max-w-lg">
                    {cap.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy & Multi-device Section */}
        <section
          id="privacy"
          className="border-t border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] py-20"
        >
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-[#E4E4E0] dark:border-[#282825] bg-[#EFEFEC] dark:bg-[#111110]">
                {!syncImgFailed ? (
                  <img
                    src="/src/assets/images/feature_chatly_sync_1797305370015.jpg"
                    alt="Laptop, tablet, and phone synchronized seamlessly"
                    referrerPolicy="no-referrer"
                    onError={() => setSyncImgFailed(true)}
                    className="w-full h-auto object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] flex items-center justify-center paper-grid-bg">
                    <ChatlyLogo size="lg" />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#E5482E] dark:text-[#F06047]">
                Privacy &amp; sync
              </p>
              <h2
                className="font-display text-3xl font-bold tracking-[-0.02em] text-[#141413] dark:text-[#F5F4F0]"
                style={{ textWrap: 'balance' }}
              >
                Your email stays private behind your @username.
              </h2>
              <p className="text-sm sm:text-base text-[#575652] dark:text-[#B4B3AC] leading-relaxed">
                Sign in with verified 6-digit email OTP or Google Sign-In with a custom password.
                Control online presence, last-seen visibility, read receipts, blocked accounts, and
                active device sessions from one calm dashboard.
              </p>
              <div className="pt-6 border-t border-[#E4E4E0] dark:border-[#282825] grid grid-cols-3 gap-6">
                <div>
                  <p className="font-display font-bold text-xl text-[#141413] dark:text-[#F5F4F0] tabular-nums">
                    6-Digit OTP
                  </p>
                  <p className="text-xs text-[#85847E] dark:text-[#7F7E77] mt-1">
                    Email verification
                  </p>
                </div>
                <div>
                  <p className="font-display font-bold text-xl text-[#141413] dark:text-[#F5F4F0]">
                    WebRTC
                  </p>
                  <p className="text-xs text-[#85847E] dark:text-[#7F7E77] mt-1">
                    Direct HD calls
                  </p>
                </div>
                <div>
                  <p className="font-display font-bold text-xl text-[#141413] dark:text-[#F5F4F0] tabular-nums">
                    6 Themes
                  </p>
                  <p className="text-xs text-[#85847E] dark:text-[#7F7E77] mt-1">
                    Per-chat palettes
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#111110] py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <ChatlyLogo size="sm" />
            <span className="text-xs text-[#85847E] dark:text-[#7F7E77]">
              Connect. Chat. Together.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-[#575652] dark:text-[#B4B3AC]">
            <button type="button" onClick={() => setInfoModal('about')} className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer">
              About
            </button>
            <button type="button" onClick={() => setInfoModal('privacy')} className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer">
              Privacy
            </button>
            <button type="button" onClick={() => setInfoModal('terms')} className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer">
              Terms
            </button>
            <button type="button" onClick={() => setInfoModal('contact')} className="hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer">
              Contact
            </button>
          </div>
        </div>
      </footer>

      {infoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 shadow-2xl animate-chatly-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-[#141413] dark:text-[#F5F4F0]">
                {infoModal === 'about' && 'About CHATLY'}
                {infoModal === 'privacy' && 'Privacy Policy'}
                {infoModal === 'terms' && 'Terms of Service'}
                {infoModal === 'contact' && 'Contact CHATLY'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-[#575652] dark:text-[#B4B3AC] leading-relaxed">
              {infoModal === 'about' && (
                <p>
                  CHATLY is a real-time messaging studio built for calm, direct conversations,
                  organized group rooms, waveform voice notes, live polls, secure file sharing, and
                  WebRTC HD voice and video calls.
                </p>
              )}
              {infoModal === 'privacy' && (
                <p>
                  Your email address and account settings stay isolated in owner-only private
                  storage. Other users can only discover your public display name, username, avatar,
                  and bio according to your privacy settings.
                </p>
              )}
              {infoModal === 'terms' && (
                <p>
                  By creating a CHATLY account, you agree to keep your credentials secure, respect
                  group guidelines, and refrain from transmitting malicious files or spam.
                </p>
              )}
              {infoModal === 'contact' && (
                <p>
                  For account recovery, security inquiries, or feedback, contact your workspace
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
