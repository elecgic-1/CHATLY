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
import type { DeviceSessionRecord, ThemeMode, UserSettings } from '../../types/chatly';
import { formatConversationTime } from '../../utils/validation';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { profile, privateInfo, refreshPrivateInfo } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<UserSettings>(
    privateInfo?.settings || DEFAULT_USER_SETTINGS
  );
  const [sessions, setSessions] = useState<DeviceSessionRecord[]>([]);
  const [revoking, setRevoking] = useState(false);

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
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Messages
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Settings
        </h1>

        {/* Account & Profile Shortcuts */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] divide-y divide-slate-100 dark:divide-slate-800">
          <Link
            to="/profile"
            className="flex items-center justify-between p-5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Account & Profile
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {profile.displayName} · @{profile.username} · {privateInfo?.email}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>

          <Link
            to="/settings/privacy"
            className="flex items-center justify-between p-5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#0D9488]/10 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Privacy Settings
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Online status, last seen, read receipts, and blocked users
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>
        </section>

        {/* Appearance */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
            Appearance
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { id: 'light', label: 'Light Mode', icon: Sun },
                { id: 'dark', label: 'Dark Mode', icon: Moon },
                { id: 'system', label: 'System Theme', icon: Monitor },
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
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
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
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 space-y-4">
          <div className="flex items-center gap-2.5 mb-2">
            <Bell className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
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
              desc: 'Play subtle CHATLY chimes when messages or calls arrive',
            },
          ].map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">{row.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{row.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings[row.key]}
                onClick={() => persistSettings({ ...settings, [row.key]: !settings[row.key] })}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  settings[row.key] ? 'bg-[#1D4ED8]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    settings[row.key] ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Push Notifications
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Receive browser push notifications while away
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.pushNotifications}
              onClick={handlePushToggle}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                settings.pushNotifications ? 'bg-[#1D4ED8]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.pushNotifications ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Security & Sessions */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Security & Active Sessions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
              className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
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
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-[#F4F6FA] dark:bg-[#090D16]"
                >
                  <div className="flex items-center gap-3">
                    <Laptop className="w-4 h-4 text-slate-500" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {sess.deviceLabel}
                        {isCurrent ? ' (This device)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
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

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={async () => {
                await logoutCurrentUser();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer"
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
