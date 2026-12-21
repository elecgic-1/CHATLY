export interface ChatlyGoogleAuthResult {
  idToken: string | null;
  accessToken: string | null;
}

export interface ChatlyGoogleAuthError {
  message?: string;
}

export interface ChatlyDesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  deviceId?: string;
  getDeviceId?: () => Promise<string>;
  getAppUrl?: () => Promise<string>;
  getAppVersion?: () => Promise<string>;
  getBuildCode?: () => Promise<string>;
  getBuildInfo?: () => Promise<{ version: string; buildCode: string }>;
  openExternal?: (url: string) => Promise<boolean>;
  retryConnection?: () => Promise<void>;
  reload?: () => Promise<void>;
  focusWindow?: () => void;
  flashWindow?: () => void;
  showNotification?: (payload: {
    title: string;
    body: string;
    tag?: string;
    routePath?: string;
  }) => void;
  onNotificationClicked?: (callback: (routePath: string) => void) => () => void;
  setUnreadCount?: (count: number) => void;
  getZoomFactor?: () => Promise<number>;
  setZoomFactor?: (factor: number) => Promise<number>;
  zoomStep?: (delta: number) => Promise<number>;
  resetZoom?: () => Promise<number>;
  getAutoStart?: () => Promise<boolean>;
  setAutoStart?: (enabled: boolean) => Promise<boolean>;
  getLanguage?: () => Promise<'en' | 'vi'>;
  setLanguage?: (lang: 'en' | 'vi') => Promise<'en' | 'vi'>;
  onLanguageChanged?: (callback: (lang: 'en' | 'vi') => void) => () => void;
  startGoogleAuth?: () => Promise<{ started: boolean }>;
  cancelGoogleAuth?: () => Promise<boolean>;
  onGoogleAuthResult?: (callback: (payload: ChatlyGoogleAuthResult) => void) => () => void;
  onGoogleAuthError?: (callback: (payload: ChatlyGoogleAuthError) => void) => () => void;
  openCallWindow?: (routePath: string, callType: 'voice' | 'video') => Promise<boolean>;
  closeCallWindow?: () => Promise<boolean>;
  focusCallWindow?: () => Promise<boolean>;
  isCallWindowOpen?: () => Promise<boolean>;
  onCallWindowClosed?: (callback: () => void) => () => void;
  onCallHangupRequested?: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    chatlyDesktop?: ChatlyDesktopBridge;
  }
}

export {};
