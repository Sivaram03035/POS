const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('posDesktop', {
  getConfig: () => ipcRenderer.invoke('pos:get-config'),
  saveConfig: (partial) => ipcRenderer.invoke('pos:save-config', partial),
  getAppInfo: () => ipcRenderer.invoke('pos:get-app-info'),
  toggleFullScreen: () => ipcRenderer.invoke('pos:toggle-fullscreen'),
  notify: (title, body) => ipcRenderer.invoke('pos:notify', { title, body }),
  discoverServers: () => ipcRenderer.invoke('pos:discover-servers'),
  testConnection: (host, port, timeoutMs) =>
    ipcRenderer.invoke('pos:test-connection', { host, port, timeoutMs }),
  getServiceStatus: () => ipcRenderer.invoke('pos:get-service-status'),
  startServices: () => ipcRenderer.invoke('pos:start-services'),
  printPdf: (pdfBase64) => ipcRenderer.invoke('pos:print-pdf', pdfBase64),
});
