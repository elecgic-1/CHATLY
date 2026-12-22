import { createPortal } from 'react-dom';
import { History, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ChatMessage } from '../../types/chatly';

interface EditHistoryModalProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export function EditHistoryModal({ message, onClose }: EditHistoryModalProps) {
  const { t, language } = useLanguage();
  if (!message) return null;

  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  const formatTs = (ms: number | null | undefined) => {
    if (!ms) return '';
    return new Date(ms).toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const previousVersions = [...(message.editHistory || [])].reverse();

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
              <History className="w-4 h-4" />
            </span>
            <h2 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
              {t('editHistory.title')}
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

        <div className="p-5 max-h-[65vh] overflow-y-auto space-y-3">
          {/* Current version */}
          <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/5 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {t('editHistory.currentVersion')}
              </span>
              <span className="font-mono text-[#6E6E68] dark:text-[#9A9A92] tabular-nums">
                {formatTs(message.editedAt?.toMillis?.() ?? message.updatedAt?.toMillis?.())}
              </span>
            </div>
            <p className="text-sm text-[#141413] dark:text-[#F5F4F0] whitespace-pre-wrap break-words">
              {message.content}
            </p>
          </div>

          {previousVersions.length === 0 ? (
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] text-center py-4">
              {t('editHistory.empty')}
            </p>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92]">
                {t('editHistory.previousVersions')} ({previousVersions.length})
              </p>
              {previousVersions.map((entry, idx) => (
                <div
                  key={`${entry.editedAt}-${idx}`}
                  className="rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#0C0C0B] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E68] dark:text-[#9A9A92]">
                    <span className="font-medium">
                      {t('editHistory.versionLabel', { num: previousVersions.length - idx })}
                    </span>
                    <span className="font-mono tabular-nums">{formatTs(entry.editedAt)}</span>
                  </div>
                  <p className="text-sm text-[#141413] dark:text-[#E5E4DE] whitespace-pre-wrap break-words">
                    {entry.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
