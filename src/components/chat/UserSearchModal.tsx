import { useEffect, useState } from 'react';
import {
  Search,
  MessageSquare,
  X,
  Loader2,
  UserSearch,
  AlertCircle,
  UserPlus,
  UserCheck,
  Clock,
  Check,
  Lock,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { isStatusNoteActive, searchUsers } from '../../services/users/userService';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  canSeePresence,
  evaluateInteractionPermission,
  getFriendRelationStatus,
  sendFriendRequest,
} from '../../services/friends/friendService';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import type { UserPublicProfile } from '../../types/chatly';

interface UserSearchPanelProps {
  currentUid: string;
  initialQuery?: string;
  onStartChat: (user: UserPublicProfile) => Promise<void>;
  onClose?: () => void;
  embedded?: boolean;
}

export function UserSearchPanel({
  currentUid,
  initialQuery = '',
  onStartChat,
  onClose,
  embedded = false,
}: UserSearchPanelProps) {
  const { profile, friendIds, friendRequests, blockedUsers } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [queryText, setQueryText] = useState(initialQuery);
  const [results, setResults] = useState<UserPublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState('');
  const [startingUid, setStartingUid] = useState<string | null>(null);
  const [friendBusyUid, setFriendBusyUid] = useState<string | null>(null);

  useEffect(() => {
    setQueryText(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!onClose || embedded) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, embedded]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSearchError('');
    const timer = window.setTimeout(async () => {
      try {
        const users = await searchUsers(queryText, currentUid);
        if (!cancelled) {
          setResults(users);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setResults([]);
          const rawMsg = (err as Error)?.message || t('modal.dirError');
          let displayMsg = rawMsg;
          if (rawMsg.startsWith('{')) {
            try {
              const parsed = JSON.parse(rawMsg) as { error?: string };
              displayMsg = parsed.error || t('modal.dirError');
            } catch {
              displayMsg = t('modal.dirError');
            }
          }
          setSearchError(displayMsg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [queryText, currentUid]);

  const handleMessageClick = async (user: UserPublicProfile) => {
    const isBlockedByMe = blockedUsers.some((b) => b.targetUid === user.uid);
    const perm = evaluateInteractionPermission({
      action: 'message',
      targetProfile: user,
      isFriend: friendIds.has(user.uid),
      isBlockedByMe,
    });
    if (!perm.allowed) {
      showToast(
        t('friends.messagesRestrictedBtn'),
        'error',
        perm.reason === 'blocked'
          ? t('friends.messageBlocked')
          : perm.reason === 'nobody'
            ? t('friends.messageNobody', { name: user.displayName })
            : t('friends.messageFriendsOnly', { name: user.displayName })
      );
      return;
    }

    setStartingUid(user.uid);
    try {
      await onStartChat(user);
    } finally {
      setStartingUid(null);
    }
  };

  const handleAddFriend = async (user: UserPublicProfile) => {
    if (!profile) return;
    setFriendBusyUid(user.uid);
    try {
      await sendFriendRequest({ fromUser: profile, toUser: user });
      showToast(t('friends.requestSentToast', { name: user.displayName }), 'success');
    } catch (err: unknown) {
      const msg = (err as Error)?.message || '';
      if (msg === 'FRIEND_REQUESTS_DISABLED') {
        showToast(
          t('friends.requestsDisabled'),
          'error',
          t('friends.requestsDisabledDesc', { name: user.displayName })
        );
      } else if (msg === 'FRIEND_REQUEST_BLOCKED') {
        showToast(t('friends.actionFailed'), 'error', t('friends.requestBlockedDesc'));
      } else {
        showToast(t('friends.actionFailed'), 'error', msg);
      }
    } finally {
      setFriendBusyUid(null);
    }
  };

  const trimmedQuery = queryText.trim();

  const content = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E4E4E0] dark:border-[#282825]">
        <div className="flex items-center gap-2.5">
          <UserSearch className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
          <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0]">
            {t('modal.findPeople')}
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('modal.closeUserSearch')}
            className="p-1.5 rounded-lg text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-4 border-b border-[#E4E4E0] dark:border-[#282825]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#9A9A92] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('modal.searchPlaceholder')}
            className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] pl-10 pr-9 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              aria-label={t('modal.clearSearch')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
          {trimmedQuery
            ? t('modal.showingMatching', { count: results.length })
            : t('modal.searchHint')}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1 max-h-[420px]">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#6E6E68] dark:text-[#9A9A92]">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t('modal.searchingDir')}
          </div>
        ) : searchError ? (
          <div className="m-2 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{searchError}</span>
          </div>
        ) : results.length === 0 ? (
          <div className="py-10 px-4 text-center text-sm text-[#6E6E68] dark:text-[#9A9A92]">
            {trimmedQuery
              ? t('modal.noMatchingUsers', { query: trimmedQuery })
              : t('modal.noOtherUsers')}
          </div>
        ) : (
          results.map((user) => {
            const isFriend = friendIds.has(user.uid);
            const isBlockedByMe = blockedUsers.some((b) => b.targetUid === user.uid);
            const showOnline = canSeePresence(user, isFriend);
            const relation = getFriendRelationStatus({
              targetUid: user.uid,
              currentUid,
              friendIds,
              friendRequests,
            });
            const msgPerm = evaluateInteractionPermission({
              action: 'message',
              targetProfile: user,
              isFriend,
              isBlockedByMe,
            });
            const friendReqPerm = evaluateInteractionPermission({
              action: 'friend_request',
              targetProfile: user,
              isFriend,
              isBlockedByMe,
            });

            return (
              <div
                key={user.uid}
                className="flex items-center justify-between gap-2.5 p-3 rounded-xl hover:bg-[#F7F7F5] dark:hover:bg-[#232320] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={user.avatar}
                    name={user.displayName}
                    size="md"
                    isOnline={showOnline}
                    showPresence
                    hasNote={isStatusNoteActive(user)}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                        {user.displayName}
                      </p>
                      {isFriend && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold shrink-0">
                          <UserCheck className="w-2.5 h-2.5" />
                          {t('friends.friendsBadge')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] truncate">
                      @{user.username}
                      {user.bio ? ` · ${user.bio}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {relation.status === 'none' && friendReqPerm.allowed && (
                    <button
                      type="button"
                      disabled={friendBusyUid === user.uid}
                      onClick={() => handleAddFriend(user)}
                      title={t('friends.addFriend')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-white dark:bg-[#141413] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('friends.addFriend')}</span>
                    </button>
                  )}
                  {relation.status === 'none' && !friendReqPerm.allowed && !isBlockedByMe && (
                    <span
                      title={t('friends.requestsDisabledDesc', { name: user.displayName })}
                      className="inline-flex items-center gap-1 px-2 py-2 rounded-xl bg-[#EFEFEC] dark:bg-[#232320] text-[#85847E] text-[11px] font-medium"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                  )}
                  {relation.status === 'outgoing' && relation.request && (
                    <button
                      type="button"
                      disabled={friendBusyUid === user.uid}
                      onClick={async () => {
                        setFriendBusyUid(user.uid);
                        try {
                          await cancelFriendRequest(relation.request!.id);
                          showToast(t('friends.cancelledToast'), 'info');
                        } catch (err: unknown) {
                          showToast(t('friends.actionFailed'), 'error', (err as Error).message);
                        } finally {
                          setFriendBusyUid(null);
                        }
                      }}
                      title={t('friends.cancelRequest')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:text-rose-600 text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('friends.pendingBadge')}</span>
                    </button>
                  )}
                  {relation.status === 'incoming' && relation.request && (
                    <button
                      type="button"
                      disabled={friendBusyUid === user.uid}
                      onClick={async () => {
                        setFriendBusyUid(user.uid);
                        try {
                          await acceptFriendRequest(relation.request!, currentUid);
                          showToast(t('friends.acceptedToast', { name: user.displayName }), 'success');
                        } catch (err: unknown) {
                          showToast(t('friends.actionFailed'), 'error', (err as Error).message);
                        } finally {
                          setFriendBusyUid(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('friends.accept')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleMessageClick(user)}
                    disabled={startingUid === user.uid}
                    title={msgPerm.allowed ? t('modal.messageBtn') : t('friends.messagesRestrictedBtn')}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-opacity shrink-0 disabled:opacity-60 cursor-pointer ${
                      msgPerm.allowed
                        ? 'bg-[#2563EB] dark:bg-[#3B82F6] hover:opacity-90 text-white'
                        : 'bg-[#EFEFEC] dark:bg-[#232320] text-[#85847E]'
                    }`}
                  >
                    {msgPerm.allowed ? (
                      <MessageSquare className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {startingUid === user.uid ? t('modal.opening') : t('modal.messageBtn')}
                    </span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#181816] overflow-hidden">
        {content}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0C0B]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#181816] shadow-2xl overflow-hidden animate-chatly-in"
        onClick={(e) => e.stopPropagation()}
      >
        {content}
      </div>
    </div>
  );
}
