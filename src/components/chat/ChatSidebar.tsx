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
  const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState<SidebarTab>('all');

  const getConversationMeta = (conv: Conversation) => {
    if (conv.type === 'group') {
      return {
        title: conv.groupName || 'Group Chat',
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
      title: nickname || partner?.displayName || 'CHATLY User',
      avatar: partner?.avatar,
      isOnline,
      showPresence: true,
    };
  };

  // Active contacts & contacts with active 24h Notes for the top ribbon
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

  const totalUnreadCount = useMemo(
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
      <aside className="hidden lg:flex flex-col items-center justify-between w-[74px] shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E1525] py-4">
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand threads"
            aria-label="Expand threads"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNewMessage()}
            title="New Message"
            aria-label="New Message"
            className="p-2.5 rounded-xl bg-[#1D4ED8] text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
          </button>
          <div className="w-8 h-px bg-slate-200 dark:bg-slate-800 my-1" />
          <div className="flex flex-col items-center gap-2 overflow-y-auto max-h-[68vh] w-full px-2">
            {conversations.slice(0, 14).map((conv) => {
              const meta = getConversationMeta(conv);
              const unread = unreadMap[conv.id] || 0;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  title={meta.title}
                  className={`relative p-1 rounded-full transition-colors cursor-pointer ${
                    activeConversationId === conv.id
                      ? 'ring-2 ring-[#1D4ED8]'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Avatar
                    src={meta.avatar}
                    name={meta.title}
                    size="md"
                    isOnline={meta.isOnline}
                    showPresence={meta.showPresence}
                    isGroup={conv.type === 'group'}
                  />
                  {unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#1D4ED8] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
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
    <aside className="flex flex-col w-full lg:w-[320px] xl:w-[348px] shrink-0 h-full border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E1525]">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/chat" className="lg:hidden shrink-0">
              <ChatlyLogo size="sm" />
            </Link>
            <h1 className="hidden lg:block font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Messages
            </h1>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onOpenNewMessage()}
              title="Find People / New Message"
              aria-label="Find People / New Message"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#1D4ED8] dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              <SquarePen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenCreateGroup}
              title="Create Group"
              aria-label="Create Group"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0D9488] dark:hover:text-teal-400 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden lg:inline-flex p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700/80 bg-[#F4F6FA] dark:bg-[#090D16] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>

        {/* Segmented Filter Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4F6FA] dark:bg-[#090D16]">
          {(['all', 'unread', 'groups'] as SidebarTab[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                tab === item
                  ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item}
              {item === 'unread' && totalUnreadCount > 0 && (
                <span className="ml-1 text-[11px] font-mono tabular-nums text-[#1D4ED8] dark:text-blue-400">
                  {totalUnreadCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* 24h Status Notes & Active Now Strip */}
      <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-start gap-3 overflow-x-auto pb-1">
          {/* Your Note bubble */}
          <button
            type="button"
            onClick={onOpenStatusNote}
            className="flex flex-col items-center w-16 shrink-0 group cursor-pointer"
          >
            <div className="relative pt-2">
              {myHasActiveNote ? (
                <div className="mb-1 max-w-[64px] truncate rounded-lg border border-[#0D9488]/30 bg-[#0D9488]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#0F766E] dark:text-teal-300">
                  {currentUser.statusNote}
                </div>
              ) : (
                <div className="mb-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090D16] px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                  + Note
                </div>
              )}
              <div className="relative inline-block">
                <Avatar
                  src={currentUser.avatar}
                  name={currentUser.displayName}
                  size="md"
                  hasNote={myHasActiveNote}
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0D9488] text-white flex items-center justify-center border-2 border-white dark:border-[#0E1525]">
                  <Plus className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>
            <span className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate w-full text-center">
              Your note
            </span>
          </button>

          {/* Online or Noted Contacts */}
          {activeOrNotedContacts.map((person) => {
            const hasNote = isStatusNoteActive(person);
            const showOnline = person.privacyOnlineStatus !== 'nobody' && person.isOnline;
            return (
              <button
                key={person.uid}
                type="button"
                onClick={() => onStartDirectWithUser(person)}
                title={hasNote ? `${person.displayName}: "${person.statusNote}"` : `Chat with ${person.displayName}`}
                className="flex flex-col items-center w-16 shrink-0 group cursor-pointer"
              >
                <div className="pt-2 flex flex-col items-center">
                  {hasNote ? (
                    <div className="mb-1 max-w-[64px] truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090D16] px-1.5 py-0.5 text-[10px] text-slate-700 dark:text-slate-200">
                      {person.statusNote}
                    </div>
                  ) : (
                    <div className="h-[22px] mb-1" aria-hidden="true" />
                  )}
                  <Avatar
                    src={person.avatar}
                    name={person.displayName}
                    size="md"
                    isOnline={showOnline}
                    showPresence
                    hasNote={hasNote}
                  />
                </div>
                <span className="mt-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center group-hover:text-[#1D4ED8] dark:group-hover:text-blue-400">
                  {person.displayName.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredConversations.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-semibold font-display text-slate-800 dark:text-slate-200 mb-1">
              {searchQuery ? 'No matching chats' : 'No conversations yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Search for people by username or display name to start chatting.
            </p>
            <button
              type="button"
              onClick={() => onOpenNewMessage(searchQuery.trim() || undefined)}
              className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {searchQuery.trim() ? `Find people matching "${searchQuery.trim()}"` : 'Find People'}
            </button>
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
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <Avatar
                  src={meta.avatar}
                  name={meta.title}
                  size="md"
                  isOnline={meta.isOnline}
                  showPresence={meta.showPresence}
                  isGroup={conv.type === 'group'}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span
                      className={`text-sm truncate ${
                        unread > 0
                          ? 'font-bold text-slate-900 dark:text-white'
                          : 'font-semibold text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {meta.title}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                      {timeLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs truncate ${
                        unread > 0
                          ? 'font-medium text-slate-800 dark:text-slate-200'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {conv.lastMessageSenderId === currentUser.uid ? 'You: ' : ''}
                      {conv.lastMessageText || 'Start a conversation'}
                    </p>
                    {unread > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#1D4ED8] text-white text-[11px] font-mono font-bold flex items-center justify-center tabular-nums shrink-0">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}

        {filteredConversations.length > 0 && searchQuery.trim() && (
          <div className="pt-2 px-1">
            <button
              type="button"
              onClick={() => onOpenNewMessage(searchQuery.trim())}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Find people matching &ldquo;{searchQuery.trim()}&rdquo;
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
