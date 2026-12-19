const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chatlyDesktop', {
  isDesktop: true,
  platform: process.platform,
  getAppUrl: () => ipcRenderer.invoke('chatly:get-app-url'),
  retryConnection: () => ipcRenderer.invoke('chatly:retry-connection'),
  reload: () => ipcRenderer.invoke('chatly:reload'),
  focusWindow: () => ipcRenderer.send('chatly:focus-window'),
  flashWindow: () => ipcRenderer.send('chatly:flash-window'),
  setUnreadCount: (count) => ipcRenderer.send('chatly:set-unread', count),
  getZoomFactor: () => ipcRenderer.invoke('chatly:get-zoom'),
  setZoomFactor: (factor) => ipcRenderer.invoke('chatly:set-zoom', factor),
  zoomStep: (delta) => ipcRenderer.invoke('chatly:zoom-step', delta),
  resetZoom: () => ipcRenderer.invoke('chatly:reset-zoom'),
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
