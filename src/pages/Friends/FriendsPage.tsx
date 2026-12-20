import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  UserPlus,
  Users,
  MessageSquare,
  Phone,
  Video,
  Check,
  X,
  UserMinus,
  Shield,
  Search,
  Clock,
  Inbox,
  Send,
  Lock,
} from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { Avatar } from '../../components/common/Avatar';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { UserSearchPanel } from '../../components/chat/UserSearchModal';
import { useAuth } from '../../contexts/AuthContext';
import { useCall } from '../../contexts/CallContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { getOrCreateDirectConversation } from '../../services/conversations/conversationService';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  canSeePresence,
  declineFriendRequest,
  evaluateInteractionPermission,
  removeFriend,
} from '../../services/friends/friendService';
import { getUserPublicProfile } from '../../services/users/userService';
import { formatConversationTime } from '../../utils/validation';
import type { FriendRecord, FriendRequestRecord, UserPublicProfile } from '../../types/chatly';

type FriendsTab = 'friends' | 'requests' | 'sent' | 'find';

export default function FriendsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, friends, friendIds, friendRequests, blockedUsers } = useAuth();
  const { startCall } = useCall();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const initialTab = ((): FriendsTab => {
    const raw = searchParams.get('tab');
    if (raw === 'requests' || raw === 'sent' || raw === 'find') return raw;
    return 'friends';
  })();

  const [tab, setTab] = useState<FriendsTab>(initialTab);
  const [filterText, setFilterText] = useState('');
  const [profilesMap, setProfilesMap] = useState<Record<string, UserPublicProfile>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unfriendTarget, setUnfriendTarget] = useState<FriendRecord | null>(null);

  useEffect(() => {
    const raw = searchParams.get('tab');
    if (raw === 'friends' || raw === 'requests' || raw === 'sent' || raw === 'find') {
      setTab(raw);
    }
  }, [searchParams]);

  const switchTab = (next: FriendsTab) => {
    setTab(next);
    setSearchParams(next === 'friends' ? {} : { tab: next }, { replace: true });
  };

  // Fetch live profiles for friends to reflect online status and privacy changes
  useEffect(() => {
    if (!profile || friends.length === 0) return;
    let cancelled = false;
    Promise.all(friends.map((f) => getUserPublicProfile(f.uid).catch(() => null))).then((docs) => {
      if (cancelled) return;
      const map: Record<string, UserPublicProfile> = {};
      for (const doc of docs) {
        if (doc) map[doc.uid] = doc;
      }
      setProfilesMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, friends.map((f) => f.uid).join(',')]);

  const incomingRequests = useMemo(
    () =>
      profile
        ? friendRequests.filter((r) => r.status === 'pending' && r.toUid === profile.uid)
        : [],
    [friendRequests, profile?.uid]
  );

  const outgoingRequests = useMemo(
    () =>
      profile
        ? friendRequests.filter((r) => r.status === 'pending' && r.fromUid === profile.uid)
        : [],
    [friendRequests, profile?.uid]
  );

  const filteredFriends = useMemo(() => {
    const q = filterText.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return friends;
    return friends.filter((f) => {
      const live = profilesMap[f.uid];
      const name = (live?.displayName || f.displayName || '').toLowerCase();
      const uname = (live?.username || f.username || '').toLowerCase();
      return name.includes(q) || uname.includes(q);
    });
  }, [friends, filterText, profilesMap]);

  if (!profile) return null;

  const isBlockedByMe = (targetUid: string) =>
    blockedUsers.some((b) => b.targetUid === targetUid);

  const handleOpenMessage = async (target: Pick<UserPublicProfile, 'uid' | 'displayName' | 'username' | 'privacyAllowMessages'>) => {
    const live = profilesMap[target.uid] || target;
    const perm = evaluateInteractionPermission({
      action: 'message',
      targetProfile: live,
      isFriend: friendIds.has(target.uid),
      isBlockedByMe: isBlockedByMe(target.uid),
    });
    if (!perm.allowed) {
      showToast(
        t('friends.messagesRestrictedBtn'),
        'error',
        perm.reason === 'blocked'
          ? t('friends.messageBlocked')
          : perm.reason === 'nobody'
            ? t('friends.messageNobody', { name: live.displayName })
            : t('friends.messageFriendsOnly', { name: live.displayName })
      );
      return;
    }

    setBusyId(`msg_${target.uid}`);
    try {
      const convId = await getOrCreateDirectConversation(profile.uid, target.uid);
      navigate(`/chat/${convId}`);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || '';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        showToast(
          t('friends.messagesRestrictedBtn'),
          'error',
          t('friends.messageFriendsOnly', { name: live.displayName })
        );
      } else {
        showToast(t('chat.couldNotOpen'), 'error', msg);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleStartCall = async (friend: FriendRecord, callType: 'voice' | 'video') => {
    const live = profilesMap[friend.uid];
    const targetName = live?.displayName || friend.displayName;
    const perm = evaluateInteractionPermission({
      action: 'call',
      targetProfile: live,
      isFriend: friendIds.has(friend.uid),
      isBlockedByMe: isBlockedByMe(friend.uid),
    });
    if (!perm.allowed) {
      showToast(
        t('friends.callsDisabledBtn'),
        'error',
        perm.reason === 'blocked'
          ? t('friends.callBlocked')
          : perm.reason === 'nobody'
            ? t('friends.callNobody', { name: targetName })
            : t('friends.callFriendsOnly', { name: targetName })
      );
      return;
    }

    setBusyId(`call_${friend.uid}_${callType}`);
    try {
      const convId = await getOrCreateDirectConversation(profile.uid, friend.uid);
      startCall({
        conversationId: convId,
        calleeId: friend.uid,
        calleeName: targetName,
        calleeAvatar: live?.avatar || friend.avatar,
        participantIds: [profile.uid, friend.uid],
        callType,
      });
    } catch (err: unknown) {
      showToast(t('friends.callsDisabledBtn'), 'error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (req: FriendRequestRecord) => {
    setBusyId(`acc_${req.id}`);
    try {
      await acceptFriendRequest(req, profile.uid);
      showToast(t('friends.acceptedToast', { name: req.fromDisplayName }), 'success');
    } catch (err: unknown) {
      showToast(t('friends.actionFailed'), 'error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (req: FriendRequestRecord) => {
    setBusyId(`dec_${req.id}`);
    try {
      await declineFriendRequest(req.id);
      showToast(t('friends.declinedToast'), 'info');
    } catch (err: unknown) {
      showToast(t('friends.actionFailed'), 'error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (req: FriendRequestRecord) => {
    setBusyId(`can_${req.id}`);
    try {
      await cancelFriendRequest(req.id);
      showToast(t('friends.cancelledToast'), 'info');
    } catch (err: unknown) {
      showToast(t('friends.actionFailed'), 'error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmUnfriend = async () => {
    if (!unfriendTarget) return;
    setBusyId(`rm_${unfriendTarget.uid}`);
    try {
      await removeFriend(profile.uid, unfriendTarget.uid);
      showToast(t('friends.unfriendedToast', { name: unfriendTarget.displayName }), 'info');
      setUnfriendTarget(null);
    } catch (err: unknown) {
      showToast(t('friends.actionFailed'), 'error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('common.backToMessages')}
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/settings/privacy"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] transition-colors whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              <span className="hidden sm:inline">{t('friends.managePrivacy')}</span>
            </Link>
            <ChatlyLogo size="sm" />
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div>
            <div className="flex items-center gap-2.5">
              <Users className="w-6 h-6 text-[#2563EB] dark:text-[#60A5FA]" />
              <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
                {t('friends.title')}
              </h1>
            </div>
            <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] mt-1">
              {t('friends.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => switchTab('find')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {t('friends.findPeopleBtn')}
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#ECECE8] dark:bg-[#181816] border border-[#E4E4E0] dark:border-[#242421] overflow-x-auto">
          {(
            [
              { id: 'friends', label: t('friends.tabFriends'), count: friends.length, icon: Users },
              {
                id: 'requests',
                label: t('friends.tabRequests'),
                count: incomingRequests.length,
                highlight: incomingRequests.length > 0,
                icon: Inbox,
              },
              { id: 'sent', label: t('friends.tabSent'), count: outgoingRequests.length, icon: Send },
              { id: 'find', label: t('friends.tabFind'), count: null, icon: UserPlus },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`flex-1 min-w-[96px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                    : 'text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.count !== null && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                      'highlight' in item && item.highlight
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#E4E4E0] dark:bg-[#2C2C28] text-[#575652] dark:text-[#C5C4BC]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Friends List Tab */}
        {tab === 'friends' && (
          <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] overflow-hidden">
            {friends.length > 0 && (
              <div className="p-4 border-b border-[#EFEFEC] dark:border-[#232320]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#9A9A92] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder={t('friends.filterPlaceholder')}
                    className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] pl-10 pr-4 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>
            )}

            {friends.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EFEFEC] dark:bg-[#232320] flex items-center justify-center text-[#6E6E68] dark:text-[#9A9A92]">
                  <Users className="w-6 h-6" />
                </div>
                <p className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  {t('friends.emptyFriendsTitle')}
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] max-w-sm mx-auto">
                  {t('friends.emptyFriendsDesc')}
                </p>
                <button
                  type="button"
                  onClick={() => switchTab('find')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {t('friends.findPeopleBtn')}
                </button>
              </div>
            ) : filteredFriends.length === 0 ? (
              <p className="py-10 px-6 text-center text-sm text-[#6E6E68] dark:text-[#9A9A92]">
                {t('friends.noFilterMatch', { query: filterText.trim() })}
              </p>
            ) : (
              <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                {filteredFriends.map((friend) => {
                  const live = profilesMap[friend.uid];
                  const displayName = live?.displayName || friend.displayName;
                  const username = live?.username || friend.username;
                  const avatar = live?.avatar || friend.avatar;
                  const isOnline = canSeePresence(live, true);
                  const callPerm = evaluateInteractionPermission({
                    action: 'call',
                    targetProfile: live,
                    isFriend: true,
                    isBlockedByMe: isBlockedByMe(friend.uid),
                  });
                  const msgPerm = evaluateInteractionPermission({
                    action: 'message',
                    targetProfile: live,
                    isFriend: true,
                    isBlockedByMe: isBlockedByMe(friend.uid),
                  });

                  return (
                    <div
                      key={friend.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFAF8] dark:hover:bg-[#1D1D1A] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={avatar}
                          name={displayName}
                          size="md"
                          isOnline={isOnline}
                          showPresence
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                              {displayName}
                            </p>
                            {isOnline && (
                              <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                {t('friends.online')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] truncate">
                            @{username}
                            {friend.createdAt
                              ? ` · ${t('friends.since', { date: formatConversationTime(friend.createdAt) })}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === `msg_${friend.uid}`}
                          onClick={() =>
                            handleOpenMessage(
                              live || {
                                uid: friend.uid,
                                displayName,
                                username,
                              }
                            )
                          }
                          title={msgPerm.allowed ? t('modal.messageBtn') : t('friends.messagesRestrictedBtn')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            msgPerm.allowed
                              ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                              : 'bg-[#EFEFEC] dark:bg-[#232320] text-[#85847E] dark:text-[#7E7D76]'
                          }`}
                        >
                          {msgPerm.allowed ? (
                            <MessageSquare className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>{t('modal.messageBtn')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `call_${friend.uid}_voice`}
                          onClick={() => handleStartCall(friend, 'voice')}
                          title={callPerm.allowed ? t('friends.voiceCall') : t('friends.callsDisabledBtn')}
                          aria-label={t('friends.voiceCall')}
                          className={`p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] transition-colors cursor-pointer ${
                            callPerm.allowed
                              ? 'text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320]'
                              : 'text-[#9A9A92] opacity-60'
                          }`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `call_${friend.uid}_video`}
                          onClick={() => handleStartCall(friend, 'video')}
                          title={callPerm.allowed ? t('friends.videoCall') : t('friends.callsDisabledBtn')}
                          aria-label={t('friends.videoCall')}
                          className={`p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] transition-colors cursor-pointer ${
                            callPerm.allowed
                              ? 'text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320]'
                              : 'text-[#9A9A92] opacity-60'
                          }`}
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setUnfriendTarget(friend)}
                          title={t('friends.unfriend')}
                          aria-label={t('friends.unfriend')}
                          className="p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Incoming Requests Tab */}
        {tab === 'requests' && (
          <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] overflow-hidden">
            {incomingRequests.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <Inbox className="w-7 h-7 mx-auto text-[#9A9A92]" />
                <p className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  {t('friends.emptyRequestsTitle')}
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] max-w-sm mx-auto">
                  {t('friends.emptyRequestsDesc')}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.fromAvatar} name={req.fromDisplayName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                          {req.fromDisplayName}
                        </p>
                        <p className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] truncate">
                          @{req.fromUsername} · {formatConversationTime(req.updatedAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === `acc_${req.id}`}
                        onClick={() => handleAccept(req)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {t('friends.accept')}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `dec_${req.id}`}
                        onClick={() => handleDecline(req)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer disabled:opacity-60"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t('friends.decline')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Sent Requests Tab */}
        {tab === 'sent' && (
          <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] overflow-hidden">
            {outgoingRequests.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <Clock className="w-7 h-7 mx-auto text-[#9A9A92]" />
                <p className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
                  {t('friends.emptySentTitle')}
                </p>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] max-w-sm mx-auto">
                  {t('friends.emptySentDesc')}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.toAvatar} name={req.toDisplayName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                          {req.toDisplayName}
                        </p>
                        <p className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] truncate">
                          @{req.toUsername} ·{' '}
                          {t('friends.sentAgo', { date: formatConversationTime(req.createdAt) })}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === `can_${req.id}`}
                      onClick={() => handleCancel(req)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" />
                      {t('friends.cancelRequest')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Find People Tab */}
        {tab === 'find' && (
          <UserSearchPanel
            currentUid={profile.uid}
            embedded
            onStartChat={handleOpenMessage}
          />
        )}
      </main>

      <ConfirmModal
        open={Boolean(unfriendTarget)}
        title={t('friends.unfriendTitle')}
        description={t('friends.unfriendDesc', { name: unfriendTarget?.displayName || '' })}
        confirmLabel={t('friends.unfriend')}
        danger
        loading={Boolean(unfriendTarget && busyId === `rm_${unfriendTarget.uid}`)}
        onConfirm={handleConfirmUnfriend}
        onCancel={() => setUnfriendTarget(null)}
      />
    </div>
  );
}
