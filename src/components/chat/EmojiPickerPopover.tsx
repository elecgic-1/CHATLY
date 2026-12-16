import { useState } from 'react';
import { Search } from 'lucide-react';

const EMOJI_GROUPS: Record<string, string[]> = {
  Popular: ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉', '👏', '💯', '✨', '🚀'],
  Smileys: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😋', '😎', '🤓', '🥳', '🤔', '🤗', '😴', '🤯', '😭'],
  Gestures: ['👋', '🤚', '✋', '👌', '🤌', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '👍', '👎', '✊', '👊', '🙌', '🤝', '💪'],
  Objects: ['💬', '📎', '📷', '🎥', '📞', '🎧', '💻', '📱', '📅', '📌', '✅', '⚡', '🌟', '☕', '🍕', '🎵'],
};

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onClose?: () => void;
}

export function EmojiPickerPopover({ onSelect, onClose }: EmojiPickerPopoverProps) {
  const [activeTab, setActiveTab] = useState<string>('Popular');
  const [filter, setFilter] = useState('');

  const allEmojis = Object.values(EMOJI_GROUPS).flat();
  const visibleEmojis = filter.trim() ? allEmojis : EMOJI_GROUPS[activeTab] || [];

  return (
    <div className="w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 z-40">
      <div className="relative mb-2.5">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter emojis..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
        />
      </div>

      {!filter.trim() && (
        <div className="flex items-center gap-1 mb-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
          {Object.keys(EMOJI_GROUPS).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                activeTab === tab
                  ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-6 gap-1 max-h-44 overflow-y-auto">
        {visibleEmojis.map((emoji, idx) => (
          <button
            key={`${emoji}-${idx}`}
            type="button"
            onClick={() => {
              onSelect(emoji);
              onClose?.();
            }}
            className="h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-lg transition-transform active:scale-95 cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
