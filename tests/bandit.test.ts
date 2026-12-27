/** Bandit, de OverTheWire (P110): direcciones y comando de conexión, lo que anota la persona, y que nada del juego (claves) vaya en el código. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { COURSES } from '@/data/aprender';
import { JUEGOS, WEBS, hostOf, sameSite, startUrl, webById } from '@/data/aprender/webs';
import {
  BANDIT_URL,
  FIRST_LEVEL,
  HOST,
  LAST_LEVEL,
  LEVEL_COUNT,
  MAX_KEY,
  MAX_NOTES,
  PORT,
  RULES_URL,
  cleanKey,
  currentLevel,
  goalUrl,
  hintDraft,
  isLevel,
  levelUrl,
  pagesOf,
  plainSsh,
  progress,
  sanitizeLevels,
  sshCommand,
  withDone,
  withKey,
  withNotes,
  withoutKey,
  type Levels,
} from '@/lib/bandit';
import { tabIdFor } from '@/lib/tab-routing';
import { useBandit } from '@/store/bandit';
import { check, done } from './helpers';

// --- Datos del juego (revisados en overthewire.org el 2026-12-27) ---
check(HOST === 'bandit.labs.overthewire.org' && PORT === 2220, 'servidor y puerto de Bandit');
check(FIRST_LEVEL === 0 && LAST_LEVEL === 33 && LEVEL_COUNT === 34, 'niveles 0 a 33: son 34');
check(BANDIT_URL === 'https://overthewire.org/wargames/bandit/' && RULES_URL === 'https://overthewire.org/rules/', 'direcciones oficiales');
check([0, 1, 33].every(isLevel) && ![-1, 34, 1.5, NaN, Infinity].some(isLevel) && !isLevel('3') && !isLevel(null) && !isLevel(undefined), 'qué es un nivel válido');

// --- Conexión ---
check(plainSsh(0) === 'ssh -p 2220 bandit0@bandit.labs.overthewire.org' && plainSsh(33) === 'ssh -p 2220 bandit33@bandit.labs.overthewire.org', 'comando de siempre');
check(plainSsh(34) === '' && plainSsh(-1) === '' && plainSsh(2.5) === '' && sshCommand(34) === '' && sshCommand(NaN) === '', 'nivel que no existe: sin comando');
const line = sshCommand(5);
check(line.endsWith(plainSsh(5)) && !/[\n\r]/.test(line), 'se deja en una sola línea (sin Intro) y termina en el ssh del nivel');
check(line.startsWith('command -v ssh >/dev/null || {') && line.includes('apt install -y openssh-client'), 'instala el cliente SSH si falta');

// --- Páginas oficiales ---
check(levelUrl(0) === `${BANDIT_URL}bandit0.html` && levelUrl(33) === `${BANDIT_URL}bandit33.html` && levelUrl(34) === null, 'página «Level N»');
check(goalUrl(0) === `${BANDIT_URL}bandit1.html` && goalUrl(32) === `${BANDIT_URL}bandit33.html`, 'el objetivo del nivel N está en la página «Level N+1»');
check(goalUrl(33) === null && goalUrl(34) === null && goalUrl(-1) === null, 'el último nivel no tiene objetivo siguiente');
check(JSON.stringify(pagesOf(0).map((p) => p.label)) === '["Cómo entrar","Objetivo"]' && pagesOf(0)[0]!.url === levelUrl(0), 'nivel 0: cómo entrar y objetivo');
check(pagesOf(5).length === 1 && pagesOf(5)[0]!.label === 'Objetivo' && pagesOf(5)[0]!.url === levelUrl(6), 'nivel intermedio: solo el objetivo');
check(pagesOf(33).length === 0, 'último nivel: sin páginas de objetivo');
check(Array.from({ length: LEVEL_COUNT }, (_, i) => pagesOf(i)).flat().every((p) => p.url.startsWith(BANDIT_URL) && sameSite(BANDIT_URL, p.url)), 'todas son del sitio de Bandit');

// --- Lo que anota la persona (con valores inventados) ---
check(cleanKey('  clave-de-prueba \n') === 'clave-de-prueba' && cleanKey('a\r\nb') === 'ab' && cleanKey('\n') === '', 'la clave pegada se limpia');
check(cleanKey('x'.repeat(MAX_KEY + 50)).length === MAX_KEY, 'la clave tiene tope');

const base: Levels = {};
const k1 = withKey(base, 0, ' clave-de-prueba-uno\n', 100);
check(k1[1]?.pass === 'clave-de-prueba-uno' && k1[0]?.done === true && k1[1]?.done === undefined, 'anotar la clave guarda la del siguiente y da por superado el actual');
check(Object.keys(base).length === 0, 'no modifica el original');
check(k1[1]?.at === 100 && k1[0]?.at === 100, 'anota cuándo');
check(withKey(base, 0, '   ') === base && withKey(base, 33, 'clave-x') === base && withKey(base, 34, 'clave-x') === base && withKey(base, -1, 'clave-x') === base, 'sin clave o sin nivel siguiente no cambia nada');
const k2 = withKey(k1, 1, 'clave-de-prueba-dos', 200);
check(k2[2]?.pass === 'clave-de-prueba-dos' && k2[1]?.pass === 'clave-de-prueba-uno' && k2[1]?.done === true, 'las claves de cada nivel quedan juntas');
check(withoutKey(k2, 2, 300)[2]?.pass === undefined && withoutKey(k2, 2, 300)[1]?.pass === 'clave-de-prueba-uno' && withoutKey(k2, 7) === k2, 'borrar una clave deja las demás');
check(withDone(k2, 1, false, 300)[1]?.done === undefined && withDone(k2, 1, false, 300)[1]?.pass === 'clave-de-prueba-uno', 'quitar «superado» no borra la clave');
check(withDone(k2, 5, true, 300)[5]?.done === true && withDone(k2, 1, true) === k2 && withDone(k2, 99, true) === k2, 'marcar superado; lo que ya está o no existe no cambia');
check(withNotes(k2, 3, 'ls -la', 300)[3]?.notes === 'ls -la' && withNotes(k2, 3, 'x'.repeat(MAX_NOTES + 10))[3]?.notes?.length === MAX_NOTES, 'notas con tope');
check(withNotes(withNotes(k2, 3, 'ls'), 3, '')[3]?.notes === undefined && withNotes(k2, 99, 'ls') === k2, 'notas vacías se quitan; nivel inexistente no cambia');
const same = withNotes(k2, 3, 'cat readme');
check(withNotes(same, 3, 'cat readme') === same, 'guardar lo mismo no crea otro estado');

// --- Avance ---
check(progress({}) === 0 && currentLevel({}) === 0, 'sin jugar: 0 niveles y se empieza en el 0');
check(progress(k2) === 2 && currentLevel(k2) === 2, 'dos superados: se sigue en el 2');
const saltado: Levels = { 0: { done: true, at: 1 }, 1: { at: 1 }, 2: { done: true, at: 1 } };
check(progress(saltado) === 2 && currentLevel(saltado) === 1, 'el nivel actual es el primero sin superar');
const todos: Levels = Object.fromEntries(Array.from({ length: LEVEL_COUNT }, (_, i) => [String(i), { done: true, at: 1 }]));
check(progress(todos) === LEVEL_COUNT && currentLevel(todos) === LAST_LEVEL, 'con todos superados queda en el último');
check(progress({ 99: { done: true, at: 1 }, 34: { done: true, at: 1 } }) === 0, 'lo de niveles que no existen no cuenta');

// --- Lo guardado puede venir dañado ---
const limpio = sanitizeLevels({
  '0': { done: true, at: 5, pass: ' clave-a \n', notes: 'ls', basura: 1 },
  '1': { pass: 'clave-b' },
  '2.5': { done: true },
  '-1': { done: true },
  '34': { done: true },
  '007': { done: true },
  abc: { done: true },
  '3': 'no soy un objeto',
  '4': null,
  '5': { done: 'sí', pass: 123, notes: ['x'], at: 'ayer' },
  '6': { notes: 'y'.repeat(MAX_NOTES + 500), pass: 'z'.repeat(MAX_KEY + 500) },
});
check(Object.keys(limpio).sort().join() === '0,1,5,6', `solo quedan niveles con forma de nivel (${Object.keys(limpio).sort().join()})`);
check(limpio[0]?.pass === 'clave-a' && limpio[0]?.done === true && limpio[0]?.at === 5 && !('basura' in (limpio[0] ?? {})), 'conserva lo bueno, limpia la clave y descarta lo ajeno');
check(limpio[5]?.done === undefined && limpio[5]?.pass === undefined && limpio[5]?.notes === undefined && limpio[5]?.at === 0, 'valores de otro tipo se descartan');
check(limpio[6]?.notes?.length === MAX_NOTES && limpio[6]?.pass?.length === MAX_KEY, 'topes al leer');
check([null, undefined, 5, 'x', [], [1, 2]].every((v) => Object.keys(sanitizeLevels(v)).length === 0), 'cualquier otra cosa da un registro vacío, sin fallar');

// --- Almacén ---
const store = useBandit.getState();
store.reset();
useBandit.getState().saveKey(0, 'clave-de-prueba-uno');
useBandit.getState().setNotes(1, 'ls -a');
check(useBandit.getState().levels[1]?.pass === 'clave-de-prueba-uno' && useBandit.getState().levels[0]?.done === true && useBandit.getState().levels[1]?.notes === 'ls -a', 'el almacén anota clave, avance y notas');
useBandit.getState().clearKey(1);
check(useBandit.getState().levels[1]?.pass === undefined && useBandit.getState().levels[1]?.notes === 'ls -a', 'borrar la clave deja las notas');
useBandit.getState().setDone(0, false);
check(progress(useBandit.getState().levels) === 0, '«quitar superado»');
useBandit.getState().reset();
check(Object.keys(useBandit.getState().levels).length === 0, 'empezar de cero');
const merge = useBandit.persist.getOptions().merge!;
const merged = merge({ levels: { '2': { pass: ' x1 ', done: true, at: 3 }, '99': { done: true } } }, useBandit.getState());
check(merged.levels[2]?.pass === 'x1' && merged.levels[99] === undefined && typeof merged.saveKey === 'function', 'al leer lo guardado se limpia y se conservan las acciones');
check(Object.keys(merge(undefined, useBandit.getState()).levels).length === 0 && Object.keys(merge({ levels: 'roto' }, useBandit.getState()).levels).length === 0, 'lo guardado roto no tumba la pantalla');

// --- Ayuda por chat sin estropear el juego ---
const draft = hintDraft(7);
check(draft.includes('nivel 7') && draft.includes('No me des la solución ni la clave') && draft.includes(BANDIT_URL), 'pide una pista, no la solución');

// --- La web y las pantallas ---
const bandit = webById('bandit');
check(!!bandit && bandit.url === BANDIT_URL && bandit.url.startsWith('https://') && COURSES.some((c) => c.id === bandit.course), 'Bandit está entre los juegos, con https y un curso que existe');
check(JUEGOS.length === 1 && WEBS.length === 6 && !WEBS.some((w) => w.id === 'bandit'), 'no sale en la lista de «Webs para practicar»');
check(tabIdFor('/bandit') === 'explorar', '/bandit queda en Explorar');

// Una dirección que llega por fuera solo vale si es de la misma web (nunca saca la pantalla de su sitio).
const home = BANDIT_URL;
check(startUrl(home, `${BANDIT_URL}bandit5.html`) === `${BANDIT_URL}bandit5.html`, 'abre la página pedida');
check(startUrl(home, 'https://overthewire.org/rules/', `${BANDIT_URL}bandit2.html`) === 'https://overthewire.org/rules/', 'la pedida manda sobre la última vista');
check(startUrl(home, undefined, `${BANDIT_URL}bandit2.html`) === `${BANDIT_URL}bandit2.html` && startUrl(home) === home, 'sin pedida: la última vista, o el inicio');
const malas = [
  'http://overthewire.org/wargames/bandit/bandit5.html',
  'https://otro.cl/',
  'https://overthewire.org.otro.cl/',
  'https://overthewire.org:clave@otro.cl/',
  'https://otro.cl\\@overthewire.org/',
  'https://overthewire.org/ x',
  'javascript:alert(1)',
  'file:///sdcard/x',
  'intent://scan/#Intent;scheme=zxing;end',
  '',
];
check(malas.every((u) => startUrl(home, u) === home), 'direcciones de otra web, sin https o con trampas: se ignoran');
check(startUrl(home, 'https://otro.cl/', 'https://otro.cl/x') === home, 'tampoco vale una última vista de otra web');
check(hostOf('https://overthewire.org:clave@otro.cl/x') === 'otro.cl' && hostOf('https://user@overthewire.org:2220/x') === 'overthewire.org' && hostOf('https://www.Ejemplo.cl:8080/a?b') === 'ejemplo.cl', 'el sitio es lo de después de la «@» y sin puerto');
check(!sameSite(home, 'https://overthewire.org:clave@otro.cl/') && sameSite(home, 'https://overthewire.org/rules/'), 'usuario y clave en la dirección no cuentan como el sitio');

// --- Ninguna clave del juego en el código (sus reglas piden no publicarlas): las de Bandit son de 32 letras y números ---
const files = ['src/lib/bandit.ts', 'src/store/bandit.ts', 'src/app/bandit.tsx', 'src/data/aprender/webs.ts', 'tests/bandit.test.ts'];
const hits = files.filter((f) => /\b[A-Za-z0-9]{32}\b/.test(fs.readFileSync(path.join(process.cwd(), f), 'utf8')));
check(hits.length === 0, `ninguna clave de 32 caracteres en el código${hits.length ? `: ${hits.join(', ')}` : ''}`);

done();
