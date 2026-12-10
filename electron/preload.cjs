// Ponte mínima e segura entre a página e o processo principal (sem expor o Node).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  /** Ajusta as cores dos botões nativos (minimizar/maximizar/fechar) ao tema. */
  definirBarra: (cor, simbolo) => ipcRenderer.send('barra-titulo', { cor, simbolo }),
  abrirPastaDados: () => ipcRenderer.send('abrir-pasta-dados'),
});
