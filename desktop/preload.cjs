const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chatlyDesktop', {
  isDesktop: true,
  platform: process.platform,
  getAppUrl: () => ipcRenderer.invoke('chatly:get-app-url'),
  saveAppUrl: (url) => ipcRenderer.invoke('chatly:save-app-url', url),
  retryConnection: () => ipcRenderer.invoke('chatly:retry-connection'),
  openServerSetup: () => ipcRenderer.invoke('chatly:open-server-setup'),
  reload: () => ipcRenderer.invoke('chatly:reload'),
  setUnreadCount: (count) => ipcRenderer.send('chatly:set-unread', count),
  getAutoStart: () => ipcRenderer.invoke('chatly:get-auto-start'),
  setAutoStart: (enabled) => ipcRenderer.invoke('chatly:set-auto-start', enabled),
  startGoogleAuth: () => ipcRenderer.invoke('chatly:start-google-auth'),
  cancelGoogleAuth: () => ipcRenderer.invoke('chatly:cancel-google-auth'),
  onGoogleAuthResult: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('chatly:google-auth-result', handler);
    return () => ipcRenderer.removeListener('chatly:google-auth-result', handler);
  },
  onGoogleAuthError: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('chatly:google-auth-error', handler);
    return () => ipcRenderer.removeListener('chatly:google-auth-error', handler);
  },
});
