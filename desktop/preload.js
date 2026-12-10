// Lo único que la interfaz puede pedirle al sistema.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pyrohornsDesktop', {
  storeGet: (key) => ipcRenderer.sendSync('store-get', key),
  storeSet: (key, value) => ipcRenderer.sendSync('store-set', key, value),
  models: () => ipcRenderer.invoke('models'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  start: (file) => ipcRenderer.invoke('engine-start', file),
  stop: () => ipcRenderer.invoke('engine-stop'),
  status: () => ipcRenderer.invoke('engine-status'),
  download: (url, file, sha256) => ipcRenderer.invoke('download', url, file, sha256),
});
