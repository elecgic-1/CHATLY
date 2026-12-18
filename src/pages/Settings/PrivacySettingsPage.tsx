import { Link } from 'react-router-dom';
import { ArrowLeft, Shield, Ban } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { unblockUser, updateUserProfile } from '../../services/users/userService';
import type { PrivacyScope } from '../../types/chatly';

export default function PrivacySettingsPage() {
  const { profile, blockedUsers } = useAuth();
  const { showToast } = useToast();

  if (!profile) return null;

  const onlineScope = profile.privacyOnlineStatus || 'everyone';
  const lastSeenScope = profile.privacyLastSeen || 'everyone';
  const readReceipts = profile.privacyReadReceipts !== false;

  const updatePrivacy = async (patch: {
    privacyOnlineStatus?: PrivacyScope;
    privacyLastSeen?: PrivacyScope;
    privacyReadReceipts?: boolean;
  }) => {
    try {
      await updateUserProfile({
        uid: profile.uid,
        currentUsername: profile.username,
        ...patch,
      });
      showToast('Privacy setting updated', 'success');
    } catch (err: unknown) {
      showToast('Could not save privacy setting', 'error', (err as Error).message);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525]">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Settings
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        <div className="flex items-center gap-2.5">
          <Shield className="w-6 h-6 text-[#0D9488] dark:text-[#2DD4BF]" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Privacy Settings
          </h1>
        </div>

        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Online Status</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose who can see when you are actively online
              </p>
            </div>
            <select
              value={onlineScope}
              onChange={(e) =>
                updatePrivacy({ privacyOnlineStatus: e.target.value as PrivacyScope })
              }
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="everyone">Everyone</option>
              <option value="contacts">Contacts</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Last Seen</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Control visibility of your last active timestamp
              </p>
            </div>
            <select
              value={lastSeenScope}
              onChange={(e) =>
                updatePrivacy({ privacyLastSeen: e.target.value as PrivacyScope })
              }
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="everyone">Everyone</option>
              <option value="contacts">Contacts</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Read Receipts</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Let others see when you have read their messages
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={readReceipts}
              onClick={() => updatePrivacy({ privacyReadReceipts: !readReceipts })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                readReceipts ? 'bg-[#1D4ED8]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  readReceipts ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Blocked Users */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-6">
          <div className="flex items-center gap-2 mb-4">
            <Ban className="w-4 h-4 text-rose-500" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Blocked Users ({blockedUsers.length})
            </h2>
          </div>

          {blockedUsers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You have not blocked any users.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {blockedUsers.map((b) => (
                <div key={b.targetUid} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {b.displayName || 'User'}
                    </p>
                    <p className="text-xs text-slate-500">@{b.username || b.targetUid}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await unblockUser(profile.uid, b.targetUid);
                      showToast('User unblocked', 'info');
                    }}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
