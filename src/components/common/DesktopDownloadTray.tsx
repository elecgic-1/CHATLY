import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Download,
  FileDown,
  FolderOpen,
  ExternalLink,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

interface DownloadEntry {
  id: string;
  filename: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
}

const MAX_ITEMS = 5;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function DesktopDownloadTray() {
  const { t } = useLanguage();
  const location = useLocation();
  const [items, setItems] = useState<DownloadEntry[]>([]);

  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.chatlyDesktop : undefined;
    if (!bridge?.onDownloadEvent) return;

    const unsubscribe = bridge.onDownloadEvent((payload) => {
      setItems((prev) => {
        const idx = prev.findIndex((item) => item.id === payload.id);
        let next: DownloadEntry[];
        if (idx >= 0) {
          next = [...prev];
          next[idx] = payload;
        } else {
          next = [payload, ...prev];
        }
        if (next.length > MAX_ITEMS) {
          const active = next.filter((item) => item.state === 'progressing');
          const finished = next.filter((item) => item.state !== 'progressing');
          next = [...active, ...finished].slice(0, Math.max(MAX_ITEMS, active.length));
        }
        return next;
      });
    });

    return unsubscribe;
  }, []);

  if (
    typeof window === 'undefined' ||
    !window.chatlyDesktop?.onDownloadEvent ||
    location.pathname.startsWith('/call') ||
    items.length === 0
  ) {
    return null;
  }

  const hasFinished = items.some((item) => item.state !== 'progressing');
  const activeCount = items.filter((item) => item.state === 'progressing').length;

  const dismissItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearFinished = () => {
    setItems((prev) => prev.filter((item) => item.state === 'progressing'));
  };

  return (
    <div
      role="region"
      aria-label={t('downloads.title')}
      className="fixed bottom-4 right-4 z-[90] w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-white/95 dark:bg-[#141413]/95 backdrop-blur-md shadow-xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5]/80 dark:bg-[#1A1A18]/80">
        <div className="flex items-center gap-2 min-w-0">
          <Download
            className={`w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0 ${
              activeCount > 0 ? 'animate-pulse' : ''
            }`}
          />
          <span className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
            {t('downloads.title')}
            {activeCount > 0 ? ` (${activeCount})` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {hasFinished && (
            <button
              type="button"
              onClick={clearFinished}
              className="text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] px-1.5 py-0.5 rounded-md hover:bg-[#EAEAE5] dark:hover:bg-[#252522] transition-colors cursor-pointer"
            >
              {t('downloads.clearDone')}
            </button>
          )}
        </div>
      </div>

      <div className="divide-y divide-[#ECECE8] dark:divide-[#242421] max-h-[280px] overflow-y-auto">
        {items.map((item) => {
          const isProgressing = item.state === 'progressing';
          const isCompleted = item.state === 'completed';
          const isFailed = item.state === 'interrupted';
          const isCancelled = item.state === 'cancelled';
          const percent =
            item.totalBytes > 0
              ? Math.min(100, Math.round((item.receivedBytes / item.totalBytes) * 100))
              : 0;

          return (
            <div key={item.id} className="px-3.5 py-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isCompleted
                        ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                        : isFailed
                          ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          : 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : isFailed ? (
                      <AlertCircle className="w-3.5 h-3.5" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      title={item.filename}
                      className="text-xs font-medium text-[#141413] dark:text-[#F5F4F0] truncate"
                    >
                      {item.filename}
                    </p>
                    <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] mt-0.5">
                      {isProgressing
                        ? item.totalBytes > 0
                          ? `${formatBytes(item.receivedBytes)} / ${formatBytes(item.totalBytes)} (${percent}%)`
                          : formatBytes(item.receivedBytes)
                        : isCompleted
                          ? `${t('downloads.completed')}${item.totalBytes > 0 ? ` · ${formatBytes(item.totalBytes)}` : ''}`
                          : isCancelled
                            ? t('downloads.cancelled')
                            : t('downloads.failed')}
                    </p>
                  </div>
                </div>

                {!isProgressing && (
                  <button
                    type="button"
                    aria-label="Dismiss"
                    onClick={() => dismissItem(item.id)}
                    className="p-1 rounded-md text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {isProgressing && (
                <div className="space-y-1.5">
                  <div className="w-full h-1.5 rounded-full bg-[#ECECE8] dark:bg-[#262623] overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-[#2563EB] transition-all duration-200 ${
                        item.totalBytes <= 0 ? 'w-1/2 animate-pulse' : ''
                      }`}
                      style={item.totalBytes > 0 ? { width: `${percent}%` } : undefined}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => window.chatlyDesktop?.cancelDownload?.(item.id)}
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      {t('downloads.cancel')}
                    </button>
                  </div>
                </div>
              )}

              {isCompleted && item.savePath && (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => window.chatlyDesktop?.openDownloadedFile?.(item.savePath)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2563EB]/10 hover:bg-[#2563EB]/18 text-[#2563EB] dark:text-[#60A5FA] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {t('downloads.openFile')}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.chatlyDesktop?.showDownloadedInFolder?.(item.savePath)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2F2EE] dark:bg-[#232320] hover:bg-[#E7E7E1] dark:hover:bg-[#2C2C28] text-[#141413] dark:text-[#F5F4F0] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    {t('downloads.showInFolder')}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
