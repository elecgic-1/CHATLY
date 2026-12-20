import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  Ban,
  Users,
  MessageSquare,
  Phone,
  UserPlus,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { unblockUser, updateUserProfile } from '../../services/users/userService';
import type { FriendRequestScope, PrivacyScope } from '../../types/chatly';

export default function PrivacySettingsPage() {
  const { profile, blockedUsers, friends } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  if (!profile) return null;

  const onlineScope = profile.privacyOnlineStatus || 'everyone';
  const lastSeenScope = profile.privacyLastSeen || 'everyone';
  const readReceipts = profile.privacyReadReceipts !== false;
  const allowMessagesScope = profile.privacyAllowMessages || 'everyone';
  const allowCallsScope = profile.privacyAllowCalls || 'everyone';
  const friendRequestsScope = profile.privacyFriendRequests || 'everyone';

  const updatePrivacy = async (patch: {
    privacyOnlineStatus?: PrivacyScope;
    privacyLastSeen?: PrivacyScope;
    privacyReadReceipts?: boolean;
    privacyAllowMessages?: PrivacyScope;
    privacyAllowCalls?: PrivacyScope;
    privacyFriendRequests?: FriendRequestScope;
  }) => {
    try {
      await updateUserProfile({
        uid: profile.uid,
        currentUsername: profile.username,
        ...patch,
      });
      showToast(t('privacy.saved'), 'success');
    } catch (err: unknown) {
      showToast(t('privacy.saveFailed'), 'error', (err as Error).message);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('settings.backToSettings')}
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        <div className="flex items-center justify-between gap-4 pb-2 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div className="flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-[#2563EB] dark:text-[#60A5FA]" />
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              {t('privacy.title')}
            </h1>
          </div>
          <Link
            to="/friends"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-white dark:bg-[#181816] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] transition-colors whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>
              {t('privacy.manageFriendsLink')} ({friends.length})
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-[#9A9A92]" />
          </Link>
        </div>

        {/* Friends & Communication Security */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 space-y-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
              <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
                {t('privacy.friendsSecurityTitle')}
              </h2>
            </div>
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
              {t('privacy.friendsSecurityDesc')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E4E4E0] dark:border-[#282825]">
            <div className="flex items-start gap-2.5">
              <MessageSquare className="w-4 h-4 text-[#6E6E68] dark:text-[#9A9A92] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  {t('privacy.allowMessages')}
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                  {t('privacy.allowMessagesDesc')}
                </p>
              </div>
            </div>
            <select
              value={allowMessagesScope}
              onChange={(e) =>
                updatePrivacy({ privacyAllowMessages: e.target.value as PrivacyScope })
              }
              className="rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            >
              <option value="everyone">{t('privacy.everyone')}</option>
              <option value="contacts">{t('privacy.contacts')}</option>
              <option value="nobody">{t('privacy.nobody')}</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E4E4E0] dark:border-[#282825]">
            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-[#6E6E68] dark:text-[#9A9A92] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  {t('privacy.allowCalls')}
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                  {t('privacy.allowCallsDesc')}
                </p>
              </div>
            </div>
            <select
              value={allowCallsScope}
              onChange={(e) =>
                updatePrivacy({ privacyAllowCalls: e.target.value as PrivacyScope })
              }
              className="rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            >
              <option value="everyone">{t('privacy.everyone')}</option>
              <option value="contacts">{t('privacy.contacts')}</option>
              <option value="nobody">{t('privacy.nobody')}</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E4E4E0] dark:border-[#282825]">
            <div className="flex items-start gap-2.5">
              <UserPlus className="w-4 h-4 text-[#6E6E68] dark:text-[#9A9A92] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  {t('privacy.friendRequests')}
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                  {t('privacy.friendRequestsDesc')}
                </p>
              </div>
            </div>
            <select
              value={friendRequestsScope}
              onChange={(e) =>
                updatePrivacy({ privacyFriendRequests: e.target.value as FriendRequestScope })
              }
              className="rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            >
              <option value="everyone">{t('privacy.everyone')}</option>
              <option value="nobody">{t('privacy.nobody')}</option>
            </select>
          </div>

          <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] pt-2 border-t border-[#EFEFEC] dark:border-[#232320]">
            {t('privacy.enforcedNote')}
          </p>
        </section>

        {/* Activity & Visibility */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
            {t('privacy.activityTitle')}
          </h2>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                {t('privacy.onlineStatus')}
              </p>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                {t('privacy.onlineStatusDesc')}
              </p>
            </div>
            <select
              value={onlineScope}
              onChange={(e) =>
                updatePrivacy({ privacyOnlineStatus: e.target.value as PrivacyScope })
              }
              className="rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            >
              <option value="everyone">{t('privacy.everyone')}</option>
              <option value="contacts">{t('privacy.contacts')}</option>
              <option value="nobody">{t('privacy.nobody')}</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E4E4E0] dark:border-[#282825]">
            <div>
              <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                {t('privacy.lastSeen')}
              </p>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                {t('privacy.lastSeenDesc')}
              </p>
            </div>
            <select
              value={lastSeenScope}
              onChange={(e) =>
                updatePrivacy({ privacyLastSeen: e.target.value as PrivacyScope })
              }
              className="rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            >
              <option value="everyone">{t('privacy.everyone')}</option>
              <option value="contacts">{t('privacy.contacts')}</option>
              <option value="nobody">{t('privacy.nobody')}</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#E4E4E0] dark:border-[#282825]">
            <div>
              <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                {t('privacy.readReceipts')}
              </p>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                {t('privacy.readReceiptsDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={readReceipts}
              onClick={() => updatePrivacy({ privacyReadReceipts: !readReceipts })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                readReceipts ? 'bg-[#2563EB]' : 'bg-[#D5D5CE] dark:bg-[#32322D]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  readReceipts ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Blocked Users */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6">
          <div className="flex items-center gap-2 mb-4">
            <Ban className="w-4 h-4 text-rose-500" />
            <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
              {t('privacy.blockedUsers')} ({blockedUsers.length})
            </h2>
          </div>

          {blockedUsers.length === 0 ? (
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
              {t('privacy.noBlocked')}
            </p>
          ) : (
            <div className="divide-y divide-[#E4E4E0] dark:divide-[#282825]">
              {blockedUsers.map((b) => (
                <div key={b.targetUid} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                      {b.displayName || t('privacy.userFallback')}
                    </p>
                    <p className="font-mono text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                      @{b.username || b.targetUid}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await unblockUser(profile.uid, b.targetUid);
                      showToast(t('chat.userUnblocked'), 'info');
                    }}
                    className="px-3.5 py-1.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    {t('chat.unblock')}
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
