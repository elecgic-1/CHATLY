import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Download, FileText, Loader2, X } from 'lucide-react';
import {
  downloadStoredFile,
  resolveStoredMediaUrl,
} from '../../services/storage/firestoreFileStore';
import { formatFileSize } from '../../utils/validation';
import { useLanguage } from '../../contexts/LanguageContext';

interface PdfPreviewModalProps {
  open: boolean;
  fileName: string;
  fileSize: number;
  url?: string;
  file?: File;
  onClose: () => void;
  onMissing?: () => void;
}

export function PdfPreviewModal({
  open,
  fileName,
  fileSize,
  url,
  file,
  onClose,
  onMissing,
}: PdfPreviewModalProps) {
  const { t } = useLanguage();
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    const loadPdf = async () => {
      setLoading(true);
      setErrorMsg(null);
      setObjectUrl(null);

      try {
        let pdfBlob: Blob | null = null;

        if (file) {
          const buf = await file.arrayBuffer();
          pdfBlob = new Blob([buf], { type: 'application/pdf' });
        } else if (url) {
          const resolved = await resolveStoredMediaUrl(url);
          if (!resolved) {
            if (!cancelled) {
              setErrorMsg(t('preview.unavailable'));
              onMissing?.();
            }
            return;
          }
          const resp = await fetch(resolved);
          if (!resp.ok) {
            if (!cancelled) {
              setErrorMsg(t('preview.loadFailed'));
              if (resp.status === 404) onMissing?.();
            }
            return;
          }
          const buf = await resp.arrayBuffer();
          pdfBlob = new Blob([buf], { type: 'application/pdf' });
        } else {
          if (!cancelled) {
            setErrorMsg(t('preview.unavailable'));
          }
          return;
        }

        if (cancelled) return;
        createdUrl = URL.createObjectURL(pdfBlob);
        setObjectUrl(createdUrl);
      } catch {
        if (!cancelled) {
          setErrorMsg(t('preview.loadFailed'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, url, file, t, onMissing]);

  const handleDownload = async () => {
    if (downloading) return;
    if (file && !url) {
      const link = document.createElement('a');
      const tmp = URL.createObjectURL(file);
      link.href = tmp;
      link.download = fileName || 'document.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(tmp), 1000);
      return;
    }
    if (!url) return;
    setDownloading(true);
    try {
      const ok = await downloadStoredFile(url, fileName);
      if (!ok) {
        onMissing?.();
      }
    } finally {
      setDownloading(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={fileName}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[88vh] max-h-[860px] flex flex-col rounded-2xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#141413] shadow-2xl overflow-hidden animate-chatly-in"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#181816] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <FileText className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                  {fileName}
                </h2>
                <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#EFEFEC] dark:bg-[#232320] border border-[#E4E4E0] dark:border-[#2E2E2A] text-[10px] font-semibold uppercase tracking-wide text-[#575652] dark:text-[#B4B3AC]">
                  PDF
                </span>
              </div>
              <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] font-mono tabular-nums mt-0.5">
                {formatFileSize(fileSize)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(url || file) && (
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                title={t('common.download')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {downloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{t('common.download')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={t('chat.closePreview')}
              className="p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#252522] transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[#EFEFEC] dark:bg-[#0D0D0C]">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-2.5 text-[#6E6E68] dark:text-[#9A9A92]">
              <Loader2 className="w-6 h-6 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
              <p className="text-xs font-medium">{t('preview.loading')}</p>
            </div>
          ) : errorMsg || !objectUrl ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertTriangle className="w-7 h-7 text-amber-500" />
              <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">
                {errorMsg || t('preview.unavailable')}
              </p>
              {(url || file) && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('common.download')}</span>
                </button>
              )}
            </div>
          ) : (
            <iframe
              src={objectUrl}
              title={fileName}
              className="w-full h-full border-0 bg-white"
            />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
