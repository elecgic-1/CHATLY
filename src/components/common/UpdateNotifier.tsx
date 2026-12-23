import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  compareSemverVersions,
  LEGACY_NO_CODE_LOCK_KEY,
  subscribePublicAppConfig,
} from '../../services/admin/adminService';
import type { AdminAppConfig } from '../../types/chatly';

const SKIPPED_VERSION_STORAGE_KEY = 'chatly_update_skipped_version';
const SKIPPED_NOTICES_MAP_STORAGE_KEY = 'chatly_update_skipped_notices';
const MAX_SKIPPED_NOTICE_ENTRIES = 100;
const LEGACY_NO_CODE_MAX_VERSION = '1.0.5';

function normalizeVersion(raw?: string): string {
  return (raw ?? '').trim().replace(/^v/i, '');
}

export function getValidHttpUrl(raw?: string): string {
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

function readSkippedNoticesMap(): Record<string, true> {
  const map: Record<string, true> = {};
  try {
    const raw = localStorage.getItem(SKIPPED_NOTICES_MAP_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
        if (k && v) {
          map[k] = true;
        }
      });
    }
  } catch {
    // ignore malformed storage JSON
  }
  return map;
}

function saveSkippedNoticeKey(
  noticeKey: string,
  current: Record<string, true>
): Record<string, true> {
  const next: Record<string, true> = { ...current, [noticeKey]: true };
  const keys = Object.keys(next);
  if (keys.length > MAX_SKIPPED_NOTICE_ENTRIES) {
    const trimmed: Record<string, true> = {};
    keys.slice(keys.length - MAX_SKIPPED_NOTICE_ENTRIES).forEach((k) => {
      trimmed[k] = true;
    });
    try {
      localStorage.setItem(SKIPPED_NOTICES_MAP_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage failures
    }
    return trimmed;
  }
  try {
    localStorage.setItem(SKIPPED_NOTICES_MAP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
  return next;
}

function formatMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface UpdatePromptModalProps {
  open: boolean;
  latestVersion: string;
  currentVersion?: string | null;
  latestBuild?: string | null;
  currentBuild?: string | null;
  title?: string;
  notes?: string;
  downloadUrl?: string;
  isPreview?: boolean;
  forceUpdate?: boolean;
  hideDismissActions?: boolean;
  onClose: () => void;
  onRemindLater: () => void;
  onSkipVersion: () => void;
  onUpdateNow?: () => void;
}

export function UpdatePromptModal({
  open,
  latestVersion,
  currentVersion,
  latestBuild,
  currentBuild,
  title,
  notes,
  downloadUrl,
  isPreview = false,
  forceUpdate = false,
  hideDismissActions = false,
  onClose,
  onRemindLater,
  onSkipVersion,
  onUpdateNow,
}: UpdatePromptModalProps) {
  const { t, language } = useLanguage();
  const [dlStatus, setDlStatus] = useState<'idle' | 'downloading' | 'ready' | 'error' | 'cancelled'>('idle');
  const [dlPercent, setDlPercent] = useState(0);
  const [receivedBytes, setReceivedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [dlError, setDlError] = useState('');
  const [installing, setInstalling] = useState(false);

  const canInAppUpdate =
    !isPreview &&
    typeof window !== 'undefined' &&
    Boolean(window.chatlyDesktop?.downloadUpdate && window.chatlyDesktop?.installUpdate);

  useEffect(() => {
    if (!open || !canInAppUpdate) return;
    const unsub = window.chatlyDesktop?.onUpdateDownloadProgress?.((payload) => {
      if (!payload) return;
      if (payload.status === 'downloading') {
        setDlStatus('downloading');
        setDlPercent(Math.max(0, Math.min(100, payload.percent || 0)));
        setReceivedBytes(payload.receivedBytes || 0);
        setTotalBytes(payload.totalBytes || 0);
        setDlError('');
      } else if (payload.status === 'ready') {
        setDlStatus('ready');
        setDlPercent(100);
        setReceivedBytes(payload.receivedBytes || 0);
        setTotalBytes(payload.totalBytes || payload.receivedBytes || 0);
        setDlError('');
      } else if (payload.status === 'cancelled') {
        setDlStatus('cancelled');
        setDlPercent(0);
        setReceivedBytes(0);
        setTotalBytes(0);
        setDlError('');
      } else if (payload.status === 'error') {
        setDlStatus('error');
        setDlError(payload.error || '');
      }
    });
    return () => {
      unsub?.();
    };
  }, [open, canInAppUpdate]);

  if (!open || typeof document === 'undefined') return null;

  const cleanLatest = normalizeVersion(latestVersion) || '26.12.1';
  const cleanCurrent = normalizeVersion(currentVersion || '');
  const cleanLatestBuild = (latestBuild || '').trim();
  const isSameVersion = Boolean(cleanCurrent && cleanLatest && cleanCurrent === cleanLatest);
  const subtitleVersionLabel =
    isSameVersion && cleanLatestBuild
      ? `v${cleanLatest} (Build ${cleanLatestBuild})`
      : `v${cleanLatest}`;
  const validUrl = getValidHttpUrl(downloadUrl);
  const headline = title?.trim() || t('update.defaultTitle', { version: `v${cleanLatest}` });
  const bodyNotes = notes?.trim() || t('update.defaultNotes');
  const noteLines = bodyNotes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const handleExternalFallback = () => {
    if (!validUrl) return;
    if (window.chatlyDesktop?.openExternal) {
      window.chatlyDesktop.openExternal(validUrl).catch(() => {});
    }
  };

  const handleDesktopOpen = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!validUrl) {
      e.preventDefault();
      return;
    }
    if (window.chatlyDesktop?.openExternal) {
      e.preventDefault();
      window.chatlyDesktop.openExternal(validUrl).catch(() => {});
    }
  };

  const handleStartInAppDownload = async () => {
    if (!validUrl || !window.chatlyDesktop?.downloadUpdate || dlStatus === 'downloading') return;
    setDlStatus('downloading');
    setDlPercent(0);
    setReceivedBytes(0);
    setTotalBytes(0);
    setDlError('');
    try {
      const res = await window.chatlyDesktop.downloadUpdate(validUrl);
      if (res?.ok) {
        setDlStatus('ready');
        setDlPercent(100);
      } else if (res?.error === 'cancelled') {
        setDlStatus('cancelled');
      } else {
        setDlStatus('error');
        setDlError(res?.error || t('update.downloadFailed'));
      }
    } catch (err: unknown) {
      setDlStatus('error');
      setDlError((err as Error)?.message || t('update.downloadFailed'));
    }
  };

  const handleCancelDownload = async () => {
    try {
      await window.chatlyDesktop?.cancelUpdateDownload?.();
    } catch {
      // ignore
    }
    setDlStatus('cancelled');
  };

  const handleRestartAndInstall = async () => {
    if (!window.chatlyDesktop?.installUpdate || installing) return;
    setInstalling(true);
    try {
      const isDark =
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('dark');
      const launched = await window.chatlyDesktop.installUpdate({
        currentVersion: currentVersion || undefined,
        targetVersion: latestVersion || undefined,
        language,
        theme: isDark ? 'dark' : 'light',
      });
      if (launched) {
        onUpdateNow?.();
      } else {
        setInstalling(false);
        setDlStatus('error');
        setDlError(t('update.downloadFailed'));
      }
    } catch (err: unknown) {
      setInstalling(false);
      setDlStatus('error');
      setDlError((err as Error)?.message || t('update.downloadFailed'));
    }
  };

  const handleModalClose = () => {
    if (dlStatus === 'downloading') {
      void window.chatlyDesktop?.cancelUpdateDownload?.();
      setDlStatus('cancelled');
    }
    onClose();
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
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                forceUpdate
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                  : 'bg-[#2563EB]/12 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
              }`}
            >
              {forceUpdate ? (
                <Lock className="w-5 h-5" />
              ) : (
                <ArrowUpCircle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <p
                className={`font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold ${
                  forceUpdate
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#2563EB] dark:text-[#60A5FA]'
                }`}
              >
                {forceUpdate
                  ? t('update.requiredBadge')
                  : isPreview
                    ? `${t('update.badge')} · PREVIEW`
                    : t('update.badge')}
              </p>
              <h2
                id="chatly-update-title"
                className="font-display text-lg font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0] mt-0.5 break-words"
              >
                {forceUpdate ? title?.trim() || t('update.requiredTitle') : headline}
              </h2>
            </div>
          </div>

          {!forceUpdate && (
            <button
              type="button"
              onClick={handleModalClose}
              aria-label={t('common.close')}
              className="p-1.5 rounded-lg text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {forceUpdate && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
            {t('update.requiredDesc')}
          </div>
        )}

        {/* Version bar */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] border border-[#E4E4E0] dark:border-[#242421]">
          <span className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
            {t('update.subtitle', { version: subtitleVersionLabel })}
          </span>
          {!isSameVersion && (
            <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#2563EB]/12 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] shrink-0">
              {cleanCurrent
                ? `v${cleanCurrent} → v${cleanLatest}`
                : `v${cleanLatest}`}
            </span>
          )}
        </div>

        {/* Release notes */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0]">
            {t('update.notesTitle')}
          </p>
          <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E4E4E0] dark:border-[#242421] bg-[#F7F7F5] dark:bg-[#0C0C0B] p-3 text-xs leading-relaxed text-[#454540] dark:text-[#C8C7C0] space-y-1">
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

        {/* In-app download progress / status */}
        {canInAppUpdate && dlStatus === 'downloading' && (
          <div className="rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/6 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#2563EB] dark:text-[#60A5FA]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                {t('update.downloading')}
              </span>
              <span className="font-mono text-[11px] text-[#6E6E68] dark:text-[#9A9A92] tabular-nums">
                {dlPercent}% · {formatMb(receivedBytes)}
                {totalBytes > 0 ? ` / ${formatMb(totalBytes)}` : ''}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E4E4E0] dark:bg-[#242421] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB] dark:bg-[#3B82F6] transition-all duration-150"
                style={{ width: `${Math.max(3, dlPercent)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92]">
              {t('update.downloadingDesc')}
            </p>
          </div>
        )}

        {canInAppUpdate && dlStatus === 'ready' && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t('update.readyToInstall')}</span>
          </div>
        )}

        {canInAppUpdate && dlStatus === 'error' && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{dlError || t('update.downloadFailed')}</span>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2 pt-1">
          {!validUrl ? (
            <button
              type="button"
              disabled
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] text-white text-sm font-semibold opacity-50 cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              {t('update.updateNow')}
            </button>
          ) : canInAppUpdate ? (
            <>
              {dlStatus === 'ready' ? (
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleRestartAndInstall}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {installing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                  {t('update.restartAndInstall')}
                </button>
              ) : dlStatus === 'downloading' ? (
                <button
                  type="button"
                  onClick={handleCancelDownload}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#1A1A18] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  {t('update.cancelDownload')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartInAppDownload}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {t('update.updateNow')}
                </button>
              )}

              {dlStatus !== 'ready' && (
                hideDismissActions ? (
                  <button
                    type="button"
                    onClick={handleExternalFallback}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#1A1A18] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] text-sm font-medium transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t('update.openDownloadLink')}
                  </button>
                ) : (
                  <div className="flex justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={handleExternalFallback}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {t('update.downloadInBrowser')}
                    </button>
                  </div>
                )
              )}
            </>
          ) : (
            <>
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
              {hideDismissActions && (
                <a
                  href={validUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleDesktopOpen}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#DFDFDA] dark:border-[#2C2C28] bg-[#FFFFFF] dark:bg-[#1A1A18] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] text-sm font-medium transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  {t('update.openDownloadLink')}
                </a>
              )}
            </>
          )}

          {!forceUpdate && !hideDismissActions && dlStatus !== 'downloading' && (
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
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export interface DesktopUpdateEvaluation {
  status: 'none' | 'up-to-date' | 'update-available' | 'force-update';
  latestVersion: string;
  targetFormatCode: string;
}

export async function readDesktopBuildInfo(): Promise<{ version: string; buildCode: string }> {
  const bridge = typeof window !== 'undefined' ? window.chatlyDesktop : undefined;
  if (!bridge) return { version: '', buildCode: '' };

  if (bridge.getBuildInfo) {
    try {
      const info = await bridge.getBuildInfo();
      return {
        version: normalizeVersion(info?.version),
        buildCode: (info?.buildCode ?? '').trim(),
      };
    } catch {
      // fall through to individual getters
    }
  }

  let version = '';
  let buildCode = '';
  await Promise.all([
    bridge.getAppVersion
      ? bridge
          .getAppVersion()
          .then((ver) => {
            version = normalizeVersion(ver);
          })
          .catch(() => {})
      : Promise.resolve(),
    bridge.getBuildCode
      ? bridge
          .getBuildCode()
          .then((code) => {
            buildCode = (code ?? '').trim();
          })
          .catch(() => {})
      : Promise.resolve(),
  ]);
  return { version, buildCode };
}

export function evaluateDesktopUpdateStatus(params: {
  currentVersion: string | null | undefined;
  currentBuildCode: string | null | undefined;
  config: AdminAppConfig | null | undefined;
}): DesktopUpdateEvaluation {
  const latestVersion = normalizeVersion(params.config?.latestDesktopVersion);
  const targetFormatCode = (params.config?.updateNoticeId ?? '').trim();

  const normalizedCurrentVer = normalizeVersion(params.currentVersion ?? '');
  const normalizedCurrentCode = (params.currentBuildCode ?? '').trim().toLowerCase();
  const normalizedTargetCode = targetFormatCode.toLowerCase();

  const isLegacyNoCode =
    !normalizedCurrentCode &&
    (!normalizedCurrentVer ||
      compareSemverVersions(normalizedCurrentVer, LEGACY_NO_CODE_MAX_VERSION) <= 0);

  const lockedSet = new Set(
    (params.config?.lockedFormatCodes ?? [])
      .map((c) => String(c || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const isLockedBuild =
    (Boolean(normalizedCurrentCode) && lockedSet.has(normalizedCurrentCode)) ||
    (isLegacyNoCode && lockedSet.has(LEGACY_NO_CODE_LOCK_KEY.toLowerCase()));

  if (isLockedBuild) {
    return {
      status: 'force-update',
      latestVersion: latestVersion || normalizedCurrentVer,
      targetFormatCode: targetFormatCode || normalizedCurrentCode || LEGACY_NO_CODE_LOCK_KEY,
    };
  }

  if (!latestVersion) {
    return { status: 'none', latestVersion: '', targetFormatCode: '' };
  }

  if (!targetFormatCode) {
    // Version is configured without a format code: compare versions only for Settings display.
    if (normalizedCurrentVer && compareSemverVersions(latestVersion, normalizedCurrentVer) <= 0) {
      return { status: 'up-to-date', latestVersion, targetFormatCode: '' };
    }
    return { status: 'none', latestVersion, targetFormatCode: '' };
  }

  // Exact match: this Desktop build already carries the noticed format code.
  if (normalizedCurrentCode && normalizedCurrentCode === normalizedTargetCode) {
    return { status: 'up-to-date', latestVersion, targetFormatCode };
  }

  // Never prompt a newer Desktop version to downgrade to an older noticed version.
  if (normalizedCurrentVer && compareSemverVersions(latestVersion, normalizedCurrentVer) < 0) {
    return { status: 'up-to-date', latestVersion, targetFormatCode };
  }

  const isOldFormatCode =
    Boolean(normalizedCurrentCode) && normalizedCurrentCode !== normalizedTargetCode;
  const isMissingCodeUpdate =
    !normalizedCurrentCode && Boolean(normalizedTargetCode);

  if (isLegacyNoCode || isOldFormatCode || isMissingCodeUpdate) {
    return { status: 'update-available', latestVersion, targetFormatCode };
  }

  return { status: 'up-to-date', latestVersion, targetFormatCode };
}

export function UpdateNotifier() {
  const isDesktopApp =
    typeof window !== 'undefined' &&
    Boolean(window.chatlyDesktop?.isDesktop) &&
    !window.location.pathname.startsWith('/call');
  const [config, setConfig] = useState<AdminAppConfig | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [currentBuildCode, setCurrentBuildCode] = useState<string>('');
  const [versionChecked, setVersionChecked] = useState(false);
  const [dismissedNoticeKey, setDismissedNoticeKey] = useState<string>('');
  const [skippedNotices, setSkippedNotices] = useState<Record<string, true>>(() =>
    readSkippedNoticesMap()
  );
  const [, setSkippedVersion] = useState<string>(() => readSkippedVersion());

  useEffect(() => {
    if (!isDesktopApp) {
      setVersionChecked(true);
      return;
    }

    let active = true;
    readDesktopBuildInfo()
      .then((info) => {
        if (!active) return;
        if (info.version) setCurrentVersion(info.version);
        if (info.buildCode) setCurrentBuildCode(info.buildCode);
      })
      .finally(() => {
        if (active) setVersionChecked(true);
      });

    const unsubscribe = subscribePublicAppConfig((nextCfg) => {
      if (active) setConfig(nextCfg);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [isDesktopApp]);

  if (!isDesktopApp || !versionChecked || !config) return null;

  const evaluation = evaluateDesktopUpdateStatus({
    currentVersion,
    currentBuildCode,
    config,
  });

  if (evaluation.status === 'force-update') {
    return (
      <UpdatePromptModal
        open
        forceUpdate
        latestVersion={evaluation.latestVersion || currentVersion || '26.12.1'}
        currentVersion={currentVersion}
        latestBuild={evaluation.targetFormatCode}
        currentBuild={currentBuildCode}
        title={config.updateTitle}
        notes={config.updateNotes}
        downloadUrl={config.desktopDownloadUrl}
        onClose={() => {}}
        onRemindLater={() => {}}
        onSkipVersion={() => {}}
      />
    );
  }

  if (evaluation.status !== 'update-available' || !evaluation.targetFormatCode) {
    return null;
  }

  const latestVersion = evaluation.latestVersion;
  const noticeKey = evaluation.targetFormatCode;

  // Only explicitly skipped notices stay hidden across app restarts.
  if (skippedNotices[noticeKey]) {
    return null;
  }

  // Dismissed for this session via "Remind me later" or closing the popup.
  if (dismissedNoticeKey === noticeKey) {
    return null;
  }

  const remindLater = () => setDismissedNoticeKey(noticeKey);
  const skipForever = () => {
    saveSkippedVersion(latestVersion);
    setSkippedVersion(latestVersion);
    setSkippedNotices((prev) => saveSkippedNoticeKey(noticeKey, prev));
    setDismissedNoticeKey(noticeKey);
  };

  return (
    <UpdatePromptModal
      open
      latestVersion={latestVersion}
      currentVersion={currentVersion}
      latestBuild={evaluation.targetFormatCode}
      currentBuild={currentBuildCode}
      title={config.updateTitle}
      notes={config.updateNotes}
      downloadUrl={config.desktopDownloadUrl}
      onClose={remindLater}
      onRemindLater={remindLater}
      onSkipVersion={skipForever}
    />
  );
}
