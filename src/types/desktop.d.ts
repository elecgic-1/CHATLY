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
  retryConnection?: () => Promise<void>;
  reload?: () => Promise<void>;
  focusWindow?: () => void;
  flashWindow?: () => void;
  setUnreadCount?: (count: number) => void;
  getZoomFactor?: () => Promise<number>;
  setZoomFactor?: (factor: number) => Promise<number>;
  zoomStep?: (delta: number) => Promise<number>;
  resetZoom?: () => Promise<number>;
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
