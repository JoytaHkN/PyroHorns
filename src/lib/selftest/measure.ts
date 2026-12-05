/** Medidas de la Autoprueba que no necesitan el teléfono (P39). */
import type { SearchResult } from '@/lib/web-search';

export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Cuántas palabras de la frase leída aparecen en lo oído (cada una cuenta una vez). */
export function wordHits(said: string, heard: string): { hits: number; total: number } {
  const left = words(heard);
  const wanted = words(said);
  let hits = 0;
  for (const word of wanted) {
    const at = left.indexOf(word);
    if (at < 0) continue;
    left.splice(at, 1);
    hits++;
  }
  return { hits, total: wanted.length };
}

/** Casilla 26: ¿la respuesta enumera los resultados (sus títulos o líneas que empiezan por [n]) en vez de contestar? */
export function listsResults(answer: string, results: SearchResult[]): boolean {
  const flat = fold(answer);
  const titles = results.filter((r) => {
    const title = fold(r.title.split(/\s[|–—-]\s/)[0] ?? '').trim();
    return title.length >= 15 && flat.includes(title);
  }).length;
  const numbered = answer.split('\n').filter((line) => /^\s*(?:(?:[-*•]|\d+[.)])\s*)?\**\[\d+\]/.test(line)).length;
  // «[1] "Un título" de Tal, [2] "Otro"…»: citas seguidas de un título entre comillas.
  const quoted = answer.match(/\[\d+\]\s*["«“]/g)?.length ?? 0;
  return titles >= 2 || numbered >= 2 || quoted >= 2;
}

/** Junta varias comprobaciones: una mala basta; para dar por bueno, todas. */
export function combine(values: (boolean | null)[]): boolean | null {
  if (values.includes(false)) return false;
  return values.length && values.every((v) => v === true) ? true : null;
}

/** P97: casillas de pantalla automáticas (lo que lee el servicio de accesibilidad). */
export interface SeenNode {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const byText = (nodes: SeenNode[], t: string) => nodes.find((n) => n.t === t);
const overlaps = (a: SeenNode, b: SeenNode) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** 11: al escribir «@» se ven los comandos. */
export const commandMenuShown = (nodes: SeenNode[]) => nodes.some((n) => n.t.startsWith('Comando '));
/** 29: con el teclado abierto, la mascota no tapa la barra del mensaje (o no está a la vista). */
export function mascotClearOfBar(nodes: SeenNode[]): boolean | null {
  const bar = byText(nodes, 'Mensaje');
  if (!bar) return null;
  const mascot = byText(nodes, 'PyroHorns');
  return !mascot || !overlaps(mascot, bar);
}
/** 32: en el menú lateral, «Notas» está debajo de «Termux». */
export function notesBelowTermux(nodes: SeenNode[]): boolean | null {
  const notes = byText(nodes, 'Notas');
  const termux = byText(nodes, 'Termux');
  return notes && termux ? notes.y > termux.y : null;
}
/** 45: el botón «Copiar mensaje» está pegado al mensaje (en su fila o justo debajo). */
export function copyNextToMessage(nodes: SeenNode[], text: string): boolean | null {
  const msg = nodes.find((n) => n.t.includes(text));
  const copy = nodes.filter((n) => n.t === 'Copiar mensaje');
  if (!msg || !copy.length) return null;
  return copy.some((c) => c.y >= msg.y - 40 && c.y <= msg.y + msg.h + 120);
}
