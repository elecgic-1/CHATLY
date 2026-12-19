import { useState } from 'react';
import { ImageOff, Loader2, FileText, Download, VideoOff } from 'lucide-react';
import { downloadStoredFile, useStoredMediaUrl } from '../../services/storage/firestoreFileStore';
import { formatFileSize } from '../../utils/validation';
import { useLanguage } from '../../contexts/LanguageContext';

interface StoredImageProps {
  url: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  compact?: boolean;
}

export function StoredImage({
  url,
  alt,
  className = '',
  fallbackClassName = '',
  compact = false,
}: StoredImageProps) {
  const { language } = useLanguage();
  const { resolvedUrl, loading, missing } = useStoredMediaUrl(url);
  const [imgError, setImgError] = useState(false);

  if (loading) {
    return (
      <div
        className={`flex items-center justify-center bg-[#EFEFEC] dark:bg-[#232320] text-[#9A9A92] animate-pulse ${
          compact ? 'w-full h-full' : 'w-56 h-40 rounded-2xl'
        } ${fallbackClassName}`}
      >
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  if (missing || imgError || !resolvedUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 bg-[#EFEFEC] dark:bg-[#20201D] border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] ${
          compact ? 'w-full h-full p-2' : 'w-56 h-36 px-4 py-3 rounded-2xl'
        } ${fallbackClassName}`}
      >
        <ImageOff className={compact ? 'w-4 h-4 opacity-70' : 'w-5 h-5 opacity-70'} />
        {!compact && (
          <span className="text-[11px] font-medium text-center leading-snug">
            {language === 'vi' ? 'Ảnh không còn khả dụng' : 'Image no longer available'}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={className}
    />
  );
}

interface StoredVideoProps {
  url: string;
  controls?: boolean;
  autoPlay?: boolean;
  className?: string;
  compact?: boolean;
}

export function StoredVideo({
  url,
  controls = true,
  autoPlay = false,
  className = '',
  compact = false,
}: StoredVideoProps) {
  const { language } = useLanguage();
  const { resolvedUrl, loading, missing } = useStoredMediaUrl(url);
  const [vidError, setVidError] = useState(false);

  if (loading) {
    return (
      <div
        className={`flex items-center justify-center bg-[#181816] text-[#9A9A92] ${
          compact ? 'w-full h-full' : 'w-64 h-44 rounded-2xl'
        }`}
      >
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  if (missing || vidError || !resolvedUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 bg-[#EFEFEC] dark:bg-[#20201D] border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] ${
          compact ? 'w-full h-full p-2' : 'w-60 h-36 px-4 py-3 rounded-2xl'
        }`}
      >
        <VideoOff className={compact ? 'w-4 h-4 opacity-70' : 'w-5 h-5 opacity-70'} />
        {!compact && (
          <span className="text-[11px] font-medium text-center leading-snug">
            {language === 'vi' ? 'Video không còn khả dụng' : 'Video no longer available'}
          </span>
        )}
      </div>
    );
  }

  return (
    <video
      src={resolvedUrl}
      controls={controls}
      autoPlay={autoPlay}
      onError={() => setVidError(true)}
      className={className}
    />
  );
}

interface StoredFileButtonProps {
  url: string;
  name: string;
  size: number;
  variant?: 'mine' | 'other' | 'panel';
  onMissing?: () => void;
}

export function StoredFileButton({
  url,
  name,
  size,
  variant = 'other',
  onMissing,
}: StoredFileButtonProps) {
  const { language } = useLanguage();
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleClick = async () => {
    if (downloading) return;
    setDownloading(true);
    setFailed(false);
    try {
      const ok = await downloadStoredFile(url, name);
      if (!ok) {
        setFailed(true);
        onMissing?.();
      }
    } catch {
      setFailed(true);
      onMissing?.();
    } finally {
      setDownloading(false);
    }
  };

  const styles =
    variant === 'mine'
      ? 'bg-black/15 border-white/25 text-white hover:bg-black/25'
      : variant === 'panel'
        ? 'bg-[#FFFFFF] dark:bg-[#181816] border-[#E4E4E0] dark:border-[#282825] text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320]'
        : 'bg-[#F7F7F5] dark:bg-[#111110] border-[#E4E4E0] dark:border-[#2C2C28] text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320]';

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${styles}`}
    >
      <FileText
        className={`w-4 h-4 shrink-0 ${
          variant === 'mine' ? 'text-white/90' : 'text-[#2563EB] dark:text-[#60A5FA]'
        }`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium truncate">{name}</p>
        <p className="text-[11px] opacity-75 tabular-nums font-mono">
          {failed
            ? language === 'vi'
              ? 'Tệp không khả dụng'
              : 'File unavailable'
            : formatFileSize(size)}
        </p>
      </div>
      {downloading ? (
        <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
      ) : (
        <Download className="w-4 h-4 shrink-0 opacity-80" />
      )}
    </button>
  );
}
