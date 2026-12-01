const { app, BrowserWindow, protocol, shell, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

/* ---------------------------------------------------------
   用自定义协议加载页面，而不是 file:// 或随机端口：
   - file:// 下 IndexedDB 受限
   - http://127.0.0.1:随机端口 每次启动源都会变，本地数据会读不到
   app://award/ 是稳定的“标准 + 安全”源，数据才能长期保存
   --------------------------------------------------------- */
const SCHEME = 'app';
const HOST = 'award';
const ROOT = path.join(__dirname, 'app');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    stream: true,
    corsEnabled: true
  }
}]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const mimeOf = p => MIME[path.extname(p).toLowerCase()] || 'application/octet-stream';

async function handleRequest(request) {
  const u = new URL(request.url);
  let p = decodeURIComponent(u.pathname);
  if (!p || p === '/') p = '/index.html';

  const file = path.join(ROOT, p);
  const rootWithSep = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;

  if (!file.startsWith(rootWithSep)) {
    return new Response('Forbidden', { status: 403 });
  }

  try {
    const data = await fs.promises.readFile(file);
    return new Response(data, { headers: { 'content-type': mimeOf(file) } });
  } catch (e) {
    return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#F7F5F0',
    title: '获奖档案',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadURL(`${SCHEME}://${HOST}/index.html`);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('before-input-event', (e, input) => {
    if (input.control && input.shift && String(input.key).toLowerCase() === 'i') {
      win.webContents.toggleDevTools();
      e.preventDefault();
    }
  });
}

app.whenReady().then(() => {
  protocol.handle(SCHEME, handleRequest);
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => app.quit());
