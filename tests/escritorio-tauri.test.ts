// El escritorio en Tauri (desktop-tauri/) debe ofrecer a la interfaz lo mismo que el de Electron (desktop/): mismas funciones del puente,
// y cada orden que la interfaz invoca debe existir en el Rust. No se compila aquí (no hay cargo): lo compila GitHub Actions.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

const ok = (msg: string, cond: unknown) => check(cond, msg);

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const preload = read('desktop/preload.js');
const puente = read('desktop-tauri/src/puente.js');
const main = read('desktop-tauri/src/main.rs');
const conf = JSON.parse(read('desktop-tauri/tauri.conf.json'));

const electronKeys = [...preload.matchAll(/^\s{2}(\w+):/gm)].map((m) => m[1] ?? '').sort();
const tauriKeys = [...puente.matchAll(/^\s{4}(\w+): function/gm)].map((m) => m[1] ?? '').sort();
ok('el puente de Tauri tiene todas las funciones del de Electron', electronKeys.every((k) => tauriKeys.includes(k)));
ok('son 8 funciones', electronKeys.length === 8);

const handler = /generate_handler!\[([^\]]+)\]/.exec(main)?.[1]?.split(',').map((s) => s.trim()) ?? [];
const invoked = [...puente.matchAll(/inv\('(\w+)'/g)].map((m) => m[1] ?? '');
ok('cada orden que la interfaz invoca está registrada en Rust', invoked.length > 0 && invoked.every((c) => handler.includes(c)));
ok('cada orden registrada tiene su #[tauri::command]', handler.every((c) => new RegExp(`#\\[tauri::command\\][\\s\\S]*?fn ${c}\\b`).test(main)));

// Los datos se leen de forma síncrona (como en Electron): el puente los recibe ya cargados.
ok('los datos llegan precargados', puente.includes('__DATOS__') && main.includes('replace("__DATOS__"'));
ok('solo se abren afuera http, https, tel y mailto', /http:\/\/.*https:\/\/.*tel:.*mailto:/s.test(main));
ok('las descargas se limitan a Hugging Face', read('desktop-tauri/src/motor.rs').includes('https://huggingface.co/'));
ok('el motor llama.cpp va dentro del paquete', conf.bundle.resources['../desktop/llama'] === 'llama');
ok('la interfaz es el mismo export web', conf.build.frontendDist === '../desktop/web');
ok('el puerto del motor es el mismo que en Electron', read('desktop-tauri/src/motor.rs').includes('PUERTO: u16 = 8808') && read('desktop/main.js').includes('PORT = 8808'));
ok('no se abre más que la ventana principal', JSON.stringify(conf.app.windows) === '[]' && main.includes('"main"'));

// Archivos: cada operación que pide la interfaz existe en Rust, y Metro cambia expo-file-system solo en web.
const rust = ['archivos', 'documentos', 'sistema', 'embeddings', 'main'].map((f) => read(`desktop-tauri/src/${f}.rs`)).join('\n');
const ts = ['src/desktop/fs/modulo-archivos.ts', 'src/desktop/fs/modulo-legacy.ts', 'modules/pyrohorns-llama/src/index.web.ts'].map(read).join('\n');
const ops = [...new Set([...ts.matchAll(/fs(?:Sync|Async)(?:<[^>]*(?:<[^>]*>)?[^>]*>)?\('(\w+)'/g)].map((m) => m[1] ?? ''))];
ok('hay operaciones de archivos en la interfaz', ops.length >= 20);
ok('cada operación de archivos de la interfaz existe en Rust', ops.every((o) => rust.includes(`"${o}"`)));
ok('Metro cambia expo-file-system solo en web', /platform === 'web'/.test(read('metro.config.js')) && read('metro.config.js').includes('modulo-archivos'));
ok('las órdenes de archivos están registradas', ['fs_call', 'fs_download', 'fs_cancel', 'pick_folder', 'pick_file', 'open_path', 'reveal_path'].every((c) => handler.includes(c)));
ok('pdfium va en el paquete y en el CI con huella', conf.bundle.resources['../desktop/pdfium'] === 'pdfium' && read('.github/workflows/desktop-tauri.yml').includes('ad5d71bf468039425f6022ddcb1e4e30059dba4f5b72c65a22cd1f9b4d9aff44') && read('.github/workflows/desktop-tauri.yml').includes('10b05c6add7e0cdc5d675321b794215356c3ec48bff410c673d62a83538b798b'));
ok('el idioma del OCR se valida antes de llamar a Tesseract', read('desktop-tauri/src/documentos.rs').includes('is_ascii_alphanumeric'));
ok('el protocolo síncrono solo contesta a la propia interfaz', rust.includes('ORIGENES') && rust.includes('403'));
ok('los nombres que salen de la carpeta se rechazan', rust.includes('fn nombre_seguro'));
ok('las órdenes de sistema y de vectores de la interfaz existen en Rust', ['mem_info', 'cpu_info', 'device_status', 'diag_read', 'work_start', 'embed_texts', 'embed_free'].every((o) => rust.includes(`"${o}"`)));
ok('los vectores y el sistema están conectados a la interfaz', read('modules/pyrohorns-llama/src/index.web.ts').includes("fsAsync<number[][]>('embed_texts'") && read('src/lib/doc-index.ts').includes('!desktop'));
ok('el servidor de vectores usa su propio puerto y se apaga al cerrar', read('desktop-tauri/src/embeddings.rs').includes('PUERTO: u16 = 8809') && read('desktop-tauri/src/main.rs').includes('embeddings::parar()'));
done();
