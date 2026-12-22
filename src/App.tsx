import { useEffect, useRef } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ThemeProvider } from './contexts/ThemeContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CallProvider } from './contexts/CallContext';
import { UpdateNotifier } from './components/common/UpdateNotifier';
import { AppLockOverlay } from './components/common/AppLockOverlay';
import { AppRoutes } from './routes/AppRoutes';

function LanguageSync() {
  const { privateInfo } = useAuth();
  const { setLanguage } = useLanguage();
  const remoteLang = privateInfo?.settings?.language;
  const lastRemoteRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if ((remoteLang === 'en' || remoteLang === 'vi') && remoteLang !== lastRemoteRef.current) {
      lastRemoteRef.current = remoteLang;
      setLanguage(remoteLang);
    }
  }, [remoteLang, setLanguage]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <LanguageSync />
              <CallProvider>
                <BrowserRouter>
                  <AppRoutes />
                  <UpdateNotifier />
                  <AppLockOverlay />
                </BrowserRouter>
              </CallProvider>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
