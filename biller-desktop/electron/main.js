const { app, BrowserWindow, ipcMain, Notification, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const dgram = require('node:dgram');
const http = require('node:http');

const IS_DEV = process.env.POS_DEV === '1';
const DEV_URL = process.env.POS_BILLER_DEV_URL || 'http://localhost:5174';
const APP_TITLE = 'POS Biller';

const CONFIG_DIR = path.join(app.getPath('appData'), 'POS-Biller');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const LOG_DIR = path.join(CONFIG_DIR, 'logs');

function ensureDirs() {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

function writeLog(level, message) {
  try {
    ensureDirs();
    const line = `${new Date().toISOString()} [${level}] ${message}\n`;
    fs.appendFileSync(path.join(LOG_DIR, 'biller-desktop.log'), line, 'utf8');
  } catch {
    // Ignore logging errors
  }
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    }
  } catch (err) {
    writeLog('ERROR', `Failed to load config: ${err.message}`);
  }
  return {
    serverHost: '127.0.0.1',
    serverPort: 8000,
    deviceId: os.hostname(),
    terminalId: 'COUNTER-1',
    connectionTimeoutMs: 5000,
    launchOnStartup: false,
  };
}

function saveConfig(nextConfig) {
  ensureDirs();
  const current = loadConfig();
  const merged = { ...current, ...nextConfig };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function resolveRendererEntry() {
  const packagedPath = path.join(__dirname, '..', 'renderer', 'index.html');
  if (fs.existsSync(packagedPath)) {
    return packagedPath;
  }
  return path.join(__dirname, '..', '..', 'billerfrontend', 'dist', 'index.html');
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    title: APP_TITLE,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault();
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    writeLog('ERROR', `Renderer process gone: ${details.reason}`);
    dialog.showErrorBox(APP_TITLE, `The application window crashed (${details.reason}). Reloading...`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  });

  if (IS_DEV) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(resolveRendererEntry());
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC Handlers
ipcMain.handle('pos:get-config', () => loadConfig());

ipcMain.handle('pos:save-config', (_event, partial) => {
  if (!partial || typeof partial !== 'object') {
    throw new Error('Invalid configuration payload');
  }
  return saveConfig(partial);
});

ipcMain.handle('pos:get-app-info', () => ({
  appName: APP_TITLE,
  role: 'biller',
  version: app.getVersion(),
  isDev: IS_DEV,
}));

ipcMain.handle('pos:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('pos:notify', (_event, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({
      title: String(title || APP_TITLE),
      body: String(body || ''),
    }).show();
    return true;
  }
  return false;
});

ipcMain.handle('pos:discover-servers', () => {
  return new Promise((resolve) => {
    const found = new Map();
    const socket = dgram.createSocket('udp4');
    const DISCOVERY_PORT = 41234;
    const probe = Buffer.from('POS_DISCOVER_V1');

    const finish = () => {
      try { socket.close(); } catch { /* ignore */ }
      resolve(Array.from(found.values()));
    };

    socket.on('error', () => finish());
    socket.on('message', (msg, rinfo) => {
      try {
        const data = JSON.parse(msg.toString('utf8'));
        if (data?.service === 'pos-api') {
          const host = data.host || rinfo.address;
          const port = Number(data.port || 8000);
          found.set(`${host}:${port}`, { host, port, name: data.name || 'POS Server' });
        }
      } catch {
        /* ignore malformed packets */
      }
    });

    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
        socket.send(probe, 0, probe.length, DISCOVERY_PORT, '255.255.255.255');
      } catch {
        finish();
      }
    });

    setTimeout(finish, 2000);
  });
});

ipcMain.handle('pos:test-connection', (_event, { host, port = 8000, timeoutMs = 4000 }) => {
  return new Promise((resolve) => {
    if (!host || typeof host !== 'string') {
      resolve({ ok: false, error: 'Invalid host' });
      return;
    }
    const req = http.get(
      { host: host.trim(), port: Number(port), path: '/health', timeout: Number(timeoutMs) },
      (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          resolve({ ok: res.statusCode === 200, statusCode: res.statusCode, body });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'Connection timed out' });
    });
    req.on('error', (err) => {
      resolve({ ok: false, error: err.message });
    });
  });
});

ipcMain.handle('pos:print-pdf', async (_event, pdfBase64) => {
  const pdfBuffer = Buffer.from(pdfBase64, 'base64');
  const tempPdf = path.join(os.tmpdir(), `pos-bill-${Date.now()}.pdf`);
  fs.writeFileSync(tempPdf, pdfBuffer);

  const pdfUrl = `file://${tempPdf}`.replace(/#/g, '%23');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body,embed{margin:0;padding:0;width:100%;height:100%;overflow:hidden}</style></head><body><embed type="application/pdf" src="${pdfUrl}" width="100%" height="100%" internalinstanceurl="true"></embed></body></html>`;
  const tempHtml = path.join(os.tmpdir(), `pos-bill-print-${Date.now()}.html`);
  fs.writeFileSync(tempHtml, html);

  const printWin = new BrowserWindow({
    show: true,
    width: 900,
    height: 700,
    webPreferences: { sandbox: false },
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      try {
        if (!printWin.isDestroyed()) printWin.close();
      } catch {
        // ignore
      }
      try { fs.unlinkSync(tempPdf); } catch { /* ignore */ }
      try { fs.unlinkSync(tempHtml); } catch { /* ignore */ }
      if (err) reject(err); else resolve();
    };

    printWin.webContents.on('did-finish-load', () => {
      // Small delay so the PDF embed is fully rendered before printing.
      setTimeout(() => {
        try {
          printWin.webContents.print({ silent: false, printToFile: false });
        } catch {
          // print may fail if the viewer plugin isn't ready; window stays open.
        }
        // Keep the window open long enough for the user to print, then close.
        setTimeout(finish, 20000);
      }, 800);
    });

    printWin.webContents.on('failed-to-load', () => {
      finish(new Error('Failed to load print page'));
    });

    printWin.loadURL(`file://${tempHtml}`);
  });
});

process.on('uncaughtException', (err) => {
  writeLog('ERROR', `Uncaught exception: ${err.stack || err.message}`);
});

process.on('unhandledRejection', (reason) => {
  writeLog('ERROR', `Unhandled rejection: ${reason}`);
});

app.whenReady().then(() => {
  writeLog('INFO', `${APP_TITLE} starting (dev=${IS_DEV})`);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  writeLog('INFO', `${APP_TITLE} shutting down`);
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
