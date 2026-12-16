import { useEffect, useState } from 'react';
import { Search, MessageSquare, X, Loader2, UserSearch } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { searchUsers } from '../../services/users/userService';
import type { UserPublicProfile } from '../../types/chatly';

interface UserSearchPanelProps {
  currentUid: string;
  onStartChat: (user: UserPublicProfile) => Promise<void>;
  onClose?: () => void;
  embedded?: boolean;
}

export function UserSearchPanel({
  currentUid,
  onStartChat,
  onClose,
  embedded = false,
}: UserSearchPanelProps) {
  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState<UserPublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingUid, setStartingUid] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const users = await searchUsers(queryText, currentUid);
        if (!cancelled) {
          setResults(users);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [queryText, currentUid]);

  const handleMessageClick = async (user: UserPublicProfile) => {
    setStartingUid(user.uid);
    try {
      await onStartChat(user);
    } finally {
      setStartingUid(null);
    }
  };

  const content = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <UserSearch className="w-5 h-5 text-[#2563EB]" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Find People
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user search"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-4 border-b border-slate-100 dark:border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search by username or display name..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 max-h-[420px]">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Searching directory...
          </div>
        ) : results.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No users found matching &ldquo;{queryText}&rdquo;.
          </div>
        ) : (
          results.map((user) => {
            const showOnline = user.privacyOnlineStatus !== 'nobody' && user.isOnline;
            return (
              <div
                key={user.uid}
                className="flex items-center justify-between gap-3 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={user.avatar}
                    name={user.displayName}
                    size="md"
                    isOnline={showOnline}
                    showPresence
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      @{user.username}
                      {user.bio ? ` · ${user.bio}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleMessageClick(user)}
                  disabled={startingUid === user.uid}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors shrink-0 disabled:opacity-60 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  {startingUid === user.uid ? 'Opening...' : 'Message'}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {content}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        {content}
      </div>
    </div>
  );
}
