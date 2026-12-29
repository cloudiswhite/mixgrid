const { app, BrowserWindow, ipcMain, session, shell, dialog, powerSaveBlocker } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { startRemote } = require('./remote-server');
const PAGE = path.join(__dirname, '..', 'dist', 'index.html');
let win, remote;

// Pads harus tetap responsif saat aplikasi DJ ada di depan.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });

app.whenReady().then(() => {
  const ok = (p) => p === 'midi' || p === 'midiSysex' || p === 'fullscreen';
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(ok(p)));
  session.defaultSession.setPermissionCheckHandler((_w, p) => ok(p));
  win = new BrowserWindow({
    width: 1180, height: 800, minWidth: 380, minHeight: 560, backgroundColor: '#000000', title: 'MixGrid', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: false, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadFile(PAGE);
  powerSaveBlocker.start('prevent-display-sleep');
});
app.on('window-all-closed', () => { remote?.stop(); app.quit(); });

ipcMain.handle('remote-start', async () => {
  if (!remote) remote = await startRemote({ html: () => fs.readFileSync(PAGE), onEvent: (...a) => win?.webContents.send('remote', ...a) });
  return { urls: remote.urls };
});
ipcMain.handle('remote-stop', () => { remote?.stop(); remote = null; });
ipcMain.on('remote-send', (_e, id, text) => remote?.send(id, text));
ipcMain.handle('save', async (_e, name, text) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), path.basename(name)) });
  if (r.canceled) return false;
  await fs.promises.writeFile(r.filePath, text); return true;
});
const mixxxDirs = () => ({
  win32: [path.join(process.env.LOCALAPPDATA || '', 'Mixxx')],
  darwin: [path.join(os.homedir(), 'Library/Containers/org.mixxx.mixxx/Data/Library/Application Support/Mixxx'), path.join(os.homedir(), 'Library/Application Support/Mixxx')],
  linux: [path.join(os.homedir(), '.mixxx')],
})[process.platform] || [];
ipcMain.handle('install-mixxx', async (_e, xml) => {
  const base = mixxxDirs().find((d) => fs.existsSync(d));
  if (!base) return null;
  const dir = path.join(base, 'controllers'), file = path.join(dir, 'MixGrid.midi.xml');
  await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(file, xml); return file;
});
