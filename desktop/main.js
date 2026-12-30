// PyroHorns en el computador: la misma interfaz (compilada para web) con el motor llama.cpp al lado.
const { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, shell } = require('electron');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PORT = 8808;
const resource = (name) => (app.isPackaged ? path.join(process.resourcesPath, name) : path.join(__dirname, name));

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
};
const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(`${file}.tmp`, file);
};

// ---- Datos: las conversaciones y finanzas se guardan cifradas con la clave del llavero del sistema (KWallet o GNOME en Linux, DPAPI en Windows).
const storeFile = () => path.join(app.getPath('userData'), 'datos.json');
let store = null;
const encrypted = () => safeStorage.isEncryptionAvailable();
function loadStore() {
  store ??= readJson(storeFile());
  return store;
}
ipcMain.on('store-get', (event, key) => {
  const item = loadStore()[key];
  if (!item) return void (event.returnValue = null);
  try {
    event.returnValue = item.enc ? safeStorage.decryptString(Buffer.from(item.v, 'base64')) : item.v;
  } catch {
    // Si el llavero no abre, no se sigue: la app guardaría vacío encima de tus datos.
    dialog.showErrorBox('PyroHorns', 'No se pudo abrir el llavero del sistema. Desbloquéalo y vuelve a abrir la app.');
    app.exit(1);
  }
});
ipcMain.on('store-set', (event, key, value) => {
  const enc = encrypted();
  loadStore()[key] = { enc, v: enc ? safeStorage.encryptString(value).toString('base64') : value };
  writeJson(storeFile(), store);
  event.returnValue = true;
});

// ---- Modelos y motor
const configFile = () => path.join(app.getPath('userData'), 'motor.json');
const modelsDir = () => readJson(configFile()).dir || path.join(os.homedir(), 'PyroHorns', 'modelos');
const remember = (patch) => writeJson(configFile(), { ...readJson(configFile()), ...patch });

let engine = null;
let engineModel = '';
let engineLog = '';
let progress = null;

function listModels() {
  const dir = modelsDir();
  fs.mkdirSync(dir, { recursive: true });
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith('.gguf') && !name.toLowerCase().startsWith('mmproj'))
    .map((name) => ({ name, bytes: fs.statSync(path.join(dir, name)).size, vision: !!findMmproj(dir, name) }));
  return { dir, files, secure: encrypted() };
}

/** El complemento de visión (mmproj) de un modelo: el archivo `mmproj*.gguf` que comparte su nombre base. Sin él, el motor no ve imágenes. */
function findMmproj(dir, modelFile) {
  const base = (n) => n.toLowerCase().replace(/^mmproj[-_.]?/, '').replace(/\.gguf$/, '').replace(/[-_.](q\d\w*|f16|f32|bf16|fp16)$/g, '').replace(/[-_.](q\d\w*|f16|f32|bf16|fp16)$/g, '');
  const mine = base(modelFile);
  const found = fs.readdirSync(dir).filter((n) => n.toLowerCase().startsWith('mmproj') && n.toLowerCase().endsWith('.gguf'));
  return found.find((n) => base(n) === mine || base(n).includes(mine) || mine.includes(base(n))) ?? null;
}

function stopEngine() {
  engine?.kill();
  engine = null;
  engineModel = '';
}

function startEngine(file) {
  const model = path.join(modelsDir(), path.basename(file));
  if (!fs.existsSync(model)) throw new Error('Ese modelo ya no está en la carpeta.');
  stopEngine();
  const dir = resource('llama');
  engineLog = '';
  const mmproj = findMmproj(modelsDir(), path.basename(file));
  const args = ['-m', model, ...(mmproj ? ['--mmproj', path.join(modelsDir(), mmproj)] : []), '--host', '127.0.0.1', '--port', String(PORT), '-c', '16384', '-ngl', '99', '--jinja'];
  // En Windows el motor es llama-server.exe y sus DLL van a su lado (se buscan por PATH); en Linux, por LD_LIBRARY_PATH.
  const windows = process.platform === 'win32';
  const child = spawn(path.join(dir, windows ? 'llama-server.exe' : 'llama-server'), args, {
    env: windows ? { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH ?? ''}` } : { ...process.env, LD_LIBRARY_PATH: dir },
    windowsHide: true,
  });
  const keep = (data) => (engineLog = (engineLog + data).slice(-2000));
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  child.on('error', (e) => keep(e.message));
  child.on('exit', () => engine === child && (engine = null));
  engine = child;
  engineModel = path.basename(file);
  remember({ model: engineModel });
}

async function status() {
  let ready = false;
  try {
    ready = (await net.fetch(`http://127.0.0.1:${PORT}/health`)).ok;
  } catch {
    // Aún no escucha.
  }
  return { running: !!engine, ready, model: engineModel, log: engineLog.trim().split('\n').slice(-6).join('\n'), progress };
}

async function download(url, file, sha256) {
  if (!url.startsWith('https://huggingface.co/')) throw new Error('Solo se descarga de Hugging Face.');
  const target = path.join(modelsDir(), path.basename(file));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const response = await net.fetch(url);
  if (!response.ok) throw new Error(`Hugging Face respondió ${response.status}.`);
  const total = Number(response.headers.get('content-length')) || 0;
  const out = fs.createWriteStream(`${target}.part`);
  const hash = createHash('sha256');
  let done = 0;
  try {
    for await (const chunk of response.body) {
      hash.update(chunk);
      done += chunk.length;
      progress = { file, done, total };
      if (!out.write(chunk)) await new Promise((resolve) => out.once('drain', resolve));
    }
    await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
    fs.renameSync(`${target}.part`, target);
  } finally {
    progress = null;
    fs.rmSync(`${target}.part`, { force: true });
  }
  return { verified: !sha256 || hash.digest('hex') === sha256 };
}

ipcMain.handle('models', () => listModels());
ipcMain.handle('choose-folder', async () => {
  const picked = await dialog.showOpenDialog({ properties: ['openDirectory'], defaultPath: modelsDir() });
  if (!picked.canceled) remember({ dir: picked.filePaths[0] });
  return listModels();
});
ipcMain.handle('engine-start', (_e, file) => startEngine(file));
ipcMain.handle('engine-stop', () => stopEngine());
ipcMain.handle('engine-status', () => status());
ipcMain.handle('download', (_e, url, file, sha256) => download(url, file, sha256));

// ---- Ventana
// Lo que el navegador dibuja por su cuenta y desentona con la app.
const LOOK = `::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
::-webkit-scrollbar-thumb { background: rgba(140, 140, 150, 0.35); border-radius: 8px; }
textarea { resize: none !important; }`;
const openOutside = (url) => {
  if (/^(https?|tel|mailto):/i.test(url)) void shell.openExternal(url);
};

function createWindow() {
  const window = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    backgroundColor: '#0E0E10',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  window.webContents.on('dom-ready', () => void window.webContents.insertCSS(LOOK));
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('app://')) return;
    event.preventDefault();
    openOutside(url);
  });
  void window.loadURL('app://pyrohorns/');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => BrowserWindow.getAllWindows()[0]?.focus());
  app.whenReady().then(() => {
    const web = resource('web');
    protocol.handle('app', (request) => {
      const asked = path.normalize(path.join(web, decodeURIComponent(new URL(request.url).pathname)));
      // La app es de una sola página: cualquier otra dirección es una pantalla suya.
      const file = asked.startsWith(web + path.sep) && fs.existsSync(asked) && fs.statSync(asked).isFile() ? asked : path.join(web, 'index.html');
      return net.fetch(pathToFileURL(file).toString());
    });
    Menu.setApplicationMenu(null);
    createWindow();
    const last = readJson(configFile()).model;
    if (last) {
      try {
        startEngine(last);
      } catch {
        // Se movió o se borró: se elige otro en «Mi PC».
      }
    }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('quit', stopEngine);
}
