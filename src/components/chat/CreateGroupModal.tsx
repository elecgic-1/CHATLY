import React, { useEffect, useState } from 'react';
import { X, Search, Users, Check, Loader2 } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { isStatusNoteActive, searchUsers } from '../../services/users/userService';
import { createGroupConversation } from '../../services/conversations/conversationService';
import type { UserPublicProfile } from '../../types/chatly';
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
    let cancelled = false;
    setLoadingUsers(true);
    const timer = window.setTimeout(async () => {
      try {
        const users = await searchUsers(queryText, currentUid);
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

  if (!open) return null;

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      showToast('Please enter a group name.', 'error');
      return;
    }
    if (selectedUids.length < 1) {
      showToast('Select at least 1 member to start a group.', 'error');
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
      showToast('Group created', 'success', `"${groupName.trim()}" is ready.`);
      setGroupName('');
      setSelectedUids([]);
      onCreated(conversationId);
    } catch (err: unknown) {
      showToast('Failed to create group', 'error', (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-xl overflow-hidden animate-chatly-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF]" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Create Group Chat
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Group Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Product Design Team"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Add Members
              </label>
              <span className="text-xs text-slate-500 tabular-nums">
                {selectedUids.length} selected
              </span>
            </div>
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search users to add..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {loadingUsers ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading users...
                </div>
              ) : directory.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">No users found.</div>
              ) : (
                directory.map((user) => {
                  const selected = selectedUids.includes(user.uid);
                  return (
                    <button
                      key={user.uid}
                      type="button"
                      onClick={() => toggleMember(user.uid)}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={user.avatar}
                          name={user.displayName}
                          size="sm"
                          hasNote={isStatusNoteActive(user)}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {user.displayName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">@{user.username}</p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                          selected
                            ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !groupName.trim() || selectedUids.length === 0}
              className="px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {creating ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
