import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, Clock, Send, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ScheduledMessageRecord } from '../../types/chatly';

interface ScheduleMessageModalProps {
  open: boolean;
  initialContent: string;
  pendingItems: ScheduledMessageRecord[];
  onSchedule: (content: string, sendAtMs: number) => Promise<void>;
  onSendNow: (item: ScheduledMessageRecord) => Promise<void>;
  onCancelScheduled: (scheduledId: string) => Promise<void>;
  onClose: () => void;
}

function toLocalDateTimeInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleMessageModal({
  open,
  initialContent,
  pendingItems,
  onSchedule,
  onSendNow,
  onCancelScheduled,
  onClose,
}: ScheduleMessageModalProps) {
  const { t, language } = useLanguage();
  const [content, setContent] = useState(initialContent);
  const [dateTimeValue, setDateTimeValue] = useState(() =>
    toLocalDateTimeInput(Date.now() + 30 * 60 * 1000)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setContent(initialContent);
      setDateTimeValue(toLocalDateTimeInput(Date.now() + 30 * 60 * 1000));
      setError('');
    }
  }, [open, initialContent]);

  if (!open) return null;

  const applyPreset = (targetMs: number) => {
    setDateTimeValue(toLocalDateTimeInput(targetMs));
    setError('');
  };

  const getTomorrow9am = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d.getTime();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = content.trim();
    if (!clean) {
      setError(t('schedule.emptyError'));
      return;
    }
    const targetMs = new Date(dateTimeValue).getTime();
    if (!Number.isFinite(targetMs) || targetMs < Date.now() + 45_000) {
      setError(t('schedule.pastError'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSchedule(clean, targetMs);
      setContent('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const locale = language === 'vi' ? 'vi-VN' : 'en-US';

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0C0C0B]/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#181816] shadow-2xl overflow-hidden animate-chatly-in"
      >
        <div className="px-5 py-4 border-b border-[#EFEFEC] dark:border-[#242421] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </span>
            <h2 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
              {t('schedule.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92]">
              {t('schedule.messageLabel')}
            </label>
            <textarea
              rows={3}
              maxLength={4000}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setError('');
              }}
              placeholder={t('chat.typePlaceholder')}
              className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-[#2563EB] resize-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92]">
              {t('schedule.timeLabel')}
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset(Date.now() + 15 * 60 * 1000)}
                className="px-2.5 py-1 rounded-lg border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] hover:border-[#2563EB]/50 text-[11px] font-medium cursor-pointer"
              >
                +15m
              </button>
              <button
                type="button"
                onClick={() => applyPreset(Date.now() + 60 * 60 * 1000)}
                className="px-2.5 py-1 rounded-lg border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] hover:border-[#2563EB]/50 text-[11px] font-medium cursor-pointer"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => applyPreset(Date.now() + 3 * 60 * 60 * 1000)}
                className="px-2.5 py-1 rounded-lg border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] hover:border-[#2563EB]/50 text-[11px] font-medium cursor-pointer"
              >
                +3h
              </button>
              <button
                type="button"
                onClick={() => applyPreset(getTomorrow9am())}
                className="px-2.5 py-1 rounded-lg border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] hover:border-[#2563EB]/50 text-[11px] font-medium cursor-pointer"
              >
                {t('schedule.tomorrow9am')}
              </button>
            </div>
            <input
              type="datetime-local"
              value={dateTimeValue}
              onChange={(e) => {
                setDateTimeValue(e.target.value);
                setError('');
              }}
              className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:border-[#2563EB]"
            />
            <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] leading-snug">
              {t('schedule.clientHint')}
            </p>
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-semibold hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || !content.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5" />
              {t('schedule.submitBtn')}
            </button>
          </div>

          {pendingItems.length > 0 && (
            <div className="pt-4 border-t border-[#EFEFEC] dark:border-[#242421] space-y-2.5">
              <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0]">
                {t('schedule.queueTitle')} ({pendingItems.length})
              </p>
              <div className="space-y-2">
                {pendingItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#0C0C0B] p-3 space-y-2"
                  >
                    <p className="text-xs text-[#141413] dark:text-[#F5F4F0] whitespace-pre-wrap break-words">
                      {item.content}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                        {item.sendAt?.toDate?.().toLocaleString(locale, {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSendNow(item)}
                          title={t('schedule.sendNow')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/20 font-medium cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{t('schedule.sendNow')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelScheduled(item.id)}
                          title={t('common.delete')}
                          className="p-1 rounded-lg text-[#9A9A92] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>,
    document.body
  );
}
