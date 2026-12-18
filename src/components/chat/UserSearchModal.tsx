import { useEffect, useState } from 'react';
import { Search, MessageSquare, X, Loader2, UserSearch, AlertCircle } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { isStatusNoteActive, searchUsers } from '../../services/users/userService';
import type { UserPublicProfile } from '../../types/chatly';

interface UserSearchPanelProps {
  currentUid: string;
  initialQuery?: string;
  onStartChat: (user: UserPublicProfile) => Promise<void>;
  onClose?: () => void;
  embedded?: boolean;
}

export function UserSearchPanel({
  currentUid,
  initialQuery = '',
  onStartChat,
  onClose,
  embedded = false,
}: UserSearchPanelProps) {
  const [queryText, setQueryText] = useState(initialQuery);
  const [results, setResults] = useState<UserPublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState('');
  const [startingUid, setStartingUid] = useState<string | null>(null);

  useEffect(() => {
    setQueryText(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!onClose || embedded) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, embedded]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSearchError('');
    const timer = window.setTimeout(async () => {
      try {
        const users = await searchUsers(queryText, currentUid);
        if (!cancelled) {
          setResults(users);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setResults([]);
          const rawMsg = (err as Error)?.message || 'Unable to load people right now.';
          let displayMsg = rawMsg;
          if (rawMsg.startsWith('{')) {
            try {
              const parsed = JSON.parse(rawMsg) as { error?: string };
              displayMsg =
                parsed.error || 'Could not search directory. Please refresh and try again.';
            } catch {
              displayMsg = 'Could not search directory. Please refresh and try again.';
            }
          }
          setSearchError(displayMsg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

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

  const trimmedQuery = queryText.trim();

  const content = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <UserSearch className="w-5 h-5 text-[#1D4ED8] dark:text-blue-400" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Find People
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user search"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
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
            placeholder="Type a few letters of a name or @username..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F6FA] dark:bg-[#090D16] pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {trimmedQuery
            ? `Showing matching people (${results.length})`
            : 'Type a few letters to filter, or pick someone from the list below.'}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 max-h-[420px]">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Searching directory...
          </div>
        ) : searchError ? (
          <div className="m-2 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{searchError}</span>
          </div>
        ) : results.length === 0 ? (
          <div className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
            {trimmedQuery
              ? `No users found matching "${trimmedQuery}".`
              : 'No other users have completed their CHATLY profile yet.'}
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
                    hasNote={isStatusNoteActive(user)}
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors shrink-0 disabled:opacity-60 cursor-pointer"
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
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] overflow-hidden">
        {content}
      </div>
    );
  }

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
        {content}
      </div>
    </div>
  );
}
