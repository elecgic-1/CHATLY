import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { UserSearchPanel } from '../../components/chat/UserSearchModal';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { getOrCreateDirectConversation } from '../../services/conversations/conversationService';

export default function UserSearchPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const initialQuery = searchParams.get('add') || '';

  if (!profile) return null;

  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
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

      <main className="max-w-3xl mx-auto px-6 py-8">
        <UserSearchPanel
          currentUid={profile.uid}
          initialQuery={initialQuery}
          embedded
          onStartChat={async (user) => {
            try {
              const convId = await getOrCreateDirectConversation(profile.uid, user.uid);
              navigate(`/chat/${convId}`);
            } catch (err: unknown) {
              const msg = (err as Error)?.message || '';
              showToast(
                t('friends.messagesRestrictedBtn'),
                'error',
                msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')
                  ? t('friends.messageFriendsOnly', { name: user.displayName })
                  : msg
              );
            }
          }}
        />
      </main>
    </div>
  );
}
