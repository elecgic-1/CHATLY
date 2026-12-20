import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Users } from 'lucide-react';
import { Avatar } from '../../components/common/Avatar';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchGroupInvitePreview,
  joinGroupByInviteCode,
} from '../../services/conversations/conversationService';
import type { GroupInviteRecord } from '../../types/chatly';

export default function JoinGroupPage() {
  const { inviteCode = '' } = useParams<{ inviteCode: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [invite, setInvite] = useState<GroupInviteRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetchGroupInvitePreview(inviteCode)
      .then((record) => {
        if (!active) return;
        setInvite(record);
        if (!record) {
          setErrorMsg(t('join.invalidOrExpired'));
        }
      })
      .catch(() => {
        if (active) setErrorMsg(t('join.invalidOrExpired'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [inviteCode, t]);

  const handleJoin = async () => {
    if (!profile || !invite || joining) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      const conversationId = await joinGroupByInviteCode({
        inviteCode,
        uid: profile.uid,
        displayName: profile.displayName || profile.username || 'Member',
      });
      showToast(t('join.joinedToast', { name: invite.groupName }), 'success');
      navigate(`/chat/${conversationId}`, { replace: true });
    } catch (err: unknown) {
      const code = (err as Error)?.message || '';
      if (code === 'INVITE_BANNED' || code === 'INVITE_BLOCKED_OR_INVALID') {
        setErrorMsg(t('join.bannedOrInvalid'));
      } else if (code === 'INVITE_INVALID') {
        setErrorMsg(t('join.invalidOrExpired'));
      } else {
        setErrorMsg((err as Error)?.message || t('join.failed'));
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#ECECE8] dark:bg-[#090908] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-6 sm:p-8 shadow-xl space-y-6 animate-chatly-in">
        <div className="flex items-center justify-between">
          <ChatlyLogo size="sm" />
          <Link
            to="/chat"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('join.backToInbox')}</span>
          </Link>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#6E6E68] dark:text-[#9A9A92]">
            <Loader2 className="w-6 h-6 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
            <p className="text-xs font-medium">{t('join.checking')}</p>
          </div>
        ) : !invite || errorMsg ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0]">
                {t('join.unavailableTitle')}
              </h1>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] leading-relaxed">
                {errorMsg || t('join.invalidOrExpired')}
              </p>
            </div>
            <Link
              to="/chat"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] text-white dark:text-[#141413] text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              {t('join.backToInbox')}
            </Link>
          </div>
        ) : (
          <div className="text-center space-y-5">
            <div className="flex flex-col items-center">
              <Avatar
                src={invite.groupAvatar}
                name={invite.groupName}
                size="xl"
                isGroup
              />
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-[#2563EB] dark:text-[#60A5FA]">
                {t('join.inviteLabel')}
              </p>
              <h1 className="mt-1 font-display text-xl font-semibold text-[#141413] dark:text-[#F5F4F0] break-words max-w-full">
                {invite.groupName}
              </h1>
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                <Users className="w-3.5 h-3.5" />
                <span>{t('chat.membersCount', { count: invite.memberCount })}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={joining || !profile}
              onClick={handleJoin}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {joining && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{joining ? t('join.joining') : t('join.joinBtn')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
