import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  CheckCircle2,
  Copy,
  Eraser,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Monitor,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ADMIN_USERNAME,
  fetchUserDetailAdmin,
  formatBanDurationRemaining,
  type AdminUserDetail,
} from '../../services/admin/adminService';
import { formatDeletionRemaining } from '../../services/users/accountDeletionService';
import { formatShortSessionCode } from '../../services/users/userService';
import { isUserEffectivelyOnline } from '../../services/friends/friendService';
import type {
  AccountDeletionRecord,
  BannedUserRecord,
  Conversation,
  UserPublicProfile,
} from '../../types/chatly';
import type { Timestamp } from 'firebase/firestore';

function formatDateTime(ts?: Timestamp | null, isVi = false): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString(isVi ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getConversationTitle(
  conv: Conversation,
  usersMap: Record<string, UserPublicProfile>,
  unknownLabel: string
): string {
  if (conv.type === 'group') {
    return conv.groupName || 'Group';
  }
  const names = conv.participants.map((uid) => usersMap[uid]?.displayName || unknownLabel);
  return names.join(' ↔ ');
}

interface UserDetailModalProps {
  user: UserPublicProfile | null;
  banInfo?: BannedUserRecord;
  deletionInfo?: AccountDeletionRecord;
  conversations: Conversation[];
  usersMap: Record<string, UserPublicProfile>;
  busy?: boolean;
  onClose: () => void;
  onKick: (user: UserPublicProfile) => void;
  onBan: (user: UserPublicProfile) => void;
  onUnban: (user: UserPublicProfile) => void;
  onClearNote: (user: UserPublicProfile) => void;
  onDeleteAccount: (user: UserPublicProfile) => void;
  onCancelDeletion: (user: UserPublicProfile) => void;
  onInspectConversation: (conv: Conversation) => void;
  onToggleUnlimitedNameChange?: (user: UserPublicProfile, allow: boolean) => void;
}

export function UserDetailModal({
  user,
  banInfo,
  deletionInfo,
  conversations,
  usersMap,
  busy = false,
  onClose,
  onKick,
  onBan,
  onUnban,
  onClearNote,
  onDeleteAccount,
  onCancelDeletion,
  onInspectConversation,
  onToggleUnlimitedNameChange,
}: UserDetailModalProps) {
  const { t, language } = useLanguage();
  const { showToast } = useToast();
  const isVi = language === 'vi';
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetchUserDetailAdmin(user.uid)
      .then((res) => {
        if (active) setDetail(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  if (!user || typeof document === 'undefined') return null;

  const isSelfAdmin = user.usernameLowercase === ADMIN_USERNAME;
  const userConvs = conversations.filter((c) => c.participants.includes(user.uid));

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(user.uid).catch(() => {});
    showToast(t('admin.uidCopied'), 'success');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-user-detail-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#141413] shadow-2xl overflow-hidden animate-chatly-in"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#EFEFEC] dark:border-[#242421] shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar src={user.avatar} name={user.displayName} size="lg" isOnline={isUserEffectivelyOnline(user)} showPresence />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="admin-user-detail-title"
                  className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0] truncate"
                >
                  {user.displayName}
                </h2>
                {isSelfAdmin && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                    <Shield className="w-3 h-3" />
                    {t('admin.adminRoleLabel')}
                  </span>
                )}
                {!isSelfAdmin && user.allowUnlimitedNameChange && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold">
                    <ShieldCheck className="w-3 h-3" />
                    {t('admin.nameBypassBadge')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-[#6E6E68] dark:text-[#9A9A92] mt-0.5 flex-wrap">
                <span className="font-mono">@{user.username}</span>
                <span aria-hidden="true">·</span>
                <span className={isUserEffectivelyOnline(user) ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                  {isUserEffectivelyOnline(user) ? t('admin.statusOnline') : t('admin.offlineNow')}
                </span>
                {banInfo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-600 dark:text-rose-400 font-semibold">
                      BAN · {formatBanDurationRemaining(banInfo)}
                    </span>
                  </>
                )}
                {deletionInfo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      {t('admin.pendingDeleteBadge')} · {formatDeletionRemaining(deletionInfo, isVi)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* Ban Notice */}
          {banInfo && (
            <div className="rounded-xl bg-rose-500/8 border border-rose-500/25 px-4 py-3 text-xs space-y-1">
              <p className="font-semibold text-rose-700 dark:text-rose-400">
                BAN · {formatBanDurationRemaining(banInfo)}
              </p>
              <p className="text-[#454540] dark:text-[#C8C7C0] break-words">
                {t('admin.banReason', { reason: banInfo.reason })}
              </p>
              <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] font-mono">
                {formatDateTime(banInfo.bannedAt, isVi)}
              </p>
            </div>
          )}

          {/* Pending Deletion Notice */}
          {deletionInfo && (
            <div className="rounded-xl bg-amber-500/8 border border-amber-500/25 px-4 py-3 text-xs space-y-1">
              <p className="font-semibold text-amber-700 dark:text-amber-400">
                {deletionInfo.deletedBy === 'admin'
                  ? t('del.popupTitleAdmin')
                  : t('del.popupTitleSelf')}{' '}
                · {formatDeletionRemaining(deletionInfo, isVi)}
              </p>
              {deletionInfo.reason?.trim() && (
                <p className="text-[#454540] dark:text-[#C8C7C0] break-words">
                  {t('del.adminMessageLabel')}: {deletionInfo.reason}
                </p>
              )}
              <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] font-mono">
                {t('del.scheduledAtLabel')}: {formatDateTime(deletionInfo.scheduledDeleteAt, isVi)}
              </p>
            </div>
          )}

          {/* Account Info Grid */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] uppercase tracking-wider">
              {t('admin.userDetailsTitle')}
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-1 border-t border-[#EFEFEC] dark:border-[#242421]">
              <div>
                <dt className="text-[11px] text-[#85847E]">UID</dt>
                <dd className="flex items-center gap-1.5 mt-0.5">
                  <span className="font-mono text-xs text-[#141413] dark:text-[#F5F4F0] truncate">
                    {user.uid}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUid}
                    title={t('admin.copyUid')}
                    className="p-1 rounded text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] cursor-pointer shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#85847E]">{t('admin.userEmail')}</dt>
                <dd className="flex items-center gap-1.5 text-xs text-[#141413] dark:text-[#F5F4F0] mt-0.5 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-[#85847E] shrink-0" />
                  <span className="truncate">
                    {loading
                      ? '...'
                      : detail?.privateInfo?.email || t('admin.unavailable')}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#85847E]">{t('admin.userProvider')}</dt>
                <dd className="text-xs text-[#141413] dark:text-[#F5F4F0] mt-0.5">
                  {loading
                    ? '...'
                    : detail?.privateInfo?.provider === 'google.com'
                      ? 'Google'
                      : detail?.privateInfo?.provider === 'password'
                        ? 'Email & Password'
                        : t('admin.unavailable')}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#85847E]">{t('admin.userVerified')}</dt>
                <dd className="text-xs text-[#141413] dark:text-[#F5F4F0] mt-0.5">
                  {loading
                    ? '...'
                    : detail?.privateInfo
                      ? detail.privateInfo.emailVerified
                        ? t('admin.yes')
                        : t('admin.no')
                      : t('admin.unavailable')}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#85847E]">{t('admin.userCreated')}</dt>
                <dd className="text-xs font-mono text-[#141413] dark:text-[#F5F4F0] mt-0.5">
                  {formatDateTime(user.createdAt, isVi)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#85847E]">{t('admin.userLastSeen')}</dt>
                <dd className="text-xs font-mono text-[#141413] dark:text-[#F5F4F0] mt-0.5">
                  {isUserEffectivelyOnline(user) ? t('admin.statusOnline') : formatDateTime(user.lastSeen, isVi)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Bio & Status Note */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#EFEFEC] dark:border-[#242421]">
            <div>
              <h4 className="text-[11px] text-[#85847E] mb-1">{t('admin.userBio')}</h4>
              <p className="text-xs text-[#141413] dark:text-[#F5F4F0] whitespace-pre-wrap break-words">
                {user.bio?.trim() || t('admin.userNoBio')}
              </p>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <h4 className="text-[11px] text-[#85847E]">{t('admin.userNote')}</h4>
                {!isSelfAdmin && user.statusNote && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onClearNote(user)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Eraser className="w-3 h-3" />
                    {t('admin.clearText')}
                  </button>
                )}
              </div>
              <p className="text-xs text-[#141413] dark:text-[#F5F4F0] break-words">
                {user.statusNote?.trim() ? `"${user.statusNote}"` : t('admin.userNoNote')}
              </p>
            </div>
          </section>

          {/* Device Sessions */}
          {(() => {
            const activeSessions = (detail?.sessions || []).filter((sess) => !sess.revoked);
            return (
              <section className="pt-3 border-t border-[#EFEFEC] dark:border-[#242421] space-y-2">
                <div className="flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-[#85847E]" />
                  <h3 className="text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] uppercase tracking-wider">
                    {t('admin.userSessions')} ({loading ? '...' : activeSessions.length})
                  </h3>
                </div>
                {loading ? (
                  <div className="py-3 flex items-center gap-2 text-xs text-[#85847E]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  </div>
                ) : activeSessions.length === 0 ? (
                  <p className="text-xs text-[#85847E]">{t('admin.userNoSessions')}</p>
                ) : (
                  <div className="divide-y divide-[#EFEFEC] dark:divide-[#242421]">
                    {activeSessions.slice(0, 6).map((sess) => {
                      const shortCode = formatShortSessionCode(sess.sessionId);
                      return (
                        <div key={sess.sessionId} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate font-medium text-[#141413] dark:text-[#F5F4F0]">
                              {sess.deviceLabel}
                            </span>
                            {shortCode && (
                              <span className="font-mono text-[10px] text-[#85847E] shrink-0">
                                {shortCode}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#85847E]">
                            <span className="font-mono">{formatDateTime(sess.lastActiveAt, isVi)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {t('admin.userSessionActive')}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()}

          {/* Conversations */}
          <section className="pt-3 border-t border-[#EFEFEC] dark:border-[#242421] space-y-2">
            <h3 className="text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] uppercase tracking-wider">
              {t('admin.userConversations')} ({userConvs.length})
            </h3>
            {userConvs.length === 0 ? (
              <p className="text-xs text-[#85847E]">{t('admin.userNoConversations')}</p>
            ) : (
              <div className="divide-y divide-[#EFEFEC] dark:divide-[#242421]">
                {userConvs.slice(0, 10).map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onInspectConversation(conv)}
                    className="w-full py-2 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5] dark:hover:bg-[#1C1C1A] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {conv.type === 'group' ? (
                        <Users className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-[#85847E] shrink-0" />
                      )}
                      <span className="text-xs font-medium text-[#141413] dark:text-[#F5F4F0] truncate">
                        {getConversationTitle(conv, usersMap, t('admin.chatUnknownUser'))}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#85847E] shrink-0">
                      {t('admin.chatMembersCount', { count: conv.participants.length })}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        {!isSelfAdmin && (
          <div className="flex flex-wrap items-center justify-end gap-2 px-5 sm:px-6 py-3.5 border-t border-[#EFEFEC] dark:border-[#242421] bg-[#F7F7F5] dark:bg-[#0F0F0E] shrink-0">
            {onToggleUnlimitedNameChange && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onToggleUnlimitedNameChange(user, !user.allowUnlimitedNameChange)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  user.allowUnlimitedNameChange
                    ? 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                    : 'border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#1A1A18] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {user.allowUnlimitedNameChange
                  ? t('admin.revokeNameBypassBtn')
                  : t('admin.grantNameBypassBtn')}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onKick(user)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/18 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t('admin.kickBtn')}
            </button>
            {banInfo ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onUnban(user)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                UNBAN
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onBan(user)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                BAN
              </button>
            )}
            {deletionInfo ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onCancelDeletion(user)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/18 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {t('admin.cancelDeleteBtn')}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onDeleteAccount(user)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t('admin.deleteAccountBtn')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
