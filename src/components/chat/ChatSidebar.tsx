import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  SquarePen,
  Users,
  Settings,
  User,
  LogOut,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { ChatlyLogo } from '../common/ChatlyLogo';
import { Avatar } from '../common/Avatar';
import { formatConversationTime } from '../../utils/validation';
import type { Conversation, UserPublicProfile } from '../../types/chatly';
import { logoutCurrentUser } from '../../services/auth/authService';

export type SidebarTab = 'all' | 'unread' | 'groups';

interface ChatSidebarProps {
  currentUser: UserPublicProfile;
  conversations: Conversation[];
  profilesMap: Record<string, UserPublicProfile>;
  unreadMap: Record<string, number>;
  activeConversationId: string | null;
  unreadNotificationsCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectConversation: (conversationId: string) => void;
  onOpenNewMessage: (initialQuery?: string) => void;
  onOpenCreateGroup: () => void;
}

export function ChatSidebar({
  currentUser,
  conversations,
  profilesMap,
  unreadMap,
  activeConversationId,
  unreadNotificationsCount,
  collapsed,
  onToggleCollapse,
  onSelectConversation,
  onOpenNewMessage,
  onOpenCreateGroup,
}: ChatSidebarProps) {
  const navigate = useNavigate();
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
    const isOnline = Boolean(partner && partner.privacyOnlineStatus !== 'nobody' && partner.isOnline);
    return {
      title: partner?.displayName || 'CHATLY User',
      avatar: partner?.avatar,
      isOnline,
      showPresence: true,
    };
  };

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

  if (collapsed) {
    return (
      <aside className="hidden lg:flex flex-col items-center justify-between w-[74px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4">
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenNewMessage()}
            title="New Message"
            aria-label="New Message"
            className="p-2.5 rounded-xl bg-[#2563EB] text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
          </button>
          <div className="w-10 h-px bg-slate-200 dark:bg-slate-800 my-1" />
          <div className="flex flex-col items-center gap-2 overflow-y-auto max-h-[60vh] w-full px-2">
            {conversations.slice(0, 12).map((conv) => {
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
                      ? 'ring-2 ring-[#2563EB]'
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
                    <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Link
            to="/notifications"
            title="Notifications"
            className="relative p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#2563EB]" />
            )}
          </Link>
          <Link
            to="/settings"
            title="Settings"
            className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Settings className="w-5 h-5" />
          </Link>
          <Link to="/profile" title={currentUser.displayName}>
            <Avatar src={currentUser.avatar} name={currentUser.displayName} size="sm" />
          </Link>
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex flex-col w-full lg:w-[320px] xl:w-[340px] shrink-0 h-full border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      {/* Top Brand + Controls */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <Link to="/chat" className="shrink-0">
            <ChatlyLogo size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenNewMessage()}
              title="Find People / New Message"
              aria-label="Find People / New Message"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <SquarePen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenCreateGroup}
              title="Create Group"
              aria-label="Create Group"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
            </button>
            <Link
              to="/notifications"
              title="Notifications"
              aria-label="Notifications"
              className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </Link>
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
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        {/* Segmented Filter Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          {(['all', 'unread', 'groups'] as SidebarTab[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                tab === item
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredConversations.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              {searchQuery ? 'No matching chats' : 'No conversations yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Search for people by username or display name to start chatting.
            </p>
            <button
              type="button"
              onClick={() => onOpenNewMessage(searchQuery.trim() || undefined)}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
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
                    ? 'bg-[#2563EB]/10 dark:bg-[#2563EB]/20'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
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
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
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
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#2563EB] text-white text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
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
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Find people matching &ldquo;{searchQuery.trim()}&rdquo;
            </button>
          </div>
        )}
      </div>

      {/* Bottom User Profile & Quick Actions */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-2">
        <Link
          to="/profile"
          className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
        >
          <Avatar
            src={currentUser.avatar}
            name={currentUser.displayName}
            size="sm"
            isOnline={currentUser.isOnline}
            showPresence
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {currentUser.displayName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              @{currentUser.username}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1 shrink-0">
          <Link
            to="/profile"
            title="Profile"
            aria-label="Profile"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <User className="w-4 h-4" />
          </Link>
          <Link
            to="/settings"
            title="Settings"
            aria-label="Settings"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logoutCurrentUser();
              navigate('/login', { replace: true });
            }}
            title="Logout"
            aria-label="Logout"
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
