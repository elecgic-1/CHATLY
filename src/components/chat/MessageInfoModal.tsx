import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCheck, Clock, Smile, X } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ChatMessage, UserPublicProfile } from '../../types/chatly';

interface MessageInfoModalProps {
  message: ChatMessage | null;
  initialTab?: 'reactions' | 'seen';
  participants: string[];
  currentUser: UserPublicProfile;
  profilesMap: Record<string, UserPublicProfile>;
  nicknames?: Record<string, string>;
  onClose: () => void;
}

export function MessageInfoModal({
  message,
  initialTab = 'seen',
  participants,
  currentUser,
  profilesMap,
  nicknames,
  onClose,
}: MessageInfoModalProps) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<'reactions' | 'seen'>(initialTab);
  const [emojiFilter, setEmojiFilter] = useState<string>('all');

  const getUserMeta = (uid: string) => {
    const p = uid === currentUser.uid ? currentUser : profilesMap[uid];
    const name = nicknames?.[uid] || p?.displayName || t('cw.member');
    return {
      uid,
      name: uid === currentUser.uid ? `${name} (${t('cw.you')})` : name,
      username: p?.username ? `@${p.username}` : '',
      avatar: p?.avatar,
    };
  };

  const reactionGroups = useMemo(() => {
    if (!message?.reactions) return [];
    return Object.entries(message.reactions).filter(
      ([, users]) => Array.isArray(users) && users.length > 0
    );
  }, [message?.reactions]);

  const flatReactions = useMemo(() => {
    const list: Array<{ uid: string; emoji: string }> = [];
    for (const [emoji, users] of reactionGroups) {
      if (emojiFilter !== 'all' && emoji !== emojiFilter) continue;
      for (const uid of users) {
        list.push({ uid, emoji });
      }
    }
    return list;
  }, [reactionGroups, emojiFilter]);

  const seenUids = useMemo(() => {
    if (!message) return [];
    return Array.from(new Set(message.readBy || [])).filter((uid) => uid !== message.senderId);
  }, [message]);

  const unseenUids = useMemo(() => {
    if (!message) return [];
    const seenSet = new Set(seenUids);
    return participants.filter((uid) => uid !== message.senderId && !seenSet.has(uid));
  }, [message, participants, seenUids]);

  if (!message) return null;

  const totalReactions = reactionGroups.reduce((sum, [, users]) => sum + users.length, 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0C0C0B]/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#181816] shadow-2xl overflow-hidden animate-chatly-in"
      >
        <div className="px-5 py-4 border-b border-[#EFEFEC] dark:border-[#242421] flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
            {t('msgInfo.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-4 border-b border-[#EFEFEC] dark:border-[#242421]">
          <button
            type="button"
            onClick={() => setTab('seen')}
            className={`relative pb-2.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'seen'
                ? 'text-[#141413] dark:text-[#F5F4F0]'
                : 'text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
            }`}
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>{t('msgInfo.tabSeen')}</span>
            <span className="font-mono text-[10px] text-[#9A9A92] tabular-nums">
              {seenUids.length}
            </span>
            {tab === 'seen' && (
              <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[#2563EB] dark:bg-[#3B82F6]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('reactions')}
            className={`relative pb-2.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'reactions'
                ? 'text-[#141413] dark:text-[#F5F4F0]'
                : 'text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            <span>{t('msgInfo.tabReactions')}</span>
            <span className="font-mono text-[10px] text-[#9A9A92] tabular-nums">
              {totalReactions}
            </span>
            {tab === 'reactions' && (
              <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-[#2563EB] dark:bg-[#3B82F6]" />
            )}
          </button>
        </div>

        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4">
          {tab === 'seen' ? (
            <>
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92] flex items-center gap-1.5">
                  <CheckCheck className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span>
                    {t('msgInfo.seenBy')} ({seenUids.length})
                  </span>
                </p>
                {seenUids.length === 0 ? (
                  <p className="text-xs text-[#9A9A92] py-1">{t('msgInfo.noneSeen')}</p>
                ) : (
                  <div className="space-y-2">
                    {seenUids.map((uid) => {
                      const meta = getUserMeta(uid);
                      return (
                        <div key={uid} className="flex items-center gap-2.5">
                          <Avatar src={meta.avatar} name={meta.name} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                              {meta.name}
                            </p>
                            {meta.username && (
                              <p className="text-[11px] font-mono text-[#9A9A92] truncate">
                                {meta.username}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {unseenUids.length > 0 && (
                <div className="pt-3 border-t border-[#EFEFEC] dark:border-[#242421] space-y-2">
                  <p className="text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {t('msgInfo.notSeenYet')} ({unseenUids.length})
                    </span>
                  </p>
                  <div className="space-y-2">
                    {unseenUids.map((uid) => {
                      const meta = getUserMeta(uid);
                      return (
                        <div key={uid} className="flex items-center gap-2.5 opacity-75">
                          <Avatar src={meta.avatar} name={meta.name} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#141413] dark:text-[#F5F4F0] truncate">
                              {meta.name}
                            </p>
                            {meta.username && (
                              <p className="text-[11px] font-mono text-[#9A9A92] truncate">
                                {meta.username}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : reactionGroups.length === 0 ? (
            <p className="text-xs text-[#9A9A92] text-center py-6">
              {t('msgInfo.noReactions')}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setEmojiFilter('all')}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                    emojiFilter === 'all'
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92]'
                  }`}
                >
                  {t('sidebar.tabAll')} {totalReactions}
                </button>
                {reactionGroups.map(([emoji, users]) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setEmojiFilter(emoji)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer inline-flex items-center gap-1 ${
                      emojiFilter === emoji
                        ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                        : 'border-[#E4E4E0] dark:border-[#2C2C28] text-[#141413] dark:text-[#D5D4CE]'
                    }`}
                  >
                    <span>{emoji}</span>
                    <span className="font-mono tabular-nums">{users.length}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 pt-1">
                {flatReactions.map((item, idx) => {
                  const meta = getUserMeta(item.uid);
                  return (
                    <div
                      key={`${item.emoji}-${item.uid}-${idx}`}
                      className="flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={meta.avatar} name={meta.name} size="xs" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                            {meta.name}
                          </p>
                          {meta.username && (
                            <p className="text-[11px] font-mono text-[#9A9A92] truncate">
                              {meta.username}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-lg shrink-0">{item.emoji}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
