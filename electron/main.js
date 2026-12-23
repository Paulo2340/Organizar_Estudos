// Processo principal do aplicativo desktop (Electron).
// A interface é a mesma do modo web; aqui só cuidamos da janela, do protocolo app:// e do menu.
import { app, BrowserWindow, Menu, protocol, shell, dialog, ipcMain, screen } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = normalize(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
const ESQUEMA = 'app';
const HOST = 'rotina';
const URL_INICIAL = `${ESQUEMA}://${HOST}/index.html`;
const NOME = 'Rotina de Estudos';
const ALTURA_BARRA = 40; // igual a --barra-janela em styles/base.css
const COR_FUNDO = '#16211d'; // igual a --fundo do tema escuro

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// Origem fixa e "segura" (necessária para módulos ES e para o localStorage persistir entre versões).
// codeCache guarda o JavaScript já compilado, para o app abrir mais rápido.
protocol.registerSchemesAsPrivileged([
  { scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

app.setName(NOME);
if (process.platform === 'win32') app.setAppUserModelId('br.rotinaestudos.app'); // notificações no Windows

// Uma única instância: abrir de novo só traz a janela existente para frente.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const j = BrowserWindow.getAllWindows()[0];
    if (j) {
      if (j.isMinimized()) j.restore();
      j.focus();
    }
  });
  app.whenReady().then(iniciar);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function registrarProtocolo() {
  protocol.handle(ESQUEMA, async (req) => {
    const url = new URL(req.url);
    if (url.host !== HOST) return new Response('Proibido', { status: 403 });
    const caminho = normalize(join(RAIZ, decodeURIComponent(url.pathname)));
    if (!caminho.startsWith(RAIZ + sep)) return new Response('Proibido', { status: 403 });
    try {
      const corpo = await readFile(caminho);
      return new Response(corpo, { headers: { 'Content-Type': TIPOS[extname(caminho)] || 'application/octet-stream' } });
    } catch {
      return new Response('Não encontrado', { status: 404 });
    }
  });
}

// ---------- posição/tamanho da janela ----------
const arquivoJanela = () => join(app.getPath('userData'), 'janela.json');

function lerEstadoJanela() {
  try {
    return JSON.parse(readFileSync(arquivoJanela(), 'utf8'));
  } catch {
    // Primeira abertura: janela grande (até 1500×940), sem passar da área útil da tela.
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    return { width: Math.min(1500, width), height: Math.min(940, height), maximizada: width < 1300 };
  }
}

function salvarEstadoJanela(j) {
  const estado = { ...j.getNormalBounds(), maximizada: j.isMaximized() };
  writeFile(arquivoJanela(), JSON.stringify(estado)).catch(() => {});
}

function criarJanela() {
  const salvo = lerEstadoJanela();
  const janela = new BrowserWindow({
    x: salvo.x,
    y: salvo.y,
    width: salvo.width,
    height: salvo.height,
    minWidth: 380,
    minHeight: 560,
    title: NOME,
    icon: join(RAIZ, 'build', 'icon.png'),
    backgroundColor: COR_FUNDO,
    show: false,
    // O topo da página vira a barra de título; os botões nativos ficam sobrepostos à direita.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: COR_FUNDO, symbolColor: '#eef3ee', height: ALTURA_BARRA },
    webPreferences: {
      preload: join(RAIZ, 'electron', 'preload.cjs'),
      contextIsolation: true,
      sandbox: false, // com sandbox o processo da página trava em alguns Windows (tela azul vazia)
      nodeIntegration: false,
      // Mantém o timer do Pomodoro e o aviso sonoro pontuais mesmo com a janela minimizada.
      backgroundThrottling: false,
      spellcheck: true,
    },
  });
  if (salvo.maximizada) janela.maximize();

  janela.once('ready-to-show', () => janela.show());
  janela.on('close', () => salvarEstadoJanela(janela));

  // Links externos (ex.: nas informações das disciplinas) abrem no navegador padrão.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith(`${ESQUEMA}://${HOST}/`)) {
      ev.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });

  janela.loadURL(URL_INICIAL);
  return janela;
}

function montarMenu() {
  const irPara = (aba) => (_item, j) => j?.webContents.executeJavaScript(`location.hash = '#${aba}'`);
  const modelo = [
    {
      label: '&Arquivo',
      submenu: [
        { label: 'Hoje', accelerator: 'CmdOrCtrl+1', click: irPara('hoje') },
        { label: 'Disciplinas', accelerator: 'CmdOrCtrl+2', click: irPara('disciplinas') },
        { label: 'Pomodoro', accelerator: 'CmdOrCtrl+3', click: irPara('pomodoro') },
        { label: 'Histórico', accelerator: 'CmdOrCtrl+4', click: irPara('historico') },
        { label: 'Ajustes (backup, tema)', accelerator: 'CmdOrCtrl+,', click: irPara('ajustes') },
        { type: 'separator' },
        { label: 'Abrir pasta de dados', click: () => shell.openPath(app.getPath('userData')) },
        { type: 'separator' },
        { label: 'Sair', role: 'quit' },
      ],
    },
    {
      label: '&Exibir',
      submenu: [
        { label: 'Recarregar', role: 'reload' },
        { type: 'separator' },
        { label: 'Aumentar zoom', role: 'zoomIn' },
        { label: 'Diminuir zoom', role: 'zoomOut' },
        { label: 'Zoom padrão', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Tela cheia', role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ label: 'Ferramentas do desenvolvedor', role: 'toggleDevTools' }]),
      ],
    },
    {
      label: 'Aj&uda',
      submenu: [
        {
          label: `Sobre o ${NOME}`,
          click: (_i, j) =>
            dialog.showMessageBox(j, {
              type: 'info',
              title: `Sobre o ${NOME}`,
              message: `${NOME} ${app.getVersion()}`,
              detail:
                'Organizador de estudos semanais: cronograma por pesos e timer Pomodoro.\n\n' +
                `Seus dados ficam em:\n${app.getPath('userData')}\n\n` +
                'Use Ajustes → Exportar JSON para fazer backup.',
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
}

const corValida = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);

function iniciar() {
  ipcMain.on('barra-titulo', (ev, { cor, simbolo } = {}) => {
    const j = BrowserWindow.fromWebContents(ev.sender);
    if (!j || !corValida(cor) || !corValida(simbolo)) return;
    j.setTitleBarOverlay({ color: cor, symbolColor: simbolo, height: ALTURA_BARRA });
    j.setBackgroundColor(cor);
  });
  ipcMain.on('abrir-pasta-dados', () => shell.openPath(app.getPath('userData')));
  registrarProtocolo();
  montarMenu();
  criarJanela();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && criarJanela());
}
