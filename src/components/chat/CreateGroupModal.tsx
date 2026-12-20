import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Search, Users, Check, Loader2, Link2 } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { isStatusNoteActive, searchUsers } from '../../services/users/userService';
import { createGroupConversation } from '../../services/conversations/conversationService';
import type { UserPublicProfile } from '../../types/chatly';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';

interface CreateGroupModalProps {
  open: boolean;
  currentUid: string;
  currentDisplayName: string;
  onCreated: (conversationId: string) => void;
  onClose: () => void;
}

export function CreateGroupModal({
  open,
  currentUid,
  currentDisplayName,
  onCreated,
  onClose,
}: CreateGroupModalProps) {
  const { friends, friendIds } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [groupName, setGroupName] = useState('');
  const [queryText, setQueryText] = useState('');
  const [directory, setDirectory] = useState<UserPublicProfile[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = queryText.trim();
    if (!q) {
      setDirectory([]);
      setLoadingUsers(false);
      return;
    }
    let cancelled = false;
    setLoadingUsers(true);
    const timer = window.setTimeout(async () => {
      try {
        const users = await searchUsers(q, currentUid);
        if (!cancelled) setDirectory(users);
      } catch {
        if (!cancelled) setDirectory([]);
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, queryText, currentUid]);

  // Keep selected UIDs strictly within current friends
  useEffect(() => {
    setSelectedUids((prev) => prev.filter((id) => friendIds.has(id)));
  }, [friendIds]);

  const filteredFriends = useMemo(() => {
    const q = queryText.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return friends;
    return friends.filter(
      (f) =>
        (f.displayName || '').toLowerCase().includes(q) ||
        (f.username || '').toLowerCase().includes(q)
    );
  }, [friends, queryText]);

  const nonFriendMatches = useMemo(() => {
    if (!queryText.trim()) return [];
    return directory.filter((u) => !friendIds.has(u.uid));
  }, [directory, friendIds, queryText]);

  if (!open) return null;

  const toggleMember = (uid: string) => {
    if (!friendIds.has(uid)) return;
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      showToast(t('modal.enterGroupName'), 'error');
      return;
    }
    if (selectedUids.length < 1) {
      showToast(t('modal.selectOneMember'), 'error');
      return;
    }

    setCreating(true);
    try {
      const conversationId = await createGroupConversation({
        creatorUid: currentUid,
        creatorName: currentDisplayName,
        groupName: groupName.trim(),
        memberUids: selectedUids,
      });
      showToast(
        t('chat.groupCreated', { name: groupName.trim() }),
        'success',
        t('modal.groupReady', { name: groupName.trim() })
      );
      setGroupName('');
      setQueryText('');
      setSelectedUids([]);
      onCreated(conversationId);
    } catch (err: unknown) {
      const msg = (err as Error).message;
      showToast(
        t('modal.createGroupFailed'),
        'error',
        msg === 'NOT_FRIENDS_GROUP_ADD' ? t('modal.friendsOnlyGroupHint') : msg
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0C0B]/65 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#181816] shadow-2xl animate-chatly-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
            <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0]">
              {t('modal.createGroup')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#141413] dark:text-[#F5F4F0] mb-1.5">
              {t('modal.groupName')}
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={t('modal.groupNamePlaceholder')}
              className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">
                {t('modal.addMembers')}
              </label>
              <span className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] tabular-nums">
                {t('modal.selectedCount', { count: selectedUids.length })}
              </span>
            </div>
            <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] mb-2 flex items-center gap-1.5">
              <Link2 className="w-3 h-3 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>{t('modal.friendsOnlyGroupHint')}</span>
            </p>
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-[#9A9A92] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t('modal.searchUsersAdd')}
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] pl-9 pr-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E4E4E0] dark:border-[#282825] divide-y divide-[#E4E4E0] dark:divide-[#282825]">
              {loadingUsers && filteredFriends.length === 0 ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('modal.loadingUsers')}
                </div>
              ) : filteredFriends.length === 0 && nonFriendMatches.length === 0 ? (
                <div className="py-8 px-4 text-center space-y-2">
                  <p className="text-xs text-[#9A9A92]">
                    {friends.length === 0 ? t('modal.noFriendsYetGroup') : t('modal.noUsersFound')}
                  </p>
                  {friends.length === 0 && (
                    <Link
                      to="/friends"
                      onClick={onClose}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                    >
                      {t('friends.findPeopleBtn')}
                    </Link>
                  )}
                </div>
              ) : (
                <>
                  {filteredFriends.map((friend) => {
                    const selected = selectedUids.includes(friend.uid);
                    return (
                      <button
                        key={friend.uid}
                        type="button"
                        onClick={() => toggleMember(friend.uid)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#F7F7F5] dark:hover:bg-[#232320] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar src={friend.avatar} name={friend.displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0] truncate">
                              {friend.displayName}
                            </p>
                            <p className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] truncate">
                              @{friend.username}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                            selected
                              ? 'bg-[#2563EB] border-[#2563EB] dark:bg-[#3B82F6] dark:border-[#60A5FA] text-white'
                              : 'border-[#C8C8C0] dark:border-[#44443E]'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                  {nonFriendMatches.map((user) => (
                    <div
                      key={user.uid}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left opacity-70 bg-[#FAFAF8] dark:bg-[#141413]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={user.avatar}
                          name={user.displayName}
                          size="sm"
                          hasNote={isStatusNoteActive(user)}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0] truncate">
                            {user.displayName}
                          </p>
                          <p className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] truncate">
                            @{user.username}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFEFEC] dark:bg-[#232320] text-[10px] font-medium text-[#6E6E68] dark:text-[#9A9A92] whitespace-nowrap shrink-0">
                        <Link2 className="w-3 h-3" />
                        {t('modal.inviteViaLinkBadge')}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-sm font-medium text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={creating || !groupName.trim() || selectedUids.length === 0}
              className="px-5 py-2 rounded-xl bg-[#2563EB] dark:bg-[#3B82F6] hover:opacity-90 text-white text-sm font-medium transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {creating ? t('modal.creating') : t('modal.createGroupBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
