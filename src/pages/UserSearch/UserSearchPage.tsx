import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { UserSearchPanel } from '../../components/chat/UserSearchModal';
import { useAuth } from '../../contexts/AuthContext';
import { getOrCreateDirectConversation } from '../../services/conversations/conversationService';

export default function UserSearchPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16]">
      <header className="border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525]">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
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

      <main className="max-w-3xl mx-auto px-6 py-8">
        <UserSearchPanel
          currentUid={profile.uid}
          embedded
          onStartChat={async (user) => {
            const convId = await getOrCreateDirectConversation(profile.uid, user.uid);
            navigate(`/chat/${convId}`);
          }}
        />
      </main>
    </div>
  );
}
