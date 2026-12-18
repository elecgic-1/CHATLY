import { useEffect, useState } from 'react';
import { X, Forward } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import type { ChatMessage, Conversation, UserPublicProfile } from '../../types/chatly';

interface ForwardModalProps {
  message: ChatMessage | null;
  conversations: Conversation[];
  profilesMap: Record<string, UserPublicProfile>;
  currentUid: string;
  onForward: (targetConversation: Conversation) => Promise<void>;
  onClose: () => void;
}

export function ForwardModal({
  message,
  conversations,
  profilesMap,
  currentUid,
  onForward,
  onClose,
}: ForwardModalProps) {
  const [sendingId, setSendingId] = useState<string | null>(null);

  useEffect(() => {
    if (!message) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message, onClose]);

  if (!message) return null;

  const getTitle = (conv: Conversation) => {
    if (conv.type === 'group') return conv.groupName || 'Group Chat';
    const otherUid = conv.participants.find((id) => id !== currentUid);
    return (otherUid && profilesMap[otherUid]?.displayName) || 'Conversation';
  };

  const getAvatar = (conv: Conversation) => {
    if (conv.type === 'group') return conv.groupAvatar;
    const otherUid = conv.participants.find((id) => id !== currentUid);
    return otherUid ? profilesMap[otherUid]?.avatar : undefined;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-xl overflow-hidden animate-chatly-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Forward className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Forward Message
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-3 space-y-1">
          {conversations.map((conv) => {
            const title = getTitle(conv);
            return (
              <div
                key={conv.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={getAvatar(conv)}
                    name={title}
                    size="sm"
                    isGroup={conv.type === 'group'}
                  />
                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {title}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={sendingId === conv.id}
                  onClick={async () => {
                    setSendingId(conv.id);
                    try {
                      await onForward(conv);
                      onClose();
                    } finally {
                      setSendingId(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold shrink-0 disabled:opacity-60 cursor-pointer"
                >
                  {sendingId === conv.id ? 'Sending...' : 'Send'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
