import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Sun,
  Moon,
  Monitor,
  Bell,
  Shield,
  LogOut,
  Laptop,
  User,
  ChevronRight,
  Download,
} from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import {
  DEFAULT_USER_SETTINGS,
  getCurrentSessionId,
  revokeAllOtherSessions,
  subscribeDeviceSessions,
  updateUserSettings,
} from '../../services/users/userService';
import { requestPushNotificationsPermission } from '../../services/notifications/notificationService';
import { logoutCurrentUser } from '../../services/auth/authService';
import { fetchPublicDesktopDownloadUrl } from '../../services/admin/adminService';
import type { DeviceSessionRecord, ThemeMode, UserSettings } from '../../types/chatly';
import { formatConversationTime } from '../../utils/validation';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { profile, privateInfo, isAdmin, refreshPrivateInfo } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<UserSettings>(
    privateInfo?.settings || DEFAULT_USER_SETTINGS
  );
  const [sessions, setSessions] = useState<DeviceSessionRecord[]>([]);
  const [revoking, setRevoking] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState('');

  const isDesktopApp =
    typeof window !== 'undefined' && Boolean(window.chatlyDesktop?.isDesktop);

  useEffect(() => {
    if (isDesktopApp) return;
    let cancelled = false;
    fetchPublicDesktopDownloadUrl().then((url) => {
      if (!cancelled && url) setDownloadUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [isDesktopApp]);

  const currentSessionId = getCurrentSessionId();

  useEffect(() => {
    if (privateInfo?.settings) {
      setSettings(privateInfo.settings);
    }
  }, [privateInfo]);

  useEffect(() => {
    if (!profile) return;
    return subscribeDeviceSessions(profile.uid, setSessions);
  }, [profile?.uid]);

  if (!profile) return null;

  const persistSettings = async (next: UserSettings) => {
    setSettings(next);
    try {
      await updateUserSettings(profile.uid, next);
      await refreshPrivateInfo();
    } catch (err: unknown) {
      showToast('Failed to save setting', 'error', (err as Error).message);
    }
  };

  const handleThemeSelect = (mode: ThemeMode) => {
    setTheme(mode);
    persistSettings({ ...settings, theme: mode });
  };

  const handlePushToggle = async () => {
    if (!settings.pushNotifications) {
      const granted = await requestPushNotificationsPermission(profile.uid);
      if (!granted) {
        showToast('Permission denied', 'error', 'Enable notifications in browser site settings.');
        return;
      }
      persistSettings({ ...settings, pushNotifications: true });
      showToast('Push notifications enabled', 'success');
    } else {
      persistSettings({ ...settings, pushNotifications: false });
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Messages
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        <div className="pb-2 border-b border-[#E4E4E0] dark:border-[#282825]">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
            Settings
          </h1>
          <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] mt-1">
            Appearance, notifications, privacy, and active devices.
          </p>
        </div>

        {/* Account & Profile Shortcuts */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] divide-y divide-[#E4E4E0] dark:divide-[#282825] overflow-hidden">
          <Link
            to="/profile"
            className="flex items-center justify-between p-5 hover:bg-[#EFEFEC]/60 dark:hover:bg-[#232320]/60 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  Account &amp; Profile
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] truncate">
                  {profile.displayName} · @{profile.username}
                  {privateInfo?.email ? ` · ${privateInfo.email}` : ''}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9A9A92] shrink-0" />
          </Link>

          <Link
            to="/settings/privacy"
            className="flex items-center justify-between p-5 hover:bg-[#EFEFEC]/60 dark:hover:bg-[#232320]/60 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#EFEFEC] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  Privacy Settings
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                  Online status, last seen, read receipts, and blocked users
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#9A9A92] shrink-0" />
          </Link>

          {!isDesktopApp && downloadUrl && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-5 hover:bg-[#EFEFEC]/60 dark:hover:bg-[#232320]/60 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                    Download Chatly Desktop
                  </p>
                  <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                    Get the desktop app installer
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9A9A92] shrink-0" />
            </a>
          )}

          {isAdmin && (
            <Link
              to="/admin"
              className="flex items-center justify-between p-5 hover:bg-[#EFEFEC]/60 dark:hover:bg-[#232320]/60 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                    Admin Panel (@elecgic)
                  </p>
                  <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                    Users, groups, storage cleanup, broadcast, and audit logs
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9A9A92] shrink-0" />
            </Link>
          )}
        </section>

        {/* Appearance */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6">
          <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0] mb-4">
            Appearance
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleThemeSelect(opt.id)}
                  className={`flex flex-col items-center justify-center gap-2 p-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/[0.08] text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Notifications */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-1">
            <Bell className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
              Notifications
            </h2>
          </div>

          {[
            {
              key: 'messageNotifications' as const,
              label: 'Message Notifications',
              desc: 'Show alerts for incoming direct messages',
            },
            {
              key: 'groupNotifications' as const,
              label: 'Group Notifications',
              desc: 'Receive alerts for group chats and member additions',
            },
            {
              key: 'soundEnabled' as const,
              label: 'Notification Sound',
              desc: 'Play subtle Chatly chimes when messages or calls arrive',
            },
          ].map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">{row.label}</p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">{row.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings[row.key]}
                onClick={() => persistSettings({ ...settings, [row.key]: !settings[row.key] })}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                  settings[row.key] ? 'bg-[#2563EB]' : 'bg-[#D5D5CE] dark:bg-[#32322D]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    settings[row.key] ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#E4E4E0] dark:border-[#282825]">
            <div>
              <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">
                Push Notifications
              </p>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                Receive browser push notifications while away
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.pushNotifications}
              onClick={handlePushToggle}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                settings.pushNotifications ? 'bg-[#2563EB]' : 'bg-[#D5D5CE] dark:bg-[#32322D]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.pushNotifications ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Security & Sessions */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
                Security &amp; Active Sessions
              </h2>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                Manage signed-in browsers and devices
              </p>
            </div>
            <button
              type="button"
              disabled={revoking}
              onClick={async () => {
                setRevoking(true);
                try {
                  await revokeAllOtherSessions(profile.uid);
                  showToast('Other sessions revoked', 'success');
                } finally {
                  setRevoking(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-rose-300/70 dark:border-rose-900/70 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {revoking ? 'Revoking...' : 'Logout All Other Devices'}
            </button>
          </div>

          <div className="space-y-2">
            {sessions.map((sess) => {
              const isCurrent = sess.sessionId === currentSessionId;
              return (
                <div
                  key={sess.sessionId}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#0C0C0B]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Laptop className="w-4 h-4 text-[#6E6E68] dark:text-[#9A9A92] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                        {sess.deviceLabel}
                        {isCurrent ? ' (This device)' : ''}
                      </p>
                      <p className="font-mono text-[11px] text-[#6E6E68] dark:text-[#9A9A92] tabular-nums">
                        {sess.revoked
                          ? 'Signed out'
                          : `Active ${formatConversationTime(sess.lastActiveAt)}`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#E4E4E0] dark:border-[#282825] flex justify-end">
            <button
              type="button"
              onClick={async () => {
                await logoutCurrentUser();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
