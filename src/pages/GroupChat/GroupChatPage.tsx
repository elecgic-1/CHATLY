import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, Plus, MessageSquare, LogOut } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { Avatar } from '../../components/common/Avatar';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { CreateGroupModal } from '../../components/chat/CreateGroupModal';
import { GroupOwnershipModal } from '../../components/chat/GroupOwnershipModal';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import {
  leaveGroup,
  subscribeUserConversations,
} from '../../services/conversations/conversationService';
import type { Conversation } from '../../types/chatly';
import { formatConversationTime } from '../../utils/validation';

export default function GroupChatPage() {
  const navigate = useNavigate();
  const { profile, ownerUid } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [groups, setGroups] = useState<Conversation[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<Conversation | null>(null);
  const [ownerLeaveTarget, setOwnerLeaveTarget] = useState<Conversation | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    return subscribeUserConversations(
      profile.uid,
      (convs) => {
        setGroups(convs.filter((c) => c.type === 'group'));
      },
      ownerUid || undefined
    );
  }, [profile?.uid, ownerUid]);

  if (!profile) return null;

  const handleConfirmLeave = async () => {
    if (!leaveTarget) return;
    setLeaving(true);
    try {
      await leaveGroup(leaveTarget.id, profile.uid, profile.displayName);
      setLeaveTarget(null);
      showToast(t('det.leftGroup'), 'info');
    } catch (err: unknown) {
      showToast(t('det.leaveGroupFailed'), 'error', (err as Error).message);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('common.backToMessages')}
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <div className="flex items-end justify-between gap-4 mb-6 pb-3 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              {t('groups.title')}
            </h1>
            <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] mt-1">
              {t('groups.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t('groups.create')}
          </button>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-12 text-center">
            <Users className="w-10 h-10 text-[#2563EB] dark:text-[#60A5FA] mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0] mb-1">
              {t('groups.empty')}
            </h2>
            <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] mb-5">
              {t('groups.emptyDesc')}
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {t('groups.create')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {groups.map((group) => (
              <div
                key={group.id}
                className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-5 flex items-center justify-between gap-4 hover:border-[#C8C8C0] dark:hover:border-[#3A3A35] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar
                    src={group.groupAvatar}
                    name={group.groupName}
                    size="lg"
                    isGroup
                  />
                  <div className="min-w-0">
                    <h3 className="font-display font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                      {group.groupName || t('chat.groupChat')}
                    </h3>
                    <p className="font-mono text-xs text-[#6E6E68] dark:text-[#9A9A92] tabular-nums">
                      {t('chat.membersCount', { count: group.participants.length })} ·{' '}
                      {formatConversationTime(group.lastMessageAt || group.updatedAt)}
                    </p>
                    {group.lastMessageText && (
                      <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] truncate mt-1">
                        {group.lastMessageText}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/chat/${group.id}`)}
                    className="p-2.5 rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB] hover:text-white transition-colors cursor-pointer"
                    title={t('chat.openConversation')}
                    aria-label={group.groupName || t('chat.groupChat')}
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (group.createdBy === profile.uid && group.participants.length > 1) {
                        setOwnerLeaveTarget(group);
                      } else {
                        setLeaveTarget(group);
                      }
                    }}
                    className="p-2.5 rounded-xl border border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                    title={t('details.leaveGroup')}
                    aria-label={t('details.leaveGroup')}
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <CreateGroupModal
        open={createOpen}
        currentUid={profile.uid}
        currentDisplayName={profile.displayName}
        onCreated={(id) => {
          setCreateOpen(false);
          navigate(`/chat/${id}`);
        }}
        onClose={() => setCreateOpen(false)}
      />

      <ConfirmModal
        open={Boolean(leaveTarget)}
        title={t('details.leaveTitle')}
        description={t('det.leaveConfirmDesc')}
        confirmLabel={t('details.leaveGroup')}
        danger
        loading={leaving}
        onConfirm={handleConfirmLeave}
        onCancel={() => setLeaveTarget(null)}
      />

      {ownerLeaveTarget && (
        <GroupOwnershipModal
          open={Boolean(ownerLeaveTarget)}
          mode="leave"
          conversation={ownerLeaveTarget}
          currentUid={profile.uid}
          currentDisplayName={profile.displayName}
          onSuccess={() => setOwnerLeaveTarget(null)}
          onClose={() => setOwnerLeaveTarget(null)}
        />
      )}
    </div>
  );
}
