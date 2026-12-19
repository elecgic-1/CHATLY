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
      title: nickname || partner?.displayName || 'Chatly User',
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
      <aside className="hidden lg:flex flex-col items-center justify-between w-[72px] shrink-0 border-r border-[#E4E4E0] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#181816] py-4">
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand threads"
            aria-label="Expand threads"
            className="p-2.5 rounded-xl text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNewMessage()}
            title="New Message"
            aria-label="New Message"
            className="p-2.5 rounded-xl bg-[#E5482E] dark:bg-[#F06047] text-white hover:opacity-90 transition-opacity cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
          </button>
          <div className="w-8 h-px bg-[#E4E4E0] dark:bg-[#282825] my-1" />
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
                      ? 'ring-2 ring-[#E5482E] dark:ring-[#F06047]'
                      : 'hover:bg-[#EFEFEC] dark:hover:bg-[#232320]'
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
                    <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#E5482E] dark:bg-[#F06047] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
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
    <aside className="flex flex-col w-full lg:w-[320px] xl:w-[348px] shrink-0 h-full border-r border-[#E4E4E0] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#181816]">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-[#E4E4E0] dark:border-[#282825]">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/chat" className="lg:hidden shrink-0">
              <ChatlyLogo size="sm" />
            </Link>
            <h1 className="hidden lg:block font-display text-xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              Messages
            </h1>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenNewMessage()}
              title="Find People / New Message"
              aria-label="Find People / New Message"
              className="p-2 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
            >
              <SquarePen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenCreateGroup}
              title="Create Group"
              aria-label="Create Group"
              className="p-2 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden lg:inline-flex p-2 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-[#9A9A92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] pl-9 pr-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#E5482E] dark:focus:border-[#F06047] transition-colors"
          />
        </div>

        {/* Underline Filter Tabs */}
        <div className="flex items-center gap-5 border-b border-transparent -mb-3">
          {(['all', 'unread', 'groups'] as SidebarTab[]).map((item) => {
            const active = tab === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`relative pb-2.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#141413] dark:text-[#F5F4F0]'
                    : 'text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                }`}
              >
                <span>{item}</span>
                {item === 'unread' && totalUnreadCount > 0 && (
                  <span className="ml-1.5 text-[11px] font-mono tabular-nums text-[#E5482E] dark:text-[#F06047]">
                    {totalUnreadCount}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#E5482E] dark:bg-[#F06047]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 24h Status Notes & Active Now Strip */}
      <div className="px-3 py-3 border-b border-[#E4E4E0] dark:border-[#282825]">
        <div className="flex items-start gap-3 overflow-x-auto pb-0.5">
          {/* Your Note */}
          <button
            type="button"
            onClick={onOpenStatusNote}
            className="flex flex-col items-center w-16 shrink-0 group cursor-pointer"
          >
            <div className="relative flex flex-col items-center">
              <div
                className={`mb-1.5 max-w-[64px] truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                  myHasActiveNote
                    ? 'border-[#E5482E]/35 bg-[#E5482E]/8 text-[#C83720] dark:text-[#F68875]'
                    : 'border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] text-[#6E6E68] dark:text-[#9A9A92]'
                }`}
              >
                {myHasActiveNote ? currentUser.statusNote : '+ Note'}
              </div>
              <div className="relative inline-block">
                <Avatar
                  src={currentUser.avatar}
                  name={currentUser.displayName}
                  size="md"
                  hasNote={myHasActiveNote}
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#E5482E] dark:bg-[#F06047] text-white flex items-center justify-center ring-2 ring-[#FFFFFF] dark:ring-[#181816]">
                  <Plus className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>
            <span className="mt-1.5 text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92] truncate w-full text-center">
              Your note
            </span>
          </button>

          {/* Active or Noted Contacts */}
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
                    : `Chat with ${person.displayName}`
                }
                className="flex flex-col items-center w-16 shrink-0 group cursor-pointer"
              >
                <div className="flex flex-col items-center">
                  {hasNote ? (
                    <div className="mb-1.5 max-w-[64px] truncate rounded-md border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-1.5 py-0.5 text-[10px] text-[#141413] dark:text-[#E5E4DE]">
                      {person.statusNote}
                    </div>
                  ) : (
                    <div className="h-[23px] mb-1.5" aria-hidden="true" />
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
                <span className="mt-1.5 text-[11px] font-medium text-[#141413] dark:text-[#D5D4CE] truncate w-full text-center group-hover:text-[#E5482E] dark:group-hover:text-[#F06047] transition-colors">
                  {person.displayName.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {filteredConversations.length === 0 ? (
          <div className="py-14 px-4 text-center">
            <p className="text-sm font-semibold font-display text-[#141413] dark:text-[#F5F4F0] mb-1">
              {searchQuery ? 'No matching chats' : 'No conversations yet'}
            </p>
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mb-4 max-w-[220px] mx-auto leading-relaxed">
              Find people by username or display name to start a direct thread.
            </p>
            <button
              type="button"
              onClick={() => onOpenNewMessage(searchQuery.trim() || undefined)}
              className="px-4 py-2 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] hover:bg-[#2A2A27] dark:hover:bg-[#E4E4DE] text-[#F7F7F5] dark:text-[#111110] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {searchQuery.trim() ? `Find "${searchQuery.trim()}"` : 'Find People'}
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
                className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#EFEFEC] dark:bg-[#242421]'
                    : 'hover:bg-[#F7F7F5] dark:hover:bg-[#1E1E1B]'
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
                          ? 'font-semibold text-[#141413] dark:text-[#F5F4F0]'
                          : 'font-medium text-[#141413] dark:text-[#F5F4F0]'
                      }`}
                    >
                      {meta.title}
                    </span>
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                        unread > 0
                          ? 'text-[#E5482E] dark:text-[#F06047] font-medium'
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
                      {conv.lastMessageSenderId === currentUser.uid ? 'You: ' : ''}
                      {conv.lastMessageText || 'Start a conversation'}
                    </p>
                    {unread > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#E5482E] dark:bg-[#F06047] text-white text-[11px] font-mono font-semibold flex items-center justify-center tabular-nums shrink-0">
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
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-medium text-[#E5482E] dark:text-[#F06047] hover:bg-[#F7F7F5] dark:hover:bg-[#1E1E1B] transition-colors cursor-pointer"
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
