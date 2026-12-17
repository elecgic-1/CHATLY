import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Phone,
  Video,
  Search,
  Info,
  Smile,
  Paperclip,
  Image as ImageIcon,
  Send,
  ChevronLeft,
  X,
  Check,
  CheckCheck,
  Clock,
  Pin,
  Reply,
  Copy,
  Edit3,
  Trash2,
  RotateCcw,
  Forward,
  FileText,
  Download,
  Loader2,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { EmojiPickerPopover, QUICK_REACTIONS } from './EmojiPickerPopover';
import {
  formatDateDivider,
  formatFileSize,
  formatLastSeen,
  formatMessageTime,
} from '../../utils/validation';
import {
  deleteMessageForMe,
  editMessageContent,
  sendMessage,
  setTypingStatus,
  toggleMessageReaction,
  unsendMessage,
} from '../../services/messages/messageService';
import {
  pinConversationMessage,
  unpinConversationMessage,
} from '../../services/conversations/conversationService';
import { uploadChatAttachment, type UploadHandle } from '../../services/storage/storageService';
import type {
  CallType,
  ChatMessage,
  Conversation,
  MessageAttachment,
  MessageReplyPreview,
  TypingState,
  UserPublicProfile,
} from '../../types/chatly';
import { useToast } from '../../contexts/ToastContext';

interface PendingUpload {
  id: string;
  file: File;
  previewUrl?: string;
  progress: number;
  handle: UploadHandle;
  attachment?: MessageAttachment;
  error?: string;
}

interface ChatWindowProps {
  conversation: Conversation;
  currentUser: UserPublicProfile;
  partner: UserPublicProfile | null;
  profilesMap: Record<string, UserPublicProfile>;
  messages: ChatMessage[];
  loadingMessages: boolean;
  hasMoreMessages: boolean;
  loadingOlder: boolean;
  typingUsers: TypingState[];
  isBlocked: boolean;
  showSearchBar: boolean;
  detailsOpen: boolean;
  onBackMobile: () => void;
  onToggleDetails: () => void;
  onToggleSearchBar: () => void;
  onLoadOlder: () => void;
  onStartCall: (callType: CallType) => void;
  onForwardMessage: (msg: ChatMessage) => void;
  onOpenLightbox: (url: string, title?: string) => void;
  onUnblockPartner: () => void;
}

export function ChatWindow({
  conversation,
  currentUser,
  partner,
  profilesMap,
  messages,
  loadingMessages,
  hasMoreMessages,
  loadingOlder,
  typingUsers,
  isBlocked,
  showSearchBar,
  detailsOpen,
  onBackMobile,
  onToggleDetails,
  onToggleSearchBar,
  onLoadOlder,
  onStartCall,
  onForwardMessage,
  onOpenLightbox,
  onUnblockPartner,
}: ChatWindowProps) {
  const { showToast } = useToast();
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<MessageReplyPreview | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  const isGroup = conversation.type === 'group';
  const title = isGroup
    ? conversation.groupName || 'Group Chat'
    : partner?.displayName || 'CHATLY User';

  const partnerOnline = Boolean(
    !isGroup && partner && partner.privacyOnlineStatus !== 'nobody' && partner.isOnline
  );
  const partnerSubtitle = isGroup
    ? `${conversation.participants.length} members`
    : partnerOnline
      ? 'Online'
      : partner?.privacyLastSeen === 'nobody'
        ? `@${partner?.username || 'user'}`
        : `${formatLastSeen(partner?.lastSeen)} · @${partner?.username || 'user'}`;

  useEffect(() => {
    setDraft('');
    setReplyTo(null);
    setEditingMsg(null);
    setShowEmojiPicker(false);
    setSearchTerm('');
  }, [conversation.id]);

  // Auto scroll on new message
  useEffect(() => {
    if (!loadingOlder) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, conversation.id, loadingOlder]);

  const visibleMessages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return messages.filter((m) => {
      if (m.deletedFor?.includes(currentUser.uid)) return false;
      if (q) {
        const textMatch = m.content.toLowerCase().includes(q);
        const fileMatch = m.attachments?.some((a) => a.name.toLowerCase().includes(q));
        return textMatch || fileMatch;
      }
      return true;
    });
  }, [messages, currentUser.uid, searchTerm]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    const now = Date.now();
    if (val.trim().length > 0 && now - lastTypingEmitRef.current > 1500) {
      lastTypingEmitRef.current = now;
      setTypingStatus(conversation.id, currentUser.uid, currentUser.displayName, true).catch(() => {});
    }
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      setTypingStatus(conversation.id, currentUser.uid, currentUser.displayName, false).catch(() => {});
    }, 2500);
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).slice(0, 5).forEach((file) => {
      const id = crypto.randomUUID();
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      try {
        const handle = uploadChatAttachment({
          conversationId: conversation.id,
          senderUid: currentUser.uid,
          file,
          onProgress: (progress) => {
            setPendingUploads((prev) =>
              prev.map((item) => (item.id === id ? { ...item, progress } : item))
            );
          },
        });

        setPendingUploads((prev) => [
          ...prev,
          { id, file, previewUrl, progress: 0, handle },
        ]);

        handle.promise
          .then((attachment) => {
            setPendingUploads((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, progress: 100, attachment } : item
              )
            );
          })
          .catch((err: Error) => {
            if (err.message === 'Upload cancelled.') return;
            setPendingUploads((prev) =>
              prev.map((item) => (item.id === id ? { ...item, error: err.message } : item))
            );
            showToast('Upload failed', 'error', err.message);
          });
      } catch (err: unknown) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        showToast('Invalid file', 'error', (err as Error).message);
      }
    });
  };

  const cancelUpload = (upload: PendingUpload) => {
    upload.handle.cancel();
    if (upload.previewUrl) URL.revokeObjectURL(upload.previewUrl);
    setPendingUploads((prev) => prev.filter((item) => item.id !== upload.id));
  };

  const handleSend = async () => {
    if (isBlocked) return;
    if (editingMsg) {
      if (!draft.trim()) return;
      setSending(true);
      try {
        await editMessageContent(conversation.id, editingMsg.id, draft);
        setEditingMsg(null);
        setDraft('');
      } catch (err: unknown) {
        showToast('Could not edit message', 'error', (err as Error).message);
      } finally {
        setSending(false);
      }
      return;
    }

    const stillUploading = pendingUploads.some((u) => !u.attachment && !u.error);
    if (stillUploading) {
      showToast('Please wait for file uploads to finish.', 'info');
      return;
    }

    const readyAttachments = pendingUploads
      .map((u) => u.attachment)
      .filter((a): a is MessageAttachment => Boolean(a));

    if (!draft.trim() && readyAttachments.length === 0) {
      const failedUpload = pendingUploads.find((u) => u.error);
      if (failedUpload) {
        showToast('Upload failed', 'error', failedUpload.error);
      }
      return;
    }

    const textToSend = draft;
    setDraft('');
    const currentReply = replyTo;
    setReplyTo(null);
    pendingUploads.forEach((u) => u.previewUrl && URL.revokeObjectURL(u.previewUrl));
    setPendingUploads([]);
    setShowEmojiPicker(false);

    try {
      await sendMessage({
        conversationId: conversation.id,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        participants: conversation.participants,
        content: textToSend,
        attachments: readyAttachments,
        replyTo: currentReply || undefined,
        conversationTitle: isGroup ? conversation.groupName : undefined,
      });
    } catch (err: unknown) {
      setDraft(textToSend);
      showToast('Failed to send message', 'error', (err as Error).message);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <section className="flex-1 flex flex-col h-full min-w-0 bg-[#F8FAFC] dark:bg-[#0F172A]">
      {/* Chat Header */}
      <header className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to conversations"
            className="lg:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <Avatar
            src={isGroup ? conversation.groupAvatar : partner?.avatar}
            name={title}
            size="md"
            isOnline={partnerOnline}
            showPresence={!isGroup}
            isGroup={isGroup}
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {partnerSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!isGroup && partner && !isBlocked && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('voice')}
                title="Voice Call"
                aria-label="Voice Call"
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#2563EB] transition-colors cursor-pointer"
              >
                <Phone className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('video')}
                title="Video Call"
                aria-label="Video Call"
                className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#2563EB] transition-colors cursor-pointer"
              >
                <Video className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleSearchBar}
            title="Search in Conversation"
            aria-label="Search in Conversation"
            className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
              showSearchBar
                ? 'bg-[#2563EB]/10 text-[#2563EB]'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleDetails}
            title="Chat Information"
            aria-label="Chat Information"
            className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
              detailsOpen
                ? 'bg-[#2563EB]/10 text-[#2563EB]'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Info className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </header>

      {/* Search in Conversation Bar */}
      {showSearchBar && (
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search messages or filenames..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          {searchTerm && (
            <span className="text-xs text-slate-400 tabular-nums">
              {visibleMessages.length} matches
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              onToggleSearchBar();
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {conversation.pinnedMessageId && conversation.pinnedMessageText && (
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-blue-50/70 dark:bg-blue-950/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
              <span className="font-semibold">Pinned:</span> {conversation.pinnedMessageText}
            </p>
          </div>
          <button
            type="button"
            onClick={() => unpinConversationMessage(conversation.id)}
            aria-label="Unpin message"
            className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Message Feed */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 py-5 space-y-2">
        {hasMoreMessages && !loadingMessages && (
          <div className="flex justify-center pb-3">
            <button
              type="button"
              onClick={onLoadOlder}
              disabled={loadingOlder}
              className="px-4 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {loadingOlder ? 'Loading earlier messages...' : 'Load older messages'}
            </button>
          </div>
        )}

        {loadingMessages ? (
          <div className="space-y-4 py-6">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className={`flex ${skeleton % 2 === 0 ? 'justify-end' : 'justify-start'}`}
              >
                <div className="h-12 w-56 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
              </div>
            ))}
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <Avatar
              src={isGroup ? conversation.groupAvatar : partner?.avatar}
              name={title}
              size="xl"
              isGroup={isGroup}
            />
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
              {title}
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-xs">
              {searchTerm
                ? 'No messages matched your search.'
                : 'Send a message, photo, or file to start the conversation.'}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const prev = visibleMessages[idx - 1];
            const dateLabel = formatDateDivider(msg.createdAt);
            const prevDateLabel = prev ? formatDateDivider(prev.createdAt) : null;
            const showDateDivider = dateLabel !== prevDateLabel;

            if (msg.type === 'system') {
              return (
                <div key={msg.id}>
                  {showDateDivider && (
                    <div className="my-4 text-center">
                      <span className="text-[11px] font-medium text-slate-400">{dateLabel}</span>
                    </div>
                  )}
                  <div className="my-2 text-center text-xs text-slate-500 dark:text-slate-400">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const isMine = msg.senderId === currentUser.uid;
            const senderProfile = profilesMap[msg.senderId];
            const sameSenderAsPrev =
              prev &&
              prev.type !== 'system' &&
              prev.senderId === msg.senderId &&
              !showDateDivider;

            const readByOthers = (msg.readBy || []).filter((id) => id !== msg.senderId);
            const deliveredToOthers = (msg.deliveredTo || []).filter((id) => id !== msg.senderId);

            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, users]) => Array.isArray(users) && users.length > 0
            );

            return (
              <div key={msg.id}>
                {showDateDivider && (
                  <div className="my-4 text-center">
                    <span className="text-[11px] font-medium text-slate-400">{dateLabel}</span>
                  </div>
                )}

                <div
                  className={`group flex items-end gap-2 ${
                    isMine ? 'justify-end' : 'justify-start'
                  } ${sameSenderAsPrev ? 'mt-0.5' : 'mt-3'}`}
                >
                  {!isMine && (
                    <div className="w-7 shrink-0">
                      {!sameSenderAsPrev && (
                        <Avatar
                          src={senderProfile?.avatar}
                          name={msg.senderName || senderProfile?.displayName}
                          size="xs"
                        />
                      )}
                    </div>
                  )}

                  <div
                    className={`flex flex-col max-w-[78%] sm:max-w-[66%] ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    {!isMine && isGroup && !sameSenderAsPrev && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 ml-1 mb-0.5">
                        {msg.senderName || senderProfile?.displayName || 'Member'}
                      </span>
                    )}

                    <div className="relative flex items-center gap-1.5">
                      {/* Hover Actions (left side for mine) */}
                      {isMine && !msg.unsent && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1 py-0.5 shadow-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setReactingMessageId(reactingMessageId === msg.id ? null : msg.id)
                            }
                            title="React"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Smile className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyTo({
                                messageId: msg.id,
                                senderId: msg.senderId,
                                senderName: msg.senderName || currentUser.displayName,
                                content: msg.content || '[Attachment]',
                                type: msg.type,
                              })
                            }
                            title="Reply"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                          {msg.type === 'text' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsg(msg);
                                setDraft(msg.content);
                              }}
                              title="Edit"
                              className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              unsendMessage(conversation.id, msg.id).catch((e) =>
                                showToast('Error', 'error', e.message)
                              )
                            }
                            title="Unsend"
                            className="p-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onForwardMessage(msg)}
                            title="Forward"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Forward className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              pinConversationMessage(
                                conversation.id,
                                msg.id,
                                msg.content || 'Attachment'
                              )
                            }
                            title="Pin"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Bubble */}
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words ${
                          msg.unsent
                            ? 'border border-slate-200 dark:border-slate-700 bg-transparent text-slate-400 italic'
                            : isMine
                              ? 'bg-[#2563EB] text-white rounded-br-sm'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80 rounded-bl-sm'
                        }`}
                      >
                        {msg.forwarded && !msg.unsent && (
                          <p
                            className={`text-[11px] mb-1 flex items-center gap-1 ${
                              isMine ? 'text-blue-100' : 'text-slate-400'
                            }`}
                          >
                            <Forward className="w-3 h-3" /> Forwarded
                          </p>
                        )}

                        {msg.replyTo && !msg.unsent && (
                          <div
                            className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                              isMine
                                ? 'bg-blue-700/50 border-blue-400/40 text-blue-50'
                                : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <p className="font-semibold text-[11px]">{msg.replyTo.senderName}</p>
                            <p className="truncate">{msg.replyTo.content}</p>
                          </div>
                        )}

                        {!msg.unsent && msg.attachments && msg.attachments.length > 0 && (
                          <div className="space-y-2 mb-1.5">
                            {msg.attachments.map((att, aIdx) => {
                              if (att.kind === 'image') {
                                return (
                                  <button
                                    key={`${att.storagePath}-${aIdx}`}
                                    type="button"
                                    onClick={() => onOpenLightbox(att.url, att.name)}
                                    className="block rounded-xl overflow-hidden max-w-xs cursor-pointer"
                                  >
                                    <img
                                      src={att.url}
                                      alt={att.name}
                                      referrerPolicy="no-referrer"
                                      className="max-h-72 w-auto object-cover rounded-xl"
                                    />
                                  </button>
                                );
                              }
                              if (att.kind === 'video') {
                                return (
                                  <video
                                    key={`${att.storagePath}-${aIdx}`}
                                    src={att.url}
                                    controls
                                    className="max-h-72 rounded-xl max-w-xs bg-black"
                                  />
                                );
                              }
                              return (
                                <a
                                  key={`${att.storagePath}-${aIdx}`}
                                  href={att.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={att.name}
                                  className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                                    isMine
                                      ? 'bg-blue-700/60 border-blue-400/30 text-white hover:bg-blue-700'
                                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-slate-100'
                                  }`}
                                >
                                  <FileText className="w-5 h-5 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold truncate">{att.name}</p>
                                    <p className="text-[11px] opacity-80 tabular-nums">
                                      {formatFileSize(att.size)}
                                    </p>
                                  </div>
                                  <Download className="w-4 h-4 shrink-0" />
                                </a>
                              );
                            })}
                          </div>
                        )}

                        {msg.content && (
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        )}
                      </div>

                      {/* Hover Actions (right side for partner) */}
                      {!isMine && !msg.unsent && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1 py-0.5 shadow-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setReactingMessageId(reactingMessageId === msg.id ? null : msg.id)
                            }
                            title="React"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Smile className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyTo({
                                messageId: msg.id,
                                senderId: msg.senderId,
                                senderName: msg.senderName || senderProfile?.displayName || 'User',
                                content: msg.content || '[Attachment]',
                                type: msg.type,
                              })
                            }
                            title="Reply"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                          {msg.content && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(msg.content);
                                showToast('Copied to clipboard', 'info');
                              }}
                              title="Copy"
                              className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onForwardMessage(msg)}
                            title="Forward"
                            className="p-1 text-slate-500 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Forward className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              deleteMessageForMe(conversation.id, msg.id, currentUser.uid)
                            }
                            title="Delete for me"
                            className="p-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Quick Reaction Bar */}
                      {reactingMessageId === msg.id && (
                        <div
                          className={`absolute -top-11 ${
                            isMine ? 'right-0' : 'left-0'
                          } z-30 flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 shadow-lg`}
                        >
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                toggleMessageReaction({
                                  conversationId: conversation.id,
                                  messageId: msg.id,
                                  emoji,
                                  uid: currentUser.uid,
                                  currentReactions: msg.reactions,
                                });
                                setReactingMessageId(null);
                              }}
                              className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-base cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Reactions summary */}
                    {reactionEntries.length > 0 && !msg.unsent && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {reactionEntries.map(([emoji, users]) => {
                          const iReacted = users.includes(currentUser.uid);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() =>
                                toggleMessageReaction({
                                  conversationId: conversation.id,
                                  messageId: msg.id,
                                  emoji,
                                  uid: currentUser.uid,
                                  currentReactions: msg.reactions,
                                })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                iReacted
                                  ? 'bg-[#2563EB]/10 border-[#2563EB]/40 text-[#2563EB] dark:text-blue-400'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="tabular-nums font-medium">{users.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Timestamp + Delivery / Seen Status */}
                    <div className="flex items-center gap-1.5 mt-1 px-1 text-[11px] text-slate-400 tabular-nums">
                      <span>{formatMessageTime(msg.createdAt)}</span>
                      {msg.editedAt && !msg.unsent && <span>· Edited</span>}
                      {isMine && !msg.unsent && (
                        <span
                          title={
                            msg.pending
                              ? 'Sending'
                              : readByOthers.length > 0
                                ? 'Seen'
                                : deliveredToOthers.length > 0
                                  ? 'Delivered'
                                  : 'Sent'
                          }
                          className="inline-flex items-center"
                        >
                          {msg.pending ? (
                            <Clock className="w-3 h-3 text-slate-400" />
                          ) : readByOthers.length > 0 ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400" />
                          ) : deliveredToOthers.length > 0 ? (
                            <CheckCheck className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Typing Indicator */}
        {typingUsers.length > 0 && (
          <div className="flex items-center gap-2 pt-2 pl-9 text-xs text-slate-500 dark:text-slate-400">
            <div className="inline-flex items-center gap-1 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
            </div>
            <span>
              {typingUsers.map((t) => t.displayName).join(', ')}{' '}
              {typingUsers.length === 1 ? 'is' : 'are'} typing...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        {isBlocked ? (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-slate-100 dark:bg-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
            <span>You have blocked this user. Unblock them to resume messaging.</span>
            <button
              type="button"
              onClick={onUnblockPartner}
              className="font-semibold text-[#2563EB] dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
            >
              Unblock
            </button>
          </div>
        ) : (
          <div className="space-y-2.5 relative">
            {/* Reply or Edit Banner */}
            {(replyTo || editingMsg) && (
              <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#2563EB] dark:text-blue-400">
                    {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
                  </p>
                  <p className="text-slate-500 truncate">
                    {editingMsg ? editingMsg.content : replyTo?.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    if (editingMsg) setDraft('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Pending Upload Previews */}
            {pendingUploads.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pendingUploads.map((item) => (
                  <div
                    key={item.id}
                    className="relative flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 pr-8 max-w-[220px]"
                  >
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <FileText className="w-8 h-8 text-[#2563EB] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {item.file.name}
                      </p>
                      {item.error ? (
                        <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400 truncate">
                          {item.error}
                        </p>
                      ) : (
                        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full transition-all bg-[#2563EB]"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => cancelUpload(item)}
                      aria-label="Cancel upload"
                      className="absolute right-1.5 top-1.5 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Emoji Picker Popover */}
            {showEmojiPicker && (
              <div className="absolute bottom-14 left-0 z-40">
                <EmojiPickerPopover
                  onSelect={(emoji) => setDraft((prev) => prev + emoji)}
                  onClose={() => setShowEmojiPicker(false)}
                />
              </div>
            )}

            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.json,.zip,.rar,.7z"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="flex items-end gap-2">
              <div className="flex items-center gap-0.5 pb-1">
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((prev) => !prev)}
                  title="Emoji"
                  aria-label="Insert emoji"
                  className="p-2 rounded-xl text-slate-500 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Smile className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  title="Upload Image or Video"
                  aria-label="Upload Image or Video"
                  className="p-2 rounded-xl text-slate-500 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach File"
                  aria-label="Attach File"
                  className="p-2 rounded-xl text-slate-500 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Paperclip className="w-5 h-5" />
                </button>
              </div>

              <textarea
                rows={1}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder="Write a message... (Enter to send, Shift+Enter for newline)"
                className="flex-1 max-h-32 resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />

              <button
                type="button"
                onClick={handleSend}
                disabled={sending}
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white transition-colors disabled:opacity-60 shrink-0 cursor-pointer"
              >
                {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
