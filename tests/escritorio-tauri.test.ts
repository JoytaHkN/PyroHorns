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
ok('el puente de Tauri tiene las mismas funciones que el de Electron', JSON.stringify(electronKeys) === JSON.stringify(tauriKeys));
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
done();
