import { useState } from 'react';
import { BarChart3, Check } from 'lucide-react';
import type { MessagePoll, UserPublicProfile } from '../../types/chatly';

interface PollBubbleProps {
  poll: MessagePoll;
  currentUid: string;
  profilesMap: Record<string, UserPublicProfile>;
  isMine: boolean;
  onVote: (optionId: string) => Promise<void>;
}

export function PollBubble({ poll, currentUid, profilesMap, isMine, onVote }: PollBubbleProps) {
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
        <BarChart3 className={`w-4 h-4 mt-0.5 shrink-0 ${isMine ? 'text-white/85' : 'text-[#1D4ED8] dark:text-blue-400'}`} />
        <div>
          <p className="text-sm font-semibold leading-snug">{poll.question}</p>
          <p className={`text-[11px] mt-0.5 ${isMine ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'}`}>
            {poll.allowMultiple ? 'Multiple choice' : 'Single choice'} ·{' '}
            <span className="tabular-nums">{totalVoters}</span> {totalVoters === 1 ? 'vote' : 'votes'}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const votes = opt.votes || [];
          const votedByMe = votes.includes(currentUid);
          const pct = totalVoters > 0 ? Math.round((votes.length / totalVoters) * 100) : 0;
          const voterNames = votes
            .map((uid) => (uid === currentUid ? 'You' : profilesMap[uid]?.displayName || 'Member'))
            .join(', ');

          return (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(votingOptionId)}
              onClick={() => handleVote(opt.id)}
              title={voterNames || 'Click to vote'}
              className={`relative w-full text-left rounded-xl overflow-hidden border px-3 py-2 transition-colors cursor-pointer ${
                isMine
                  ? votedByMe
                    ? 'border-white/60 bg-white/15'
                    : 'border-white/25 bg-white/5 hover:bg-white/10'
                  : votedByMe
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090D16] hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div
                style={{ width: `${pct}%` }}
                className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                  isMine ? 'bg-white/15' : 'bg-[#1D4ED8]/12 dark:bg-blue-500/20'
                }`}
              />
              <div className="relative flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 min-w-0 font-medium">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                      isMine
                        ? votedByMe
                          ? 'border-white bg-white text-[#1D4ED8]'
                          : 'border-white/50'
                        : votedByMe
                          ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                          : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {votedByMe && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className="truncate">{opt.text}</span>
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
                    isMine ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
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
