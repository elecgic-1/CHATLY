import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpCircle, Clock, Download, SkipForward, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  compareSemverVersions,
  subscribePublicAppConfig,
} from '../../services/admin/adminService';
import type { AdminAppConfig } from '../../types/chatly';

const SKIPPED_VERSION_STORAGE_KEY = 'chatly_update_skipped_version';
const SEEN_NOTICE_STORAGE_KEY = 'chatly_update_seen_notice_id';

function normalizeVersion(raw?: string): string {
  return (raw ?? '').trim().replace(/^v/i, '');
}

function getValidHttpUrl(raw?: string): string {
  const clean = (raw ?? '').trim();
  return /^https?:\/\//i.test(clean) ? clean : '';
}

function readStorage(key: string): string {
  try {
    return (localStorage.getItem(key) || '').trim();
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value.trim());
  } catch {
    // ignore storage failures
  }
}

function readSkippedVersion(): string {
  return normalizeVersion(readStorage(SKIPPED_VERSION_STORAGE_KEY));
}

function saveSkippedVersion(version: string): void {
  writeStorage(SKIPPED_VERSION_STORAGE_KEY, normalizeVersion(version));
}

function readSeenNoticeId(): string {
  return readStorage(SEEN_NOTICE_STORAGE_KEY);
}

function saveSeenNoticeId(noticeKey: string): void {
  writeStorage(SEEN_NOTICE_STORAGE_KEY, noticeKey);
}

interface UpdatePromptModalProps {
  open: boolean;
  latestVersion: string;
  currentVersion?: string | null;
  title?: string;
  notes?: string;
  downloadUrl?: string;
  isPreview?: boolean;
  onClose: () => void;
  onRemindLater: () => void;
  onSkipVersion: () => void;
  onUpdateNow?: () => void;
}

export function UpdatePromptModal({
  open,
  latestVersion,
  currentVersion,
  title,
  notes,
  downloadUrl,
  isPreview = false,
  onClose,
  onRemindLater,
  onSkipVersion,
  onUpdateNow,
}: UpdatePromptModalProps) {
  const { t } = useLanguage();

  if (!open || typeof document === 'undefined') return null;

  const cleanLatest = normalizeVersion(latestVersion) || '1.0.0';
  const cleanCurrent = normalizeVersion(currentVersion || '');
  const validUrl = getValidHttpUrl(downloadUrl);
  const headline = title?.trim() || t('update.defaultTitle', { version: `v${cleanLatest}` });
  const bodyNotes = notes?.trim() || t('update.defaultNotes');
  const noteLines = bodyNotes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const handleDesktopOpen = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!validUrl) {
      e.preventDefault();
      return;
    }
    if (window.chatlyDesktop?.openExternal) {
      e.preventDefault();
      window.chatlyDesktop.openExternal(validUrl).catch(() => {});
    }
    onUpdateNow?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chatly-update-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#141413] p-5 sm:p-6 shadow-2xl space-y-5 animate-chatly-in"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB]/12 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <ArrowUpCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {isPreview ? `${t('update.badge')} · PREVIEW` : t('update.badge')}
              </p>
              <h2
                id="chatly-update-title"
                className="font-display text-lg font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0] mt-0.5 break-words"
              >
                {headline}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Version bar */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] border border-[#E4E4E0] dark:border-[#242421]">
          <span className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
            {t('update.subtitle', { version: `v${cleanLatest}` })}
          </span>
          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#2563EB]/12 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] shrink-0">
            {cleanCurrent
              ? `v${cleanCurrent} → v${cleanLatest}`
              : `v${cleanLatest}`}
          </span>
        </div>

        {/* Release notes */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0]">
            {t('update.notesTitle')}
          </p>
          <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E4E4E0] dark:border-[#242421] bg-[#F7F7F5] dark:bg-[#0C0C0B] p-3 text-xs leading-relaxed text-[#454540] dark:text-[#C8C7C0] space-y-1">
            {noteLines.map((line, idx) => (
              <p key={idx} className="whitespace-pre-wrap break-words">
                {line}
              </p>
            ))}
          </div>
          {!validUrl && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              {t('update.noUrlHint')}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-1">
          {validUrl ? (
            <a
              href={validUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleDesktopOpen}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {t('update.updateNow')}
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] text-white text-sm font-semibold opacity-50 cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              {t('update.updateNow')}
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRemindLater}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#1A1A18] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] text-xs font-medium transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              {t('update.remindLater')}
            </button>
            <button
              type="button"
              onClick={onSkipVersion}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] bg-transparent hover:bg-[#F4F4F1] dark:hover:bg-[#232320] text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] text-xs font-medium transition-colors cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              {t('update.skipVersion')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function UpdateNotifier() {
  const isDesktopApp =
    typeof window !== 'undefined' &&
    Boolean(window.chatlyDesktop?.isDesktop) &&
    !window.location.pathname.startsWith('/call');
  const [config, setConfig] = useState<AdminAppConfig | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [versionChecked, setVersionChecked] = useState(false);
  const [dismissedNoticeKey, setDismissedNoticeKey] = useState<string>('');
  const [seenNoticeKey, setSeenNoticeKey] = useState<string>(() => readSeenNoticeId());
  const [skippedVersion, setSkippedVersion] = useState<string>(() => readSkippedVersion());

  useEffect(() => {
    if (!isDesktopApp) {
      setVersionChecked(true);
      return;
    }

    let active = true;
    if (window.chatlyDesktop?.getAppVersion) {
      window.chatlyDesktop
        .getAppVersion()
        .then((ver) => {
          if (active) setCurrentVersion(normalizeVersion(ver));
        })
        .catch(() => {})
        .finally(() => {
          if (active) setVersionChecked(true);
        });
    } else {
      setVersionChecked(true);
    }

    const unsubscribe = subscribePublicAppConfig((nextCfg) => {
      if (active) setConfig(nextCfg);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isDesktopApp]);

  if (!isDesktopApp || !versionChecked || !config) return null;

  const latestVersion = normalizeVersion(config.latestDesktopVersion);
  if (!latestVersion) return null;

  // Inside Desktop builds that expose getAppVersion(), compare strictly against installed version.
  if (currentVersion && compareSemverVersions(latestVersion, currentVersion) <= 0) {
    return null;
  }

  // Unique key per one-time published Notice (falls back to version string for legacy records).
  const noticeId = (config.updateNoticeId ?? '').trim();
  const noticeKey = noticeId || `ver:${latestVersion}`;

  // Notice already shown and acknowledged once on this Desktop install.
  if (seenNoticeKey === noticeKey) {
    return null;
  }

  // User chose "Skip this version" previously (only applies when no newer Notice ID was sent).
  if (!noticeId && skippedVersion && skippedVersion === latestVersion) {
    return null;
  }

  // Dismissed for this session via "Remind me later".
  if (dismissedNoticeKey === noticeKey) {
    return null;
  }

  const acknowledgeOnce = () => {
    saveSeenNoticeId(noticeKey);
    setSeenNoticeKey(noticeKey);
    setDismissedNoticeKey(noticeKey);
  };
  const remindLater = () => setDismissedNoticeKey(noticeKey);
  const skipForever = () => {
    saveSkippedVersion(latestVersion);
    setSkippedVersion(latestVersion);
    acknowledgeOnce();
  };

  return (
    <UpdatePromptModal
      open
      latestVersion={latestVersion}
      currentVersion={currentVersion}
      title={config.updateTitle}
      notes={config.updateNotes}
      downloadUrl={config.desktopDownloadUrl}
      onClose={acknowledgeOnce}
      onRemindLater={remindLater}
      onSkipVersion={skipForever}
      onUpdateNow={acknowledgeOnce}
    />
  );
}
