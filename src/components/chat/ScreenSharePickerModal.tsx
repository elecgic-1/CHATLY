import { createPortal } from 'react-dom';
import { AppWindow, Loader2, Monitor, MonitorUp, RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

export interface DesktopScreenSource {
  id: string;
  name: string;
  kind: 'screen' | 'window';
  thumbnailDataUrl: string;
  appIconDataUrl: string | null;
}

interface ScreenSharePickerModalProps {
  open: boolean;
  sources: DesktopScreenSource[];
  loading: boolean;
  onRefresh: () => void;
  onSelect: (sourceId: string) => void;
  onClose: () => void;
}

export function ScreenSharePickerModal({
  open,
  sources,
  loading,
  onRefresh,
  onSelect,
  onClose,
}: ScreenSharePickerModalProps) {
  const { t } = useLanguage();

  if (!open || typeof document === 'undefined') return null;

  const screens = sources.filter((s) => s.kind === 'screen');
  const windows = sources.filter((s) => s.kind === 'window');

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[135] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chatly-screen-picker-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[#2C2C28] bg-[#161614] text-[#F5F4F0] shadow-2xl overflow-hidden animate-chatly-in"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#262622]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/20 text-[#60A5FA] flex items-center justify-center shrink-0">
              <MonitorUp className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="chatly-screen-picker-title"
                className="font-display text-base font-semibold tracking-tight truncate"
              >
                {t('screenPicker.title')}
              </h2>
              <p className="text-xs text-[#9A9A92] truncate">
                {t('screenPicker.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              title={t('screenPicker.refresh')}
              aria-label={t('screenPicker.refresh')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#232320] hover:bg-[#2F2F2B] text-xs font-medium text-[#E4E4E0] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t('screenPicker.refresh')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="p-1.5 rounded-lg text-[#9A9A92] hover:text-white hover:bg-[#232320] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && sources.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#9A9A92]">
              <Loader2 className="w-5 h-5 animate-spin text-[#60A5FA]" />
              <span>{t('screenPicker.loading')}</span>
            </div>
          ) : sources.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#9A9A92]">
              {t('screenPicker.empty')}
            </div>
          ) : (
            <>
              {screens.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9A9A92]">
                    <Monitor className="w-3.5 h-3.5" />
                    <span>{t('screenPicker.screensSection')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {screens.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => onSelect(src.id)}
                        className="group text-left rounded-xl border border-[#2C2C28] bg-[#1E1E1B] hover:border-[#3B82F6] hover:bg-[#232320] overflow-hidden transition-all cursor-pointer"
                      >
                        <div className="aspect-video w-full bg-black/60 overflow-hidden flex items-center justify-center">
                          {src.thumbnailDataUrl ? (
                            <img
                              src={src.thumbnailDataUrl}
                              alt={src.name}
                              className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform"
                            />
                          ) : (
                            <Monitor className="w-8 h-8 text-[#575652]" />
                          )}
                        </div>
                        <div className="px-3 py-2 flex items-center gap-2 border-t border-[#262622]">
                          <Monitor className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                          <span className="text-xs font-medium text-[#F5F4F0] truncate">
                            {src.name}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {windows.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9A9A92]">
                    <AppWindow className="w-3.5 h-3.5" />
                    <span>{t('screenPicker.windowsSection')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {windows.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => onSelect(src.id)}
                        className="group text-left rounded-xl border border-[#2C2C28] bg-[#1E1E1B] hover:border-[#3B82F6] hover:bg-[#232320] overflow-hidden transition-all cursor-pointer"
                      >
                        <div className="aspect-video w-full bg-black/60 overflow-hidden flex items-center justify-center">
                          {src.thumbnailDataUrl ? (
                            <img
                              src={src.thumbnailDataUrl}
                              alt={src.name}
                              className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform"
                            />
                          ) : (
                            <AppWindow className="w-8 h-8 text-[#575652]" />
                          )}
                        </div>
                        <div className="px-3 py-2 flex items-center gap-2 border-t border-[#262622]">
                          {src.appIconDataUrl ? (
                            <img
                              src={src.appIconDataUrl}
                              alt=""
                              className="w-4 h-4 rounded-xs object-contain shrink-0"
                            />
                          ) : (
                            <AppWindow className="w-3.5 h-3.5 text-[#9A9A92] shrink-0" />
                          )}
                          <span className="text-xs font-medium text-[#F5F4F0] truncate">
                            {src.name}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#262622] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-[#2C2C28] bg-[#1E1E1B] hover:bg-[#2A2A26] text-xs font-medium text-[#E4E4E0] transition-colors cursor-pointer"
          >
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
