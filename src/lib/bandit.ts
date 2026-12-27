/**
 * Bandit, de OverTheWire (P110): un juego gratis para aprender la terminal de Linux. Corre en los servidores de OverTheWire y sus
 * textos son suyos («todos los derechos reservados», y piden no publicar claves): aquí no se copia ni se empaqueta nada de ellos.
 * Esto solo arma las direcciones oficiales y el comando de conexión, y ordena lo que anota la persona (progreso, la clave que va
 * encontrando y sus notas). Puro: sin pantallas ni módulos nativos, para poder probarlo. Ninguna clave del juego va en el código.
 */
import { installCommand } from '@/data/linux-tools';

export const SITE = 'https://overthewire.org/';
export const BANDIT_URL = `${SITE}wargames/bandit/`;
export const RULES_URL = `${SITE}rules/`;
export const HOST = 'bandit.labs.overthewire.org';
export const PORT = 2220;
/** Revisado en su sitio el 2026-12-27: niveles 0 a 33; la página del 34 dice que todavía no existe. */
export const FIRST_LEVEL = 0;
export const LAST_LEVEL = 33;
export const LEVEL_COUNT = LAST_LEVEL - FIRST_LEVEL + 1;

export const MAX_KEY = 128;
export const MAX_NOTES = 4000;

/** Lo que la persona anota de un nivel. `pass` es la clave para ENTRAR a ese nivel (se halla en el anterior). */
export interface LevelData {
  pass?: string;
  notes?: string;
  done?: boolean;
  at: number;
}
export type Levels = Record<string, LevelData>;

export const isLevel = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= FIRST_LEVEL && n <= LAST_LEVEL;

/** La clave tal como se pega desde una terminal: sin saltos de línea ni espacios en los bordes, y con un tope. */
export const cleanKey = (s: string): string => s.replace(/[\r\n]+/g, '').trim().slice(0, MAX_KEY);

/** El comando de siempre para entrar a un nivel (para pegarlo en cualquier terminal). Vacío si el nivel no existe. */
export const plainSsh = (level: number): string => (isLevel(level) ? `ssh -p ${PORT} bandit${level}@${HOST}` : '');

/**
 * La línea que se deja escrita (sin Intro) en la terminal de Debian: instala el cliente SSH si falta y entra al nivel.
 * Vacía si el nivel no existe.
 */
export function sshCommand(level: number): string {
  if (!isLevel(level)) return '';
  return `command -v ssh >/dev/null || { ${installCommand(['openssh-client'])}; }; ${plainSsh(level)}`;
}

/** La página oficial «Level N»: para el 0, cómo entrar; para los demás, cómo pasar del nivel anterior a este. */
export const levelUrl = (n: number): string | null => (isLevel(n) ? `${BANDIT_URL}bandit${n}.html` : null);

/** La página con la tarea del nivel `n` (cómo sacar la clave del siguiente): la de «Level n → Level n+1». El último nivel no tiene. */
export const goalUrl = (n: number): string | null => (isLevel(n) && n < LAST_LEVEL ? levelUrl(n + 1) : null);

/** Las páginas oficiales que se ofrecen en un nivel. En el 0 hace falta además la de cómo entrar (trae el usuario y la clave de inicio). */
export function pagesOf(n: number): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  if (n === FIRST_LEVEL) out.push({ label: 'Cómo entrar', url: levelUrl(n)! });
  const goal = goalUrl(n);
  if (goal) out.push({ label: 'Objetivo', url: goal });
  return out;
}

/** Niveles superados. */
export const progress = (levels: Levels): number => {
  let n = 0;
  for (let i = FIRST_LEVEL; i <= LAST_LEVEL; i++) if (levels[i]?.done) n++;
  return n;
};

/** El nivel donde se va: el primero sin superar (o el último, si ya están todos). */
export const currentLevel = (levels: Levels): number => {
  for (let i = FIRST_LEVEL; i <= LAST_LEVEL; i++) if (!levels[i]?.done) return i;
  return LAST_LEVEL;
};

const touch = (l: Levels, n: number, edit: (d: LevelData) => LevelData, at: number): Levels => ({ ...l, [n]: { ...edit(l[n] ?? { at }), at } });

/** Anota la clave hallada en el nivel `from` (que abre el `from + 1`) y da `from` por superado. Sin clave válida no cambia nada. */
export function withKey(l: Levels, from: number, key: string, at = Date.now()): Levels {
  const clean = cleanKey(key);
  if (!isLevel(from) || from >= LAST_LEVEL || !clean) return l;
  return touch(touch(l, from + 1, (d) => ({ ...d, pass: clean }), at), from, (d) => ({ ...d, done: true }), at);
}

/** Borra la clave guardada para entrar a un nivel. */
export function withoutKey(l: Levels, level: number, at = Date.now()): Levels {
  if (!isLevel(level) || !l[level]?.pass) return l;
  return touch(l, level, ({ pass: _pass, ...rest }) => rest, at);
}

export function withNotes(l: Levels, level: number, notes: string, at = Date.now()): Levels {
  if (!isLevel(level)) return l;
  const text = notes.slice(0, MAX_NOTES);
  if ((l[level]?.notes ?? '') === text) return l;
  return touch(l, level, ({ notes: _old, ...rest }) => (text ? { ...rest, notes: text } : rest), at);
}

export function withDone(l: Levels, level: number, value: boolean, at = Date.now()): Levels {
  if (!isLevel(level) || !!l[level]?.done === value) return l;
  return touch(l, level, ({ done: _old, ...rest }) => (value ? { ...rest, done: true } : rest), at);
}

/** Lo guardado puede venir de otra versión o estar dañado: se queda solo con lo que tiene forma de nivel. Nunca falla. */
export function sanitizeLevels(raw: unknown): Levels {
  const out: Levels = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(k);
    if (!isLevel(n) || String(n) !== k || !v || typeof v !== 'object') continue;
    const d = v as Record<string, unknown>;
    const level: LevelData = { at: typeof d.at === 'number' && Number.isFinite(d.at) ? d.at : 0 };
    const pass = typeof d.pass === 'string' ? cleanKey(d.pass) : '';
    if (pass) level.pass = pass;
    if (typeof d.notes === 'string' && d.notes) level.notes = d.notes.slice(0, MAX_NOTES);
    if (d.done === true) level.done = true;
    out[k] = level;
  }
  return out;
}

/** Lo que se deja escrito en el chat para pedir ayuda sin que se estropee el juego: una pista, no la solución ni la clave. */
export const hintDraft = (level: number): string =>
  `Estoy jugando Bandit, de OverTheWire (${BANDIT_URL}), en el nivel ${level}. No me des la solución ni la clave: ` +
  'dame una pista pequeña y explícame, con un ejemplo simple, qué tipo de comando me conviene mirar. ' +
  'Si te cuento lo que probé, ayúdame a entender por qué no funcionó.';
