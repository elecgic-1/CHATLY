import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { X, Copy, Check, Download, Loader2 } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

interface QrShareModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  value: string;
  downloadName?: string;
  onClose: () => void;
}

export function QrShareModal({
  open,
  title,
  subtitle,
  value,
  downloadName = 'chatly-qr.png',
  onClose,
}: QrShareModalProps) {
  const { t } = useLanguage();
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !value) {
      setDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#141413',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, value]);

  if (!open || typeof document === 'undefined') return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = downloadName.endsWith('.png') ? downloadName : `${downloadName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#141413] p-5 shadow-2xl space-y-4 animate-chatly-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.cancel')}
            className="p-1.5 rounded-lg text-[#6E6E68] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-center rounded-2xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-white p-4">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={title}
              className="w-52 h-52 object-contain rounded-lg select-none"
            />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-[#6E6E68]">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          )}
        </div>

        <p className="text-[11px] font-mono text-[#6E6E68] dark:text-[#9A9A92] bg-[#F7F7F5] dark:bg-[#0C0C0B] border border-[#E4E4E0] dark:border-[#282825] rounded-xl px-3 py-2 truncate select-all text-center">
          {value}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? t('chat.copied') : t('qr.copyLink')}</span>
          </button>
          <button
            type="button"
            disabled={!dataUrl}
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('qr.download')}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
