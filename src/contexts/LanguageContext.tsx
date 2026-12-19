import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import type { AppLanguage } from '../types/chatly';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'chatly_language';

function normalizeLang(value?: string | null): AppLanguage {
  return value === 'vi' ? 'vi' : 'en';
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  t: (key) => TRANSLATIONS.en[key] ?? key,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'vi' || saved === 'en') return saved;
    } catch {
      // ignore storage failures
    }
    return 'en';
  });

  const applyLanguage = useCallback((lang: AppLanguage) => {
    const normalized = normalizeLang(lang);
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // ignore storage failures
    }
    setLanguageState(normalized);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = normalized;
    }
    window.chatlyDesktop?.setLanguage?.(normalized)?.catch?.(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    window.chatlyDesktop?.setLanguage?.(language)?.catch?.(() => {});
  }, [language]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'en' || e.newValue === 'vi')) {
        setLanguageState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);

    const offDesktop = window.chatlyDesktop?.onLanguageChanged?.((next) => {
      const normalized = normalizeLang(next);
      try {
        localStorage.setItem(STORAGE_KEY, normalized);
      } catch {
        // ignore storage failures
      }
      setLanguageState(normalized);
    });

    return () => {
      window.removeEventListener('storage', onStorage);
      offDesktop?.();
    };
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
      let text = dict[key] ?? TRANSLATIONS.en[key] ?? key;
      if (vars) {
        Object.entries(vars).forEach(([k, v]) => {
          text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        });
      }
      return text;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage: applyLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
