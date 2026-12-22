import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpCircle, Clock, Download, Lock, SkipForward, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  compareSemverVersions,
  LEGACY_NO_CODE_LOCK_KEY,
  subscribePublicAppConfig,
} from '../../services/admin/adminService';
import type { AdminAppConfig } from '../../types/chatly';

const SKIPPED_VERSION_STORAGE_KEY = 'chatly_update_skipped_version';
const SEEN_NOTICE_STORAGE_KEY = 'chatly_update_seen_notice_id';
const SEEN_NOTICES_MAP_STORAGE_KEY = 'chatly_update_seen_notices';
const MAX_SEEN_NOTICE_ENTRIES = 100;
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

function readSeenNoticesMap(): Record<string, true> {
  const map: Record<string, true> = {};
  const legacySingle = readStorage(SEEN_NOTICE_STORAGE_KEY);
  if (legacySingle) {
    map[legacySingle] = true;
  }
  try {
    const raw = localStorage.getItem(SEEN_NOTICES_MAP_STORAGE_KEY);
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

function saveSeenNoticeKey(noticeKey: string, current: Record<string, true>): Record<string, true> {
  const next: Record<string, true> = { ...current, [noticeKey]: true };
  const keys = Object.keys(next);
  if (keys.length > MAX_SEEN_NOTICE_ENTRIES) {
    const trimmed: Record<string, true> = {};
    keys.slice(keys.length - MAX_SEEN_NOTICE_ENTRIES).forEach((k) => {
      trimmed[k] = true;
    });
    try {
      localStorage.setItem(SEEN_NOTICES_MAP_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage failures
    }
    return trimmed;
  }
  try {
    localStorage.setItem(SEEN_NOTICES_MAP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
  writeStorage(SEEN_NOTICE_STORAGE_KEY, noticeKey);
  return next;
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
  onClose,
  onRemindLater,
  onSkipVersion,
  onUpdateNow,
}: UpdatePromptModalProps) {
  const { t } = useLanguage();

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
              onClick={onClose}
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

          {!forceUpdate && (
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

  if (isLegacyNoCode || isOldFormatCode) {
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
  const [seenNotices, setSeenNotices] = useState<Record<string, true>>(() => readSeenNoticesMap());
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

  // This specific format code notice was already acknowledged once on this Desktop install.
  if (seenNotices[noticeKey]) {
    return null;
  }

  // Dismissed for this session via "Remind me later".
  if (dismissedNoticeKey === noticeKey) {
    return null;
  }

  const acknowledgeOnce = () => {
    setSeenNotices((prev) => saveSeenNoticeKey(noticeKey, prev));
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
      latestBuild={evaluation.targetFormatCode}
      currentBuild={currentBuildCode}
      title={config.updateTitle}
      notes={config.updateNotes}
      downloadUrl={config.desktopDownloadUrl}
      onClose={remindLater}
      onRemindLater={remindLater}
      onSkipVersion={skipForever}
      onUpdateNow={acknowledgeOnce}
    />
  );
}
