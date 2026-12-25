import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Mic,
  Search,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { StoredImage } from '../common/StoredMedia';
import { useLanguage } from '../../contexts/LanguageContext';
import { fetchConversationMessagesAdmin } from '../../services/admin/adminService';
import { isUserEffectivelyOnline } from '../../services/friends/friendService';
import type { ChatMessage, Conversation, UserPublicProfile } from '../../types/chatly';
import type { Timestamp } from 'firebase/firestore';

function formatShortTime(ts?: Timestamp | null, isVi = false): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  return ts.toDate().toLocaleString(isVi ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: 'short',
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

interface AdminChatViewerProps {
  conversations: Conversation[];
  usersMap: Record<string, UserPublicProfile>;
  selectedConvId: string | null;
  onSelectConv: (conv: Conversation | null) => void;
  onSelectUser: (user: UserPublicProfile) => void;
  onDeleteConv: (conv: Conversation) => void;
}

export function AdminChatViewer({
  conversations,
  usersMap,
  selectedConvId,
  onSelectConv,
  onSelectUser,
  onDeleteConv,
}: AdminChatViewerProps) {
  const { t, language } = useLanguage();
  const isVi = language === 'vi';
  const [filter, setFilter] = useState<'all' | 'group' | 'direct'>('all');
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filter !== 'all' && conv.type !== filter) return false;
      if (!q) return true;
      const title = getConversationTitle(conv, usersMap, '').toLowerCase();
      const memberHandles = conv.participants
        .map((uid) => usersMap[uid]?.usernameLowercase || '')
        .join(' ');
      return (
        title.includes(q) ||
        memberHandles.includes(q) ||
        conv.id.toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, search, usersMap]);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      setLoadError(false);
      return;
    }
    let active = true;
    setLoadingMessages(true);
    setLoadError(false);
    fetchConversationMessagesAdmin(selectedConvId, 150)
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });
    return () => {
      active = false;
    };
  }, [selectedConvId]);

  const groupCount = useMemo(
    () => conversations.filter((c) => c.type === 'group').length,
    [conversations]
  );
  const directCount = conversations.length - groupCount;

  return (
    <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] overflow-hidden grid grid-cols-1 lg:grid-cols-[340px_1fr] min-h-[560px] max-h-[calc(100dvh-180px)]">
      {/* Left: Conversations List */}
      <div
        className={`${
          selectedConv ? 'hidden lg:flex' : 'flex'
        } flex-col border-r border-[#EFEFEC] dark:border-[#242421] min-h-0`}
      >
        <div className="p-3.5 space-y-2.5 border-b border-[#EFEFEC] dark:border-[#242421] shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#85847E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.chatSearchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] text-xs focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B]">
            {(
              [
                { id: 'all', label: `${t('admin.chatFilterAll')} (${conversations.length})` },
                { id: 'group', label: `${t('admin.chatFilterGroups')} (${groupCount})` },
                { id: 'direct', label: `${t('admin.chatFilterDirect')} (${directCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                  filter === item.id
                    ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                    : 'text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#EFEFEC] dark:divide-[#20201D]">
          {filteredConversations.length === 0 ? (
            <p className="py-12 px-4 text-center text-xs text-[#85847E]">
              {t('admin.noConversationsMatch')}
            </p>
          ) : (
            filteredConversations.map((conv) => {
              const active = conv.id === selectedConvId;
              const title = getConversationTitle(conv, usersMap, t('admin.chatUnknownUser'));
              const otherUser =
                conv.type === 'direct' ? usersMap[conv.participants[0]] : undefined;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConv(conv)}
                  className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2563EB]/8 dark:bg-[#3B82F6]/12'
                      : 'hover:bg-[#F7F7F5] dark:hover:bg-[#1A1A18]'
                  }`}
                >
                  {conv.type === 'group' ? (
                    <Avatar src={conv.groupAvatar} name={title} size="md" />
                  ) : (
                    <Avatar src={otherUser?.avatar} name={title} size="md" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                        {title}
                      </p>
                      <span className="text-[10px] font-mono text-[#85847E] shrink-0">
                        {formatShortTime(conv.lastMessageAt || conv.updatedAt, isVi)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] truncate mt-0.5">
                      {conv.type === 'group' ? t('admin.chatGroupLabel') : t('admin.chatDirectLabel')}
                      {' · '}
                      {t('admin.chatMembersCount', { count: conv.participants.length })}
                    </p>
                    {conv.lastMessageText && (
                      <p className="text-[11px] text-[#85847E] truncate mt-0.5">
                        {conv.lastMessageText}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Message Audit View */}
      <div className={`${selectedConv ? 'flex' : 'hidden lg:flex'} flex-col min-h-0`}>
        {!selectedConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F4F4F1] dark:bg-[#1E1E1B] text-[#6E6E68] dark:text-[#9A9A92] flex items-center justify-center mb-3">
              <MessageSquare className="w-5 h-5" />
            </div>
            <p className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
              {t('admin.chatSelectPrompt')}
            </p>
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] max-w-sm mt-1">
              {t('admin.chatSelectDesc')}
            </p>
          </div>
        ) : (
          <>
            {/* Conversation Header */}
            <div className="px-4 py-3 border-b border-[#EFEFEC] dark:border-[#242421] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectConv(null)}
                  className="lg:hidden p-1.5 rounded-lg text-[#6E6E68] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
                  aria-label={t('admin.chatBackToList')}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {selectedConv.type === 'group' ? (
                      <Users className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                    ) : (
                      <MessageSquare className="w-4 h-4 text-[#6E6E68] shrink-0" />
                    )}
                    <h3 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                      {getConversationTitle(selectedConv, usersMap, t('admin.chatUnknownUser'))}
                    </h3>
                  </div>
                  <p className="text-[11px] text-[#85847E] font-mono truncate mt-0.5">
                    {selectedConv.id}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDeleteConv(selectedConv)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {selectedConv.type === 'group' ? t('admin.deleteGroupBtn') : t('admin.deleteBtn')}
              </button>
            </div>

            {/* Participants Strip */}
            <div className="px-4 py-2 border-b border-[#EFEFEC] dark:border-[#242421] bg-[#F7F7F5] dark:bg-[#0F0F0E] flex items-center gap-2 overflow-x-auto shrink-0">
              <span className="text-[11px] text-[#85847E] shrink-0">
                {t('admin.chatParticipants')}:
              </span>
              {selectedConv.participants.map((uid) => {
                const member = usersMap[uid];
                return (
                  <button
                    key={uid}
                    type="button"
                    disabled={!member}
                    onClick={() => member && onSelectUser(member)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] dark:text-[#F5F4F0] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    <Avatar src={member?.avatar} name={member?.displayName || '?'} size="xs" isOnline={isUserEffectivelyOnline(member)} showPresence />
                    <span>{member?.displayName || t('admin.chatUnknownUser')}</span>
                  </button>
                );
              })}
            </div>

            {/* Read-only Messages Timeline */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {loadingMessages ? (
                <div className="py-12 flex items-center justify-center text-[#85847E]">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : loadError ? (
                <p className="py-12 text-center text-xs text-rose-600 dark:text-rose-400">
                  {t('admin.chatLoadFailed')}
                </p>
              ) : messages.length === 0 ? (
                <p className="py-12 text-center text-xs text-[#85847E]">
                  {t('admin.chatNoMessages')}
                </p>
              ) : (
                messages.map((msg) => {
                  const sender = usersMap[msg.senderId];
                  const senderName =
                    sender?.displayName || msg.senderName || t('admin.chatUnknownUser');
                  if (msg.type === 'system') {
                    return (
                      <p key={msg.id} className="text-center text-[11px] text-[#85847E] py-1">
                        {msg.content} · {formatShortTime(msg.createdAt, isVi)}
                      </p>
                    );
                  }
                  return (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      <Avatar src={sender?.avatar} name={senderName} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0]">
                            {senderName}
                          </span>
                          {sender?.username && (
                            <span className="text-[10.5px] font-mono text-[#85847E]">
                              @{sender.username}
                            </span>
                          )}
                          <span className="text-[10.5px] font-mono text-[#85847E]">
                            {formatShortTime(msg.createdAt, isVi)}
                          </span>
                        </div>

                        {msg.unsent ? (
                          <p className="text-xs italic text-[#85847E] mt-0.5">
                            {t('admin.chatUnsent')}
                          </p>
                        ) : (
                          <div className="mt-1 space-y-1.5">
                            {msg.replyTo && (
                              <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] pl-2 border-l border-[#DFDFDA] dark:border-[#32322D] truncate">
                                {msg.replyTo.senderName}: {msg.replyTo.content}
                              </p>
                            )}
                            {msg.content && (
                              <p className="text-xs text-[#2E2E2A] dark:text-[#D8D7D0] whitespace-pre-wrap break-words leading-relaxed">
                                {msg.content}
                              </p>
                            )}
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-0.5">
                                {msg.attachments.map((att, idx) =>
                                  att.kind === 'image' ? (
                                    <div
                                      key={idx}
                                      className="w-28 h-20 rounded-lg overflow-hidden border border-[#E4E4E0] dark:border-[#282825]"
                                    >
                                      <StoredImage
                                        url={att.url}
                                        alt={att.name}
                                        compact
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  ) : (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center gap-1.5 text-[11px] text-[#6E6E68] dark:text-[#9A9A92] bg-[#F4F4F1] dark:bg-[#1E1E1B] px-2.5 py-1 rounded-lg"
                                    >
                                      {att.kind === 'video' ? (
                                        <Video className="w-3.5 h-3.5" />
                                      ) : att.kind === 'audio' ? (
                                        <Mic className="w-3.5 h-3.5" />
                                      ) : (
                                        <FileText className="w-3.5 h-3.5" />
                                      )}
                                      <span className="truncate max-w-[160px]">{att.name}</span>
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                            {msg.type === 'poll' && msg.poll && (
                              <p className="inline-flex items-center gap-1.5 text-[11px] text-[#2563EB] dark:text-[#60A5FA]">
                                <BarChart3 className="w-3.5 h-3.5" />
                                <span>{msg.poll.question}</span>
                              </p>
                            )}
                            {msg.type === 'image' && (!msg.attachments || msg.attachments.length === 0) && (
                              <p className="inline-flex items-center gap-1 text-[11px] text-[#85847E]">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>Image</span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-[#EFEFEC] dark:border-[#242421] bg-[#F7F7F5] dark:bg-[#0F0F0E] text-[11px] text-[#85847E] shrink-0">
              {t('admin.chatAuditReadOnly', { count: messages.length })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
