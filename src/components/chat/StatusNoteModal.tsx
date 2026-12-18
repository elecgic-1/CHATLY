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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] shadow-xl overflow-hidden animate-chatly-in"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <MessageCircleHeart className="w-5 h-5 text-[#0D9488]" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Share a 24h Note
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close note dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                What is on your mind?
              </label>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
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
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090D16] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_NOTES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNote(preset)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:border-[#0D9488] hover:text-[#0D9488] transition-colors cursor-pointer"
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
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Remove note
              </button>
            ) : (
              <span className="text-xs text-slate-400">Visible in Active strip</span>
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !note.trim()}
                className="px-5 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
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
