import * as fs from 'node:fs';
import * as path from 'node:path';
import { HERRAMIENTAS, PANTALLAS_EXCLUIDAS, CATEGORIAS, buscarHerramientas } from '@/lib/herramientas';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

// Leer las pantallas reales de src/app/
const APP_DIR = path.join(process.cwd(), 'src/app');
const appFiles = fs.readdirSync(APP_DIR).filter((f: string) => f.endsWith('.tsx'));
const screenNames = appFiles.map((f: string) => f.replace('.tsx', ''));

function baseScreen(ruta: string): string {
  const clean = ruta.startsWith('/') ? ruta.slice(1) : ruta;
  return clean.split('/')[0] ?? '';
}

// --- No hay IDs duplicados ---
const ids = HERRAMIENTAS.map((h) => h.id);
const unique = new Set(ids);
check(ids.length === unique.size, 'No hay IDs duplicados');

// --- Cada ruta del registro existe como archivo en src/app/ ---
let rutasOk = true;
for (const h of HERRAMIENTAS) {
  const screen = baseScreen(h.ruta);
  const directFile = path.join(APP_DIR, `${screen}.tsx`);
  const subDir = path.join(APP_DIR, screen);
  if (!fs.existsSync(directFile) && !fs.existsSync(subDir)) {
    console.error(`  Ruta sin archivo: ${h.ruta} (buscado ${screen})`);
    rutasOk = false;
  }
}
check(rutasOk, 'Cada ruta del registro existe como archivo en src/app/');

// --- Cada pantalla esta en el registro o en exclusiones ---
const registeredScreens = new Set(HERRAMIENTAS.map((h) => baseScreen(h.ruta)));
let cobertura = true;
for (const name of screenNames) {
  if (registeredScreens.has(name)) continue;
  if (name in PANTALLAS_EXCLUIDAS) continue;
  console.error(`  Pantalla sin registrar: ${name}`);
  cobertura = false;
}
check(cobertura, 'Cada pantalla de src/app/ esta en el registro o en exclusiones');

// --- Las categorias cubren todas las herramientas ---
const catIds = new Set(CATEGORIAS.map((c) => c.id));
check(HERRAMIENTAS.every((h) => catIds.has(h.categoria)), 'Las categorias cubren todas las herramientas');

// --- buscarHerramientas ---
const r = buscarHerramientas('taller');
check(r.length >= 1 && r.some((h) => h.id === 'taller'), 'buscarHerramientas encuentra "taller"');
check(buscarHerramientas('diagnostico').some((h) => h.id === 'diagnostico'), 'buscarHerramientas sin tildes');
check(buscarHerramientas('').length === HERRAMIENTAS.length, 'buscarHerramientas vacia devuelve todo');

// --- tabIdFor devuelve un valor para cada ruta del registro ---
const validTabs = new Set(['chat', 'projects', 'explorar', 'profile']);
let tabOk = true;
for (const h of HERRAMIENTAS) {
  const tab = tabIdFor(h.ruta);
  if (!validTabs.has(tab)) {
    console.error(`  tabIdFor('${h.ruta}') devolvio '${tab}' (no es un tab valido)`);
    tabOk = false;
  }
}
check(tabOk, 'tabIdFor devuelve un tab valido para cada ruta del registro');

// --- tabIdFor cubre pantallas excluidas navegables ---
const navegables = [
  '/note', '/notas-ajustes', '/material', '/biblioteca-nueva',
  '/proyecto-archivos', '/taller-chat', '/taller-conversaciones', '/taller-leer',
  '/idioma', '/perfil-identidad', '/perfil-asistente',
  '/perfil-preferencias', '/perfil-privacidad', '/inicio-sesion',
];
let excOk = true;
for (const ruta of navegables) {
  const tab = tabIdFor(ruta);
  if (!validTabs.has(tab)) {
    console.error(`  tabIdFor('${ruta}') devolvio '${tab}'`);
    excOk = false;
  }
}
check(excOk, 'tabIdFor cubre pantallas excluidas navegables');

done();
