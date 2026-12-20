import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Clock, LogOut, MessageSquareWarning } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { logoutCurrentUser } from '../../services/auth/authService';
import {
  formatDeletionRemaining,
  isDeletionExpired,
} from '../../services/users/accountDeletionService';
import type { AccountDeletionRecord } from '../../types/chatly';

interface DeletionNoticeModalProps {
  record: AccountDeletionRecord | null;
  dismissed: boolean;
  onDismiss: () => void;
}

export function DeletionNoticeModal({
  record,
  dismissed,
  onDismiss,
}: DeletionNoticeModalProps) {
  const { t, language } = useLanguage();
  const isVi = language === 'vi';
  const [, setTick] = useState(0);

  const shouldShow = Boolean(
    record && !record.purged && !isDeletionExpired(record) && !dismissed
  );

  useEffect(() => {
    if (!shouldShow) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [shouldShow]);

  if (!shouldShow || !record || typeof document === 'undefined') return null;

  const isAdminInitiated = record.deletedBy === 'admin';
  const remaining = formatDeletionRemaining(record, isVi);
  const scheduledDateStr =
    record.scheduledDeleteAt && typeof record.scheduledDeleteAt.toDate === 'function'
      ? record.scheduledDeleteAt
          .toDate()
          .toLocaleString(isVi ? 'vi-VN' : 'en-US', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
      : '—';

  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-deletion-notice-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#FFFFFF] dark:bg-[#161614] p-6 shadow-2xl space-y-4 animate-chatly-in"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="account-deletion-notice-title"
              className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0]"
            >
              {isAdminInitiated ? t('del.popupTitleAdmin') : t('del.popupTitleSelf')}
            </h2>
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mt-0.5">
              {isAdminInitiated ? t('del.popupSubtitleAdmin') : t('del.popupSubtitleSelf')}
            </p>
          </div>
        </div>

        {/* Countdown & Scheduled Time */}
        <div className="rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#0F0F0E] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#6E6E68] dark:text-[#9A9A92] min-w-0">
            <Clock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium text-[#141413] dark:text-[#F5F4F0]">
                {t('del.scheduledAtLabel')}
              </p>
              <p className="font-mono text-[11px] truncate">{scheduledDateStr}</p>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0 tabular-nums">
            {remaining}
          </span>
        </div>

        {/* Admin Message Callout */}
        {isAdminInitiated && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <MessageSquareWarning className="w-3.5 h-3.5 shrink-0" />
              <span>{t('del.adminMessageLabel')}</span>
            </div>
            <p className="text-xs text-[#141413] dark:text-[#F5F4F0] whitespace-pre-wrap break-words leading-relaxed">
              {record.reason?.trim() || t('del.adminDefaultMessage')}
            </p>
          </div>
        )}

        <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] leading-relaxed">
          {t('del.consequenceDesc')}
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => logoutCurrentUser()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('common.signOut')}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-2.5 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] hover:bg-[#2563EB] dark:hover:bg-[#3B82F6] text-white dark:text-[#141413] dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {t('del.continueUsing')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
