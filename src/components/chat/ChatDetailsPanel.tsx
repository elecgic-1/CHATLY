import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Bell,
  BellOff,
  Search,
  Ban,
  Trash2,
  UserPlus,
  Shield,
  LogOut,
  FileText,
  Download,
  Camera,
  Check,
  UserMinus,
  Palette,
  Edit3,
  Link2,
  Play,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { AvatarCropModal, type AvatarOutputSize } from '../common/AvatarCropModal';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  ALLOWED_IMAGE_TYPES,
  CHAT_THEMES,
  extractUrls,
  formatFileSize,
  LIMITS,
} from '../../utils/validation';
import {
  addGroupMember,
  deleteConversation,
  leaveGroup,
  removeGroupMember,
  setGroupAdminRole,
  toggleMuteConversation,
  updateConversationCustomization,
  updateGroupDetails,
} from '../../services/conversations/conversationService';
import { uploadGroupAvatar } from '../../services/storage/storageService';
import { blockUser, searchUsers, unblockUser } from '../../services/users/userService';
import type {
  ChatMessage,
  ChatThemeId,
  Conversation,
  ConversationMember,
  UserPublicProfile,
} from '../../types/chatly';
import { useToast } from '../../contexts/ToastContext';

interface ChatDetailsPanelProps {
  conversation: Conversation;
  currentUser: UserPublicProfile;
  partner: UserPublicProfile | null;
  profilesMap: Record<string, UserPublicProfile>;
  members: ConversationMember[];
  messages: ChatMessage[];
  isBlocked: boolean;
  onToggleSearchInChat: () => void;
  onOpenLightbox: (url: string, title?: string, kind?: 'image' | 'video') => void;
  onDeleted: () => void;
  onClose: () => void;
}

const QUICK_EMOJI_CHOICES = ['👍', '❤️', '😂', '🔥', '🎉', '🚀'];

export function ChatDetailsPanel({
  conversation,
  currentUser,
  partner,
  profilesMap,
  members,
  messages,
  isBlocked,
  onToggleSearchInChat,
  onOpenLightbox,
  onDeleted,
  onClose,
}: ChatDetailsPanelProps) {
  const { showToast } = useToast();
  const groupAvatarInputRef = useRef<HTMLInputElement | null>(null);

  const [editingGroupName, setEditingGroupName] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState(conversation.groupName || '');
  const [showAddMember, setShowAddMember] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [searchResults, setSearchResults] = useState<UserPublicProfile[]>([]);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [editingNickUid, setEditingNickUid] = useState<string | null>(null);
  const [nickDraft, setNickDraft] = useState('');
  const [sharedTab, setSharedTab] = useState<'media' | 'files' | 'links'>('media');
  const [pendingGroupAvatarFile, setPendingGroupAvatarFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const isGroup = conversation.type === 'group';
  const isAdmin = conversation.adminIds.includes(currentUser.uid);
  const myMemberDoc = members.find((m) => m.uid === currentUser.uid);
  const isMuted = Boolean(myMemberDoc?.muted);
  const activeThemeId: ChatThemeId = conversation.themeId || 'signal';
  const activeQuickEmoji = conversation.quickEmoji || '👍';

  const sharedMedia = useMemo(
    () =>
      messages.flatMap((m) =>
        m.unsent ? [] : (m.attachments || []).filter((a) => a.kind === 'image' || a.kind === 'video')
      ),
    [messages]
  );

  const sharedFiles = useMemo(
    () =>
      messages.flatMap((m) =>
        m.unsent ? [] : (m.attachments || []).filter((a) => a.kind === 'file' || a.kind === 'audio')
      ),
    [messages]
  );

  const sharedLinks = useMemo(() => {
    const urls = new Set<string>();
    for (const m of messages) {
      if (m.unsent || !m.content) continue;
      for (const u of extractUrls(m.content)) {
        urls.add(u);
      }
    }
    return Array.from(urls);
  }, [messages]);

  const handleGroupAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast('Invalid image', 'error', 'Group photo must be JPG, PNG, WEBP, or GIF.');
      return;
    }
    if (file.size > LIMITS.MAX_IMAGE_BYTES) {
      showToast('File too large', 'error', 'Group photo must be 10 MB or smaller.');
      return;
    }
    setPendingGroupAvatarFile(file);
  };

  const handleConfirmGroupAvatar = async (croppedFile: File, outputSize: AvatarOutputSize) => {
    try {
      setBusy(true);
      const url = await uploadGroupAvatar(conversation.id, croppedFile, outputSize);
      await updateGroupDetails({ conversationId: conversation.id, groupAvatar: url });
      setPendingGroupAvatarFile(null);
      showToast('Group photo updated', 'success', `Saved at ${outputSize} × ${outputSize} px.`);
    } catch (err: unknown) {
      showToast('Upload failed', 'error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGroupName = async () => {
    if (!groupNameDraft.trim()) return;
    try {
      await updateGroupDetails({
        conversationId: conversation.id,
        groupName: groupNameDraft.trim(),
      });
      setEditingGroupName(false);
      showToast('Group name updated', 'success');
    } catch (err: unknown) {
      showToast('Update failed', 'error', (err as Error).message);
    }
  };

  const handleSaveNickname = async (uid: string) => {
    const nextNicks = { ...(conversation.nicknames || {}) };
    const clean = nickDraft.trim().slice(0, 40);
    if (clean) {
      nextNicks[uid] = clean;
    } else {
      delete nextNicks[uid];
    }
    try {
      await updateConversationCustomization({
        conversationId: conversation.id,
        nicknames: nextNicks,
      });
      setEditingNickUid(null);
      showToast(clean ? 'Nickname updated' : 'Nickname cleared', 'success');
    } catch (err: unknown) {
      showToast('Failed to update nickname', 'error', (err as Error).message);
    }
  };

  const handleSearchAddMembers = async (term: string) => {
    setMemberSearch(term);
    try {
      const found = await searchUsers(term, currentUser.uid);
      setSearchResults(found.filter((u) => !conversation.participants.includes(u.uid)));
    } catch {
      setSearchResults([]);
    }
  };

  const handleToggleMute = async () => {
    try {
      await toggleMuteConversation(conversation.id, currentUser.uid, !isMuted);
      showToast(!isMuted ? 'Notifications muted' : 'Notifications unmuted', 'info');
    } catch (err: unknown) {
      showToast('Failed to update mute preference', 'error', (err as Error).message);
    }
  };

  const handleToggleBlock = async () => {
    if (!partner) return;
    try {
      if (isBlocked) {
        await unblockUser(currentUser.uid, partner.uid);
        showToast(`Unblocked ${partner.displayName}`, 'info');
      } else {
        await blockUser(currentUser.uid, partner);
        showToast(`Blocked ${partner.displayName}`, 'info');
      }
    } catch (err: unknown) {
      showToast('Action failed', 'error', (err as Error).message);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await deleteConversation(conversation.id);
      setConfirmDeleteOpen(false);
      showToast('Conversation deleted', 'info');
      onDeleted();
    } catch (err: unknown) {
      showToast('Could not delete conversation', 'error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveGroup = async () => {
    setBusy(true);
    try {
      await leaveGroup(conversation.id, currentUser.uid);
      setConfirmLeaveOpen(false);
      showToast('Left group conversation', 'info');
      onDeleted();
    } catch (err: unknown) {
      showToast('Could not leave group', 'error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const displayTitle = isGroup
    ? conversation.groupName || 'Group Chat'
    : (partner && conversation.nicknames?.[partner.uid]) || partner?.displayName || 'User';

  return (
    <aside className="w-full lg:w-[310px] xl:w-[330px] shrink-0 h-full border-l border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E1525] flex flex-col overflow-y-auto">
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Chat Studio
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details panel"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Identity Block */}
      <div className="p-5 text-center border-b border-slate-100 dark:border-slate-800">
        <div className="relative inline-block">
          <Avatar
            src={isGroup ? conversation.groupAvatar : partner?.avatar}
            name={displayTitle}
            size="xl"
            isGroup={isGroup}
          />
          {isGroup && isAdmin && (
            <>
              <input
                ref={groupAvatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleGroupAvatarChange}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => groupAvatarInputRef.current?.click()}
                title="Change group photo"
                className="absolute bottom-0 right-0 p-1.5 rounded-full bg-[#1D4ED8] text-white shadow hover:bg-blue-700 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {isGroup && editingGroupName ? (
          <div className="mt-3 flex items-center gap-1.5">
            <input
              type="text"
              value={groupNameDraft}
              onChange={(e) => setGroupNameDraft(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-2.5 py-1 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleSaveGroupName}
              className="p-1.5 rounded-lg bg-[#1D4ED8] text-white cursor-pointer"
            >
              <Check className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
            {displayTitle}
          </h3>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {isGroup
            ? `${conversation.participants.length} members`
            : partner?.username
              ? `@${partner.username}`
              : ''}
        </p>

        {!isGroup && partner?.bio && (
          <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {partner.bio}
          </p>
        )}

        {isGroup && isAdmin && !editingGroupName && (
          <button
            type="button"
            onClick={() => {
              setGroupNameDraft(conversation.groupName || '');
              setEditingGroupName(true);
            }}
            className="mt-2 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
          >
            Edit group name
          </button>
        )}
      </div>

      {/* Quick Actions */}
      <div className="p-3 grid grid-cols-2 gap-2 border-b border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={handleToggleMute}
          className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          {isMuted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
          {isMuted ? 'Unmute' : 'Mute'}
        </button>
        <button
          type="button"
          onClick={onToggleSearchInChat}
          className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5" />
          Search
        </button>
      </div>

      {/* Customize Chat (Theme, Quick Emoji, Nicknames) */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 mb-2.5">
            <Palette className="w-3.5 h-3.5" />
            <span>Chat Theme</span>
          </div>
          <div className="flex items-center gap-2">
            {Object.values(CHAT_THEMES).map((t) => {
              const selected = activeThemeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  title={t.name}
                  aria-label={`Set theme ${t.name}`}
                  onClick={() =>
                    updateConversationCustomization({
                      conversationId: conversation.id,
                      themeId: t.id,
                    }).catch((e) => showToast('Could not update theme', 'error', e.message))
                  }
                  style={{ backgroundColor: t.swatch }}
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-white transition-transform cursor-pointer ${
                    selected ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#0E1525] ring-slate-900 dark:ring-white scale-105' : 'hover:scale-105 opacity-85 hover:opacity-100'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
            Quick Reaction Emoji
          </p>
          <div className="flex items-center gap-1.5">
            {QUICK_EMOJI_CHOICES.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() =>
                  updateConversationCustomization({
                    conversationId: conversation.id,
                    quickEmoji: emoji,
                  }).catch((e) => showToast('Error', 'error', e.message))
                }
                className={`w-8 h-8 rounded-lg flex items-center justify-center text-base transition-colors cursor-pointer ${
                  activeQuickEmoji === emoji
                    ? 'bg-[#1D4ED8]/15 ring-1 ring-[#1D4ED8]'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Nicknames */}
        <div>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
            Nicknames
          </p>
          <div className="space-y-1.5">
            {conversation.participants.map((uid) => {
              const p = uid === currentUser.uid ? currentUser : profilesMap[uid];
              const currentNick = conversation.nicknames?.[uid] || '';
              const isEditing = editingNickUid === uid;
              return (
                <div key={uid} className="flex items-center justify-between gap-2 text-xs">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 w-full">
                      <input
                        type="text"
                        autoFocus
                        maxLength={40}
                        value={nickDraft}
                        onChange={(e) => setNickDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveNickname(uid);
                          if (e.key === 'Escape') setEditingNickUid(null);
                        }}
                        placeholder={p?.displayName || 'Nickname'}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#1D4ED8]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNickname(uid)}
                        className="p-1.5 rounded-lg bg-[#1D4ED8] text-white cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {currentNick || p?.displayName || 'Member'}
                          {uid === currentUser.uid ? ' (You)' : ''}
                        </p>
                        {currentNick && (
                          <p className="text-[11px] text-slate-400 truncate">
                            {p?.displayName}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNickUid(uid);
                          setNickDraft(currentNick);
                        }}
                        title="Edit nickname"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#1D4ED8] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Group Members Section */}
      {isGroup && (
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Members ({conversation.participants.length})
            </h4>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  const next = !showAddMember;
                  setShowAddMember(next);
                  if (next) handleSearchAddMembers('');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </button>
            )}
          </div>

          {showAddMember && isAdmin && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 space-y-2 bg-[#F4F6FA] dark:bg-[#090D16]">
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => handleSearchAddMembers(e.target.value)}
                placeholder="Search username..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1525] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <div className="max-h-36 overflow-y-auto space-y-1">
                {searchResults.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={async () => {
                      await addGroupMember({
                        conversationId: conversation.id,
                        actorUid: currentUser.uid,
                        actorName: currentUser.displayName,
                        targetUid: u.uid,
                        groupName: conversation.groupName || 'Group Chat',
                      });
                      setShowAddMember(false);
                      showToast(`Added ${u.displayName}`, 'success');
                    }}
                    className="w-full flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs cursor-pointer"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {u.displayName} (@{u.username})
                    </span>
                    <span className="text-[#1D4ED8] font-semibold">Add</span>
                  </button>
                ))}
                {searchResults.length === 0 && (
                  <p className="text-[11px] text-slate-500 text-center py-2">No users available.</p>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {conversation.participants.map((uid) => {
              const p = uid === currentUser.uid ? currentUser : profilesMap[uid];
              const memberIsAdmin = conversation.adminIds.includes(uid);
              return (
                <div key={uid} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={p?.avatar} name={p?.displayName || uid} size="xs" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {p?.displayName || 'Member'}
                        {uid === currentUser.uid ? ' (You)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {memberIsAdmin ? 'Admin' : 'Member'}
                      </p>
                    </div>
                  </div>
                  {isAdmin && uid !== currentUser.uid && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setGroupAdminRole(conversation.id, uid, !memberIsAdmin).then(() =>
                            showToast(
                              memberIsAdmin ? 'Removed admin role' : 'Promoted to admin',
                              'info'
                            )
                          )
                        }
                        title={memberIsAdmin ? 'Demote admin' : 'Make admin'}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#1D4ED8] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          removeGroupMember(conversation.id, uid).then(() =>
                            showToast('Member removed', 'info')
                          )
                        }
                        title="Remove member"
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Shared Media / Files / Links */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4F6FA] dark:bg-[#090D16] mb-3">
          {(['media', 'files', 'links'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSharedTab(t)}
              className={`py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                sharedTab === t
                  ? 'bg-white dark:bg-[#0E1525] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {sharedTab === 'media' && (
          sharedMedia.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No shared photos or videos yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {sharedMedia.slice(0, 9).map((item, idx) => (
                <button
                  key={`${item.storagePath}-${idx}`}
                  type="button"
                  onClick={() => onOpenLightbox(item.url, item.name, item.kind === 'video' ? 'video' : 'image')}
                  className="relative aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 cursor-pointer group"
                >
                  {item.kind === 'image' ? (
                    <img
                      src={item.url}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <>
                      <video src={item.url} className="w-full h-full object-cover" />
                      <span className="absolute inset-0 bg-black/30 flex items-center justify-center text-white">
                        <Play className="w-5 h-5 fill-white" />
                      </span>
                    </>
                  )}
                </button>
              ))}
            </div>
          )
        )}

        {sharedTab === 'files' && (
          sharedFiles.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No shared documents yet.</p>
          ) : (
            <div className="space-y-2">
              {sharedFiles.slice(0, 8).map((file, idx) => (
                <a
                  key={`${file.storagePath}-${idx}`}
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={file.name}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {file.name}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {formatFileSize(file.size)}
                      </p>
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          )
        )}

        {sharedTab === 'links' && (
          sharedLinks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No shared links yet.</p>
          ) : (
            <div className="space-y-2">
              {sharedLinks.slice(0, 10).map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-xs text-[#1D4ED8] dark:text-blue-400"
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{url}</span>
                </a>
              ))}
            </div>
          )
        )}
      </div>

      {/* Danger Zone */}
      <div className="p-4 space-y-2">
        {!isGroup && partner && (
          <button
            type="button"
            onClick={handleToggleBlock}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
          >
            <Ban className="w-4 h-4" />
            {isBlocked ? 'Unblock User' : 'Block User'}
          </button>
        )}

        {isGroup && (
          <button
            type="button"
            onClick={() => setConfirmLeaveOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Leave Group
          </button>
        )}

        {(!isGroup || isAdmin) && (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete Conversation
          </button>
        )}
      </div>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Conversation"
        description="This permanently removes the conversation thread. Are you sure you want to continue?"
        confirmLabel="Delete"
        danger
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <ConfirmModal
        open={confirmLeaveOpen}
        title="Leave Group"
        description="You will stop receiving messages from this group unless an admin adds you back."
        confirmLabel="Leave Group"
        danger
        loading={busy}
        onConfirm={handleLeaveGroup}
        onCancel={() => setConfirmLeaveOpen(false)}
      />

      <AvatarCropModal
        file={pendingGroupAvatarFile}
        title="Crop & Resize Group Photo"
        onCancel={() => setPendingGroupAvatarFile(null)}
        onPickAnother={() => groupAvatarInputRef.current?.click()}
        onConfirm={handleConfirmGroupAvatar}
      />
    </aside>
  );
}
