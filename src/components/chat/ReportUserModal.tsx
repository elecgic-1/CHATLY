import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flag, Loader2, X } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { REPORT_CATEGORIES, submitUserReport } from '../../services/reports/reportService';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import type { UserPublicProfile, UserReportCategory } from '../../types/chatly';

interface ReportUserModalProps {
  open: boolean;
  reporter: UserPublicProfile;
  target: UserPublicProfile | null;
  conversationId?: string;
  onClose: () => void;
}

export function ReportUserModal({
  open,
  reporter,
  target,
  conversationId,
  onClose,
}: ReportUserModalProps) {
  const { showToast } = useToast();
  const { t } = useLanguage();
  const [category, setCategory] = useState<UserReportCategory>('spam');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setCategory('spam');
      setReason('');
      setError('');
      setSubmitting(false);
    }
  }, [open, target?.uid]);

  if (!open || !target) return null;

  const categoryLabels: Record<UserReportCategory, string> = {
    spam: t('report.catSpam'),
    harassment: t('report.catHarassment'),
    inappropriate: t('report.catInappropriate'),
    scam: t('report.catScam'),
    impersonation: t('report.catImpersonation'),
    other: t('report.catOther'),
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError(t('report.reasonTooShort'));
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await submitUserReport({
        reporter,
        reported: target,
        category,
        reason: trimmed,
        conversationId,
      });
      showToast(
        t('report.submittedTitle'),
        'success',
        t('report.submittedDesc', { name: target.displayName })
      );
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      showToast(
        t('report.submitFailed'),
        'error',
        msg === 'REASON_TOO_SHORT' ? t('report.reasonTooShort') : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-user-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#181816] p-5 sm:p-6 shadow-2xl space-y-4 animate-chatly-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="report-user-modal-title"
                className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0] truncate"
              >
                {t('report.modalTitle')}
              </h2>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                {t('report.modalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-[#85847E] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Reported User Preview */}
        <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#0C0C0B] border border-[#E4E4E0] dark:border-[#282825]">
          <Avatar src={target.avatar} name={target.displayName} size="sm" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
              {target.displayName}
            </p>
            <p className="text-xs font-mono text-[#6E6E68] dark:text-[#9A9A92] truncate">
              @{target.username}
            </p>
          </div>
        </div>

        {/* Category Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92]">
            {t('report.categoryLabel')}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {REPORT_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#141413] text-[#454540] dark:text-[#C8C7C0] hover:bg-[#F7F7F5] dark:hover:bg-[#232320]'
                  }`}
                >
                  {categoryLabels[cat]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Detailed Reason */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="report-reason-input"
              className="text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92]"
            >
              {t('report.reasonLabel')}
            </label>
            <span className="font-mono text-[11px] text-[#85847E] tabular-nums">
              {reason.length}/500
            </span>
          </div>
          <textarea
            id="report-reason-input"
            rows={4}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError('');
            }}
            placeholder={t('report.reasonPlaceholder')}
            className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:border-rose-500 resize-none"
          />
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] cursor-pointer disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Flag className="w-3.5 h-3.5" />
            )}
            {t('report.submitBtn')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
