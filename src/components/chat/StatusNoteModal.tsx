import React, { useEffect, useState } from 'react';
import { MessageCircleHeart, X } from 'lucide-react';

interface StatusNoteModalProps {
  open: boolean;
  currentNote: string;
  onSave: (note: string) => Promise<void>;
  onClose: () => void;
}

const PRESET_NOTES = [
  'Working on something new',
  'Free to chat',
  'Grabbing coffee',
  'In a focus sprint',
  'Listening to music',
];

export function StatusNoteModal({ open, currentNote, onSave, onClose }: StatusNoteModalProps) {
  const [note, setNote] = useState(currentNote);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNote(currentNote);
  }, [currentNote, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(note.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await onSave('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={() => !saving && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0C0B]/65 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#181816] shadow-2xl animate-chatly-in"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div className="flex items-center gap-2.5">
            <MessageCircleHeart className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
            <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0]">
              Share a 24h Note
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close note dialog"
            className="p-1.5 rounded-lg text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">
                What is on your mind?
              </label>
              <span className="text-xs font-mono text-[#9A9A92] tabular-nums">
                {note.length}/60
              </span>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={60}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Share a quick thought for 24 hours..."
              className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_NOTES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNote(preset)}
                className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E0] dark:border-[#2C2C28] text-xs text-[#6E6E68] dark:text-[#D5D4CE] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {currentNote ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleClear}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Remove note
              </button>
            ) : (
              <span className="text-xs text-[#9A9A92]">Visible in Active strip</span>
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-sm font-medium text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !note.trim()}
                className="px-5 py-2 rounded-xl bg-[#2563EB] dark:bg-[#3B82F6] hover:opacity-90 text-white text-sm font-medium transition-opacity disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {saving ? 'Sharing...' : 'Share Note'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
