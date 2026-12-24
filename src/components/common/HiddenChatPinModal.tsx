import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { isValidPinFormat, verifyAppLockPin, hasAppLockPin } from '../../utils/appLock';

interface HiddenChatPinModalProps {
  open: boolean;
  mode: 'unlock' | 'setup';
  title?: string;
  subtitle?: string;
  onVerifyPin?: (pin: string) => Promise<boolean>;
  onSetupPin?: (pin: string) => Promise<void>;
  onClose: () => void;
}

export function HiddenChatPinModal({
  open,
  mode,
  title,
  subtitle,
  onVerifyPin,
  onSetupPin,
  onClose,
}: HiddenChatPinModalProps) {
  const { t } = useLanguage();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setPin('');
      setConfirmPin('');
      setError('');
      setBusy(false);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, mode]);

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (!isValidPinFormat(pin)) {
      setError(t('appLock.invalidPin'));
      return;
    }

    if (mode === 'setup') {
      if (pin !== confirmPin) {
        setError(t('appLock.pinMismatch'));
        return;
      }
      if (hasAppLockPin()) {
        const sameAsAppLock = await verifyAppLockPin(pin);
        if (sameAsAppLock) {
          setError(t('hidden.mustDifferFromAppLock'));
          return;
        }
      }
      if (!onSetupPin) return;
      setBusy(true);
      try {
        await onSetupPin(pin);
        onClose();
      } catch (err: unknown) {
        setError((err as Error)?.message || t('appLock.invalidPin'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!onVerifyPin) return;
    setBusy(true);
    try {
      const ok = await onVerifyPin(pin);
      if (!ok) {
        setError(t('hidden.wrongPin'));
        setPin('');
        inputRef.current?.focus();
      }
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs rounded-2xl border border-[#DFDFDA] dark:border-[#282825] bg-[#FFFFFF] dark:bg-[#141413] p-5 shadow-2xl space-y-4 animate-chatly-in"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                {title || (mode === 'setup' ? t('hidden.setupTitle') : t('hidden.unlockTitle'))}
              </h3>
              <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] mt-0.5">
                {subtitle || (mode === 'setup' ? t('hidden.setupDesc') : t('hidden.unlockDesc'))}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.cancel')}
            className="p-1 rounded-lg text-[#6E6E68] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-2">
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                setError('');
              }}
              placeholder={t('appLock.pinPlaceholder')}
              className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:border-[#2563EB]"
            />
            {mode === 'setup' && (
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setError('');
                }}
                placeholder={t('appLock.confirmPinLabel')}
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-4 py-2.5 text-center font-mono text-sm tracking-[0.25em] text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:border-[#2563EB]"
              />
            )}
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400 text-center">{error}</p>}

          <button
            type="submit"
            disabled={pin.length < 4 || (mode === 'setup' && confirmPin.length < 4) || busy}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {mode === 'setup' ? t('hidden.savePinBtn') : t('hidden.unlockBtn')}
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
