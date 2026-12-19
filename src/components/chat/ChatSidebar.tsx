import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  SquarePen,
  Users,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { ChatlyLogo } from '../common/ChatlyLogo';
import { Avatar } from '../common/Avatar';
import { formatConversationTime } from '../../utils/validation';
import { isStatusNoteActive } from '../../services/users/userService';
import { useLanguage } from '../../contexts/LanguageContext';
import type { Conversation, UserPublicProfile } from '../../types/chatly';

export type SidebarTab = 'all' | 'unread' | 'groups';

interface ChatSidebarProps {
  currentUser: UserPublicProfile;
  conversations: Conversation[];
  profilesMap: Record<string, UserPublicProfile>;
  unreadMap: Record<string, number>;
  activeConversationId: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectConversation: (conversationId: string) => void;
  onOpenNewMessage: (initialQuery?: string) => void;
  onOpenCreateGroup: () => void;
  onOpenStatusNote: () => void;
  onStartDirectWithUser: (user: UserPublicProfile) => void;
}

export function ChatSidebar({
  currentUser,
  conversations,
  profilesMap,
  unreadMap,
  activeConversationId,
  collapsed,
  onToggleCollapse,
  onSelectConversation,
  onOpenNewMessage,
  onOpenCreateGroup,
  onOpenStatusNote,
  onStartDirectWithUser,
}: ChatSidebarProps) {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState<SidebarTab>('all');

  const getConversationMeta = (conv: Conversation) => {
    if (conv.type === 'group') {
      return {
        title: conv.groupName || t('chat.groupChat'),
        avatar: conv.groupAvatar,
        isOnline: false,
        showPresence: false,
      };
    }
    const partnerUid = conv.participants.find((id) => id !== currentUser.uid);
    const partner = partnerUid ? profilesMap[partnerUid] : undefined;
    const nickname = partnerUid ? conv.nicknames?.[partnerUid] : undefined;
    const isOnline = Boolean(partner && partner.privacyOnlineStatus !== 'nobody' && partner.isOnline);
    return {
      title: nickname || partner?.displayName || t('chat.chatlyUser'),
      avatar: partner?.avatar,
      isOnline,
      showPresence: true,
    };
  };

  const activeOrNotedContacts = useMemo(() => {
    const list = Object.values(profilesMap).filter((u) => {
      if (u.uid === currentUser.uid) return false;
      const showOnline = u.privacyOnlineStatus !== 'nobody' && u.isOnline;
      const hasNote = isStatusNoteActive(u);
      return showOnline || hasNote;
    });
    return list
      .sort((a, b) => {
        const aNote = isStatusNoteActive(a) ? 1 : 0;
        const bNote = isStatusNoteActive(b) ? 1 : 0;
        if (bNote !== aNote) return bNote - aNote;
        return (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0);
      })
      .slice(0, 12);
  }, [profilesMap, currentUser.uid]);

  const totalUnreadThreads = useMemo(
    () => Object.values(unreadMap).reduce((sum, n) => sum + (n > 0 ? 1 : 0), 0),
    [unreadMap]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      const unread = unreadMap[conv.id] || 0;
      if (tab === 'unread' && unread === 0) return false;
      if (tab === 'groups' && conv.type !== 'group') return false;

      if (!q) return true;
      const meta = getConversationMeta(conv);
      const preview = (conv.lastMessageText || '').toLowerCase();
      return meta.title.toLowerCase().includes(q) || preview.includes(q);
    });
  }, [conversations, searchQuery, tab, unreadMap, profilesMap, currentUser.uid]);

  const myHasActiveNote = isStatusNoteActive(currentUser);

  if (collapsed) {
    return (
      <aside className="hidden lg:flex flex-col items-center justify-between w-[68px] shrink-0 h-full rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.03)] py-3">
        <div className="flex flex-col items-center gap-2.5 w-full">
          <button
            type="button"
            onClick={onToggleCollapse}
            title={t('sidebar.expand')}
            aria-label={t('sidebar.expand')}
            className="p-2 rounded-xl text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNewMessage()}
            title={t('modal.newMessage')}
            aria-label={t('modal.newMessage')}
            className="p-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
          </button>
          <div className="w-7 h-px bg-[#E4E4E0] dark:bg-[#282825] my-0.5" />
          <div className="flex flex-col items-center gap-2 overflow-y-auto max-h-[68vh] w-full px-2">
            {conversations.slice(0, 14).map((conv) => {
              const meta = getConversationMeta(conv);
              const unread = unreadMap[conv.id] || 0;
              const isActive = activeConversationId === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  title={meta.title}
                  className={`relative p-0.5 rounded-full transition-all cursor-pointer ${
                    isActive
                      ? 'ring-2 ring-[#2563EB] dark:ring-[#60A5FA]'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <Avatar
                    src={meta.avatar}
                    name={meta.title}
                    size="sm"
                    isOnline={meta.isOnline}
                    showPresence={meta.showPresence}
                    isGroup={conv.type === 'group'}
                  />
                  {unread > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#2563EB] text-white text-[9px] font-mono font-semibold flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-[#141413]">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex flex-col w-full lg:w-[304px] xl:w-[324px] shrink-0 h-full lg:rounded-2xl lg:border lg:border-[#DFDFDA] dark:lg:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] lg:shadow-[0_1px_2px_rgba(20,20,19,0.03)] overflow-hidden">
      {/* Top Inbox Header */}
      <div className="px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top))] lg:pt-3.5 pb-3 shrink-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/chat" className="lg:hidden shrink-0">
              <ChatlyLogo size="sm" />
            </Link>
            <h1 className="hidden lg:flex items-baseline gap-2 font-display text-lg font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              {t('nav.inbox')}
              <span className="font-mono text-[11px] font-normal text-[#9A9A92] tabular-nums">
                {conversations.length}
              </span>
            </h1>
          </div>
          <Link
            to="/profile"
            title={currentUser.displayName}
            aria-label={t('sidebar.openProfile')}
            className="lg:hidden shrink-0 rounded-full"
          >
            <Avatar
              src={currentUser.avatar}
              name={currentUser.displayName}
              size="xs"
              isOnline={currentUser.isOnline}
              showPresence
            />
          </Link>
          <button
            type="button"
            onClick={onToggleCollapse}
            title={t('sidebar.collapse')}
            aria-label={t('sidebar.collapse')}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#9A9A92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('sidebar.filterPlaceholder')}
            className="w-full rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] pl-8.5 pr-3 py-2 text-xs text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/35 transition-shadow"
          />
        </div>

        {/* Segmented Control Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B]">
          {(['all', 'unread', 'groups'] as SidebarTab[]).map((item) => {
            const active = tab === item;
            const label =
              item === 'all'
                ? t('sidebar.tabAll')
                : item === 'unread'
                  ? t('sidebar.tabUnread')
                  : t('sidebar.tabGroups');
            return (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-[0_1px_2px_rgba(20,20,19,0.06)]'
                    : 'text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                }`}
              >
                <span>{label}</span>
                {item === 'unread' && totalUnreadThreads > 0 && (
                  <span className="font-mono text-[10px] text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                    {totalUnreadThreads}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal 24h Notes Story Strip */}
      <div className="px-2 pb-3 pt-0.5 border-b border-[#EFEFEC] dark:border-[#232320] shrink-0">
        <div className="flex items-start gap-2.5 overflow-x-auto pt-1.5 pb-1 px-1.5">
          <button
            type="button"
            onClick={onOpenStatusNote}
            className="flex flex-col items-center w-[58px] shrink-0 group cursor-pointer"
          >
            <div className="relative">
              <Avatar
                src={currentUser.avatar}
                name={currentUser.displayName}
                size="md"
                hasNote={myHasActiveNote}
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-md bg-[#2563EB] text-white flex items-center justify-center ring-2 ring-[#FFFFFF] dark:ring-[#141413]">
                <Plus className="w-2.5 h-2.5" />
              </span>
            </div>
            <span className="mt-1.5 text-[10px] font-medium text-[#6E6E68] dark:text-[#9A9A92] truncate w-full text-center">
              {myHasActiveNote ? currentUser.statusNote : t('sidebar.note')}
            </span>
          </button>

          {activeOrNotedContacts.map((person) => {
            const hasNote = isStatusNoteActive(person);
            const showOnline = person.privacyOnlineStatus !== 'nobody' && person.isOnline;
            return (
              <button
                key={person.uid}
                type="button"
                onClick={() => onStartDirectWithUser(person)}
                title={
                  hasNote
                    ? `${person.displayName}: "${person.statusNote}"`
                    : t('sidebar.chatWith', { name: person.displayName })
                }
                className="flex flex-col items-center w-[58px] shrink-0 group cursor-pointer"
              >
                <Avatar
                  src={person.avatar}
                  name={person.displayName}
                  size="md"
                  isOnline={showOnline}
                  showPresence
                  hasNote={hasNote}
                />
                <span className="mt-1.5 text-[10px] font-medium text-[#141413] dark:text-[#D5D4CE] truncate w-full text-center group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors">
                  {hasNote ? person.statusNote : person.displayName.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {filteredConversations.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-semibold font-display text-[#141413] dark:text-[#F5F4F0] mb-1">
              {searchQuery ? t('sidebar.noMatching') : t('sidebar.inboxQuiet')}
            </p>
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mb-4 max-w-[210px] mx-auto leading-relaxed">
              {t('sidebar.quietDesc')}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onOpenNewMessage(searchQuery.trim())}
                className="px-4 py-2 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] text-[#F7F7F5] dark:text-[#111110] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t('sidebar.findQuery', { query: searchQuery.trim() })}
              </button>
            )}
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const meta = getConversationMeta(conv);
            const unread = unreadMap[conv.id] || 0;
            const isActive = activeConversationId === conv.id;
            const timeLabel = formatConversationTime(conv.lastMessageAt || conv.updatedAt);

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={`relative w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#F4F4F1] dark:bg-[#232320] ring-1 ring-[#E4E4E0] dark:ring-[#32322D]'
                    : 'hover:bg-[#F7F7F5] dark:hover:bg-[#1B1B19]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="w-1 h-6 rounded-full bg-[#2563EB] dark:bg-[#3B82F6] absolute left-1 top-1/2 -translate-y-1/2"
                  />
                )}
                <div className={isActive ? 'pl-1.5' : ''}>
                  <Avatar
                    src={meta.avatar}
                    name={meta.title}
                    size="sm"
                    isOnline={meta.isOnline}
                    showPresence={meta.showPresence}
                    isGroup={conv.type === 'group'}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span
                      className={`text-[13.5px] truncate ${
                        unread > 0 || isActive
                          ? 'font-semibold text-[#141413] dark:text-[#F5F4F0]'
                          : 'font-medium text-[#141413] dark:text-[#F5F4F0]'
                      }`}
                    >
                      {meta.title}
                    </span>
                    <span
                      className={`text-[10.5px] font-mono tabular-nums shrink-0 ${
                        unread > 0
                          ? 'text-[#2563EB] dark:text-[#60A5FA] font-medium'
                          : 'text-[#9A9A92]'
                      }`}
                    >
                      {timeLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs truncate ${
                        unread > 0
                          ? 'font-medium text-[#141413] dark:text-[#E5E4DE]'
                          : 'text-[#6E6E68] dark:text-[#9A9A92]'
                      }`}
                    >
                      {conv.lastMessageSenderId === currentUser.uid ? t('sidebar.youPrefix') : ''}
                      {conv.lastMessageText || t('sidebar.startConversation')}
                    </p>
                    {unread > 0 && (
                      <span className="min-w-4.5 h-4.5 px-1.5 rounded-full bg-[#2563EB] dark:bg-[#3B82F6] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums shrink-0">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Quick-Compose Footer */}
      <div className="p-2.5 border-t border-[#EFEFEC] dark:border-[#232320] grid grid-cols-2 gap-2 shrink-0 bg-[#FAFAF8] dark:bg-[#111110]">
        <button
          type="button"
          onClick={() => onOpenNewMessage()}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] hover:bg-[#2563EB] dark:hover:bg-[#3B82F6] text-white dark:text-[#141413] dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <SquarePen className="w-3.5 h-3.5" />
          {t('sidebar.newChat')}
        </button>
        <button
          type="button"
          onClick={onOpenCreateGroup}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#181816] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Users className="w-3.5 h-3.5" />
          {t('sidebar.newGroup')}
        </button>
      </div>
    </aside>
  );
}
