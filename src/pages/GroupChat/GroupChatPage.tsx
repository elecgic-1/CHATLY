import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, Plus, MessageSquare } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { Avatar } from '../../components/common/Avatar';
import { CreateGroupModal } from '../../components/chat/CreateGroupModal';
import { useAuth } from '../../contexts/AuthContext';
import { subscribeUserConversations } from '../../services/conversations/conversationService';
import type { Conversation } from '../../types/chatly';
import { formatConversationTime } from '../../utils/validation';

export default function GroupChatPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [groups, setGroups] = useState<Conversation[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!profile) return;
    return subscribeUserConversations(profile.uid, (convs) => {
      setGroups(convs.filter((c) => c.type === 'group'));
    });
  }, [profile?.uid]);

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Messages
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Group Chats
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Manage your group conversations and start new rooms.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Group
          </button>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-12 text-center">
            <Users className="w-10 h-10 text-[#0D9488] dark:text-[#2DD4BF] mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold mb-1">No group chats yet</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              Create a group room to collaborate with multiple friends or teammates.
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold cursor-pointer"
            >
              Start a Group
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {groups.map((group) => (
              <div
                key={group.id}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar
                    src={group.groupAvatar}
                    name={group.groupName}
                    size="lg"
                    isGroup
                  />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-slate-900 dark:text-white truncate">
                      {group.groupName || 'Group Chat'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {group.participants.length} members ·{' '}
                      {formatConversationTime(group.lastMessageAt || group.updatedAt)}
                    </p>
                    {group.lastMessageText && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-1">
                        {group.lastMessageText}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/chat/${group.id}`)}
                  className="p-2.5 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400 hover:bg-[#1D4ED8] hover:text-white transition-colors shrink-0 cursor-pointer"
                  aria-label={`Open ${group.groupName}`}
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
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
    </div>
  );
}
