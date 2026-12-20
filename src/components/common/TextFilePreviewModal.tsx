import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Loader2,
  WrapText,
  X,
} from 'lucide-react';
import {
  downloadStoredFile,
  resolveStoredMediaUrl,
} from '../../services/storage/firestoreFileStore';
import { formatFileSize } from '../../utils/validation';
import {
  getTextFileLanguageLabel,
  isSyntaxHighlightable,
  PREVIEW_TEXT_CHAR_LIMIT,
  PREVIEW_TEXT_READ_BYTES_LIMIT,
  tokenizeCodeLine,
  type CodeToken,
} from '../../utils/textFilePreview';
import { useLanguage } from '../../contexts/LanguageContext';

interface TextFilePreviewModalProps {
  open: boolean;
  fileName: string;
  fileSize: number;
  mimeType?: string;
  url?: string;
  file?: File;
  onClose: () => void;
  onMissing?: () => void;
}

const TOKEN_COLOR_CLASS: Record<CodeToken['kind'], string> = {
  plain: 'text-[#141413] dark:text-[#EAE9E4]',
  comment: 'text-[#7A7972] dark:text-[#7E7D76] italic',
  string: 'text-[#0D7A4E] dark:text-[#6EE7B7]',
  keyword: 'text-[#2563EB] dark:text-[#7CB3FF] font-medium',
  number: 'text-[#B45309] dark:text-[#FBBF24]',
  type: 'text-[#6D3B8E] dark:text-[#C4B5FD]',
  punctuation: 'text-[#6E6E68] dark:text-[#9A9A92]',
};

export function TextFilePreviewModal({
  open,
  fileName,
  fileSize,
  mimeType,
  url,
  file,
  onClose,
  onMissing,
}: TextFilePreviewModalProps) {
  const { t } = useLanguage();
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [isBinary, setIsBinary] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const languageLabel = useMemo(
    () => getTextFileLanguageLabel(fileName, mimeType),
    [fileName, mimeType]
  );
  const highlightEnabled = useMemo(
    () => isSyntaxHighlightable(fileName),
    [fileName]
  );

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

    const loadPreview = async () => {
      setLoading(true);
      setErrorMsg(null);
      setTruncated(false);
      setIsBinary(false);
      setContent('');

      try {
        let rawText = '';
        let wasTruncated = false;

        if (file) {
          if (file.size > PREVIEW_TEXT_READ_BYTES_LIMIT) {
            wasTruncated = true;
            rawText = await file.slice(0, PREVIEW_TEXT_READ_BYTES_LIMIT).text();
          } else {
            rawText = await file.text();
          }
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

          const blob = await resp.blob();
          if (blob.size > PREVIEW_TEXT_READ_BYTES_LIMIT) {
            wasTruncated = true;
            rawText = await blob.slice(0, PREVIEW_TEXT_READ_BYTES_LIMIT).text();
          } else {
            rawText = await blob.text();
          }
        } else {
          if (!cancelled) {
            setErrorMsg(t('preview.unavailable'));
          }
          return;
        }

        if (cancelled) return;

        // Detect binary content via NUL byte check
        if (rawText.includes('\u0000')) {
          setIsBinary(true);
          setContent('');
          return;
        }

        if (rawText.length > PREVIEW_TEXT_CHAR_LIMIT) {
          rawText = rawText.slice(0, PREVIEW_TEXT_CHAR_LIMIT);
          wasTruncated = true;
        }

        setTruncated(wasTruncated);
        setContent(rawText);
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

    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [open, url, file, t, onMissing]);

  const lines = useMemo(() => {
    if (!content) return [];
    // Normalize CRLF -> LF for clean rendering
    return content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  }, [content]);

  const tokenizedLines = useMemo(() => {
    // Avoid heavy tokenization on ultra-large line counts (> 6,000 lines)
    const shouldTokenize = highlightEnabled && lines.length <= 6000;
    return lines.map((line) => tokenizeCodeLine(line, shouldTokenize));
  }, [lines, highlightEnabled]);

  const handleCopy = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownload = async () => {
    if (!url || downloading) return;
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
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={fileName}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[86vh] max-h-[820px] flex flex-col rounded-2xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#141413] shadow-2xl overflow-hidden animate-chatly-in"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#181816] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 dark:bg-[#60A5FA]/15 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              {highlightEnabled ? (
                <FileCode2 className="w-4.5 h-4.5" />
              ) : (
                <FileText className="w-4.5 h-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                  {fileName}
                </h2>
                <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#EFEFEC] dark:bg-[#232320] border border-[#E4E4E0] dark:border-[#2E2E2A] text-[10px] font-semibold uppercase tracking-wide text-[#575652] dark:text-[#B4B3AC]">
                  {languageLabel}
                </span>
              </div>
              <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] font-mono tabular-nums mt-0.5">
                {formatFileSize(fileSize)}
                {!loading && !errorMsg && !isBinary && content.length > 0
                  ? ` · ${t('preview.lineCount', { count: String(lines.length) })}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setWrapLines((prev) => !prev)}
              disabled={loading || !!errorMsg || isBinary}
              title={t('preview.wordWrap')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                wrapLines
                  ? 'border-[#2563EB]/40 bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#1E1E1B] text-[#575652] dark:text-[#B4B3AC] hover:bg-[#EFEFEC] dark:hover:bg-[#252522]'
              }`}
            >
              <WrapText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('preview.wordWrap')}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              disabled={loading || !!errorMsg || isBinary || !content}
              title={t('preview.copyContent')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#1E1E1B] text-xs font-medium text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#252522] transition-colors cursor-pointer disabled:opacity-45"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400">
                    {t('preview.copied')}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('chat.copy')}</span>
                </>
              )}
            </button>

            {url && (
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                title={t('common.download')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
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

        {/* Truncation Notice */}
        {truncated && !loading && !errorMsg && !isBinary && (
          <div className="flex items-center justify-between gap-3 px-4 py-2 bg-amber-50 dark:bg-amber-950/35 border-b border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 shrink-0">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {t('preview.truncatedNotice')}
            </span>
          </div>
        )}

        {/* Code / Text Body */}
        <div className="flex-1 min-h-0 overflow-auto bg-[#FAFAF8] dark:bg-[#0E0E0D]">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-2.5 text-[#6E6E68] dark:text-[#9A9A92]">
              <Loader2 className="w-6 h-6 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
              <p className="text-xs font-medium">{t('preview.loading')}</p>
            </div>
          ) : errorMsg ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertTriangle className="w-7 h-7 text-amber-500" />
              <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">
                {errorMsg}
              </p>
              {url && (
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
          ) : isBinary ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertTriangle className="w-7 h-7 text-amber-500" />
              <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">
                {t('preview.binaryNotSupported')}
              </p>
              {url && (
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
          ) : content.length === 0 ? (
            <div className="h-full flex items-center justify-center p-6 text-xs text-[#6E6E68] dark:text-[#9A9A92] italic">
              {t('preview.emptyFile')}
            </div>
          ) : (
            <div className="py-3 font-mono text-[12.5px] leading-[1.6] min-w-full w-fit">
              {tokenizedLines.map((tokens, index) => (
                <div
                  key={index}
                  className="flex items-start px-3 sm:px-4 hover:bg-[#EFEFEC]/70 dark:hover:bg-[#1A1A18]"
                >
                  <span className="select-none w-10 sm:w-12 pr-3 sm:pr-4 text-right text-[11px] leading-[1.7] text-[#9A9A92] dark:text-[#5F5E58] tabular-nums shrink-0">
                    {index + 1}
                  </span>
                  <span
                    className={`flex-1 min-w-0 ${
                      wrapLines
                        ? 'whitespace-pre-wrap break-words'
                        : 'whitespace-pre'
                    }`}
                  >
                    {tokens.length === 1 && tokens[0].text === '' ? (
                      ' '
                    ) : (
                      tokens.map((tok, tIdx) => (
                        <span key={tIdx} className={TOKEN_COLOR_CLASS[tok.kind]}>
                          {tok.text}
                        </span>
                      ))
                    )}
                  </span>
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
