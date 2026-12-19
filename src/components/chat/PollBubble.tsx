import { useState } from 'react';
import { BarChart3, Check } from 'lucide-react';
import type { MessagePoll, UserPublicProfile } from '../../types/chatly';
import { useLanguage } from '../../contexts/LanguageContext';

interface PollBubbleProps {
  poll: MessagePoll;
  currentUid: string;
  profilesMap: Record<string, UserPublicProfile>;
  isMine: boolean;
  onVote: (optionId: string) => Promise<void>;
}

export function PollBubble({ poll, currentUid, profilesMap, isMine, onVote }: PollBubbleProps) {
  const { t } = useLanguage();
  const [votingOptionId, setVotingOptionId] = useState<string | null>(null);

  const uniqueVoters = new Set<string>();
  for (const opt of poll.options) {
    for (const uid of opt.votes || []) {
      uniqueVoters.add(uid);
    }
  }
  const totalVoters = uniqueVoters.size;

  const handleVote = async (optionId: string) => {
    if (votingOptionId) return;
    setVotingOptionId(optionId);
    try {
      await onVote(optionId);
    } finally {
      setVotingOptionId(null);
    }
  };

  return (
    <div className="min-w-[240px] sm:min-w-[280px] space-y-2.5 py-0.5">
      <div className="flex items-start gap-2">
        <BarChart3 className={`w-4 h-4 mt-0.5 shrink-0 ${isMine ? 'text-white/85' : 'text-[#2563EB] dark:text-[#60A5FA]'}`} />
        <div>
          <p className="text-sm font-semibold leading-snug">{poll.question}</p>
          <p className={`text-[11px] mt-0.5 ${isMine ? 'text-white/75' : 'text-[#6E6E68] dark:text-[#9A9A92]'}`}>
            {poll.allowMultiple ? t('poll.multiChoice') : t('poll.singleChoice')} ·{' '}
            <span className="tabular-nums font-mono">{totalVoters}</span>{' '}
            {totalVoters === 1 ? t('poll.voteWord') : t('poll.votesWord')}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const votes = opt.votes || [];
          const votedByMe = votes.includes(currentUid);
          const pct = totalVoters > 0 ? Math.round((votes.length / totalVoters) * 100) : 0;
          const voterNames = votes
            .map((uid) => (uid === currentUid ? t('cw.you') : profilesMap[uid]?.displayName || t('cw.member')))
            .join(', ');

          return (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(votingOptionId)}
              onClick={() => handleVote(opt.id)}
              title={voterNames || t('poll.clickToVote')}
              className={`relative w-full text-left rounded-xl overflow-hidden border px-3 py-2 transition-colors cursor-pointer ${
                isMine
                  ? votedByMe
                    ? 'border-white/60 bg-white/15'
                    : 'border-white/25 bg-white/5 hover:bg-white/10'
                  : votedByMe
                    ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/6 dark:bg-[#60A5FA]/10'
                    : 'border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#111110] hover:border-[#C8C8C0] dark:hover:border-[#3D3D37]'
              }`}
            >
              <div
                style={{ width: `${pct}%` }}
                className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                  isMine ? 'bg-white/15' : 'bg-[#2563EB]/12 dark:bg-[#60A5FA]/20'
                }`}
              />
              <div className="relative flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 min-w-0 font-medium">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                      isMine
                        ? votedByMe
                          ? 'border-white bg-white text-[#141413]'
                          : 'border-white/50'
                        : votedByMe
                          ? 'border-[#2563EB] bg-[#2563EB] dark:border-[#60A5FA] dark:bg-[#3B82F6] text-white'
                          : 'border-[#C8C8C0] dark:border-[#44443E]'
                    }`}
                  >
                    {votedByMe && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className="truncate">{opt.text}</span>
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
                    isMine ? 'text-white/85' : 'text-[#6E6E68] dark:text-[#9A9A92]'
                  }`}
                >
                  {votes.length} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
