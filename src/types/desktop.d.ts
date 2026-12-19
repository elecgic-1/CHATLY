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
  getAppUrl?: () => Promise<string>;
  saveAppUrl?: (url: string) => Promise<string>;
  retryConnection?: () => Promise<void>;
  openServerSetup?: () => Promise<void>;
  reload?: () => Promise<void>;
  setUnreadCount?: (count: number) => void;
  getAutoStart?: () => Promise<boolean>;
  setAutoStart?: (enabled: boolean) => Promise<boolean>;
  startGoogleAuth?: () => Promise<{ started: boolean }>;
  cancelGoogleAuth?: () => Promise<boolean>;
  onGoogleAuthResult?: (callback: (payload: ChatlyGoogleAuthResult) => void) => () => void;
  onGoogleAuthError?: (callback: (payload: ChatlyGoogleAuthError) => void) => () => void;
}

declare global {
  interface Window {
    chatlyDesktop?: ChatlyDesktopBridge;
  }
}

export {};
