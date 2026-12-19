import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { Avatar } from '../components/common/Avatar';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastAvatar {
  src?: string | null;
  name: string;
  isGroup?: boolean;
}

export interface ToastOptions {
  avatar?: ToastAvatar;
  onClick?: () => void;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  kind: ToastKind;
  avatar?: ToastAvatar;
  onClick?: () => void;
}

interface ToastContextValue {
  showToast: (
    title: string,
    kind?: ToastKind,
    description?: string,
    options?: ToastOptions
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, kind: ToastKind = 'info', description?: string, options?: ToastOptions) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          title,
          kind,
          description,
          avatar: options?.avatar,
          onClick: options?.onClick,
        },
      ]);
      setTimeout(() => {
        dismiss(id);
      }, options?.durationMs ?? 4500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-4 z-50 flex flex-col gap-2 w-[calc(100vw-1.5rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            onClick={() => {
              if (toast.onClick) {
                toast.onClick();
                dismiss(toast.id);
              }
            }}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-4 py-3 shadow-lg text-[#141413] dark:text-[#F5F4F0] animate-chatly-in ${
              toast.onClick ? 'cursor-pointer hover:border-[#2563EB]/45 transition-colors' : ''
            }`}
          >
            {toast.avatar ? (
              <Avatar
                src={toast.avatar.src}
                name={toast.avatar.name}
                size="sm"
                isGroup={toast.avatar.isGroup}
                className="shrink-0 mt-0.5"
              />
            ) : (
              <>
                {toast.kind === 'success' && (
                  <CheckCircle2 className="w-4.5 h-4.5 text-[#16A34A] shrink-0 mt-0.5" />
                )}
                {toast.kind === 'error' && (
                  <AlertCircle className="w-4.5 h-4.5 text-[#DC2626] shrink-0 mt-0.5" />
                )}
                {toast.kind === 'info' && (
                  <Info className="w-4.5 h-4.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                )}
              </>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-snug truncate">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[#575652] dark:text-[#B4B3AC] mt-0.5 leading-relaxed line-clamp-2">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismiss(toast.id);
              }}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
