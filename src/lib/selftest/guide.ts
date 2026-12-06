/**
 * P99 (decidido por el usuario el 2026-12-06, «todo lo recomendado»): guía de dónde tocar en cada casilla. Los pasos salen de lo que
 * el texto de la casilla ya nombra entre comillas («Detener», «Guardar»…): el anillo los busca en pantalla por accesibilidad.
 */
import type { Item } from './checklist';

/** Lo que hay que tocar, en orden: los textos entre «» de la casilla (sin repetir, cortos). */
export function guideSteps(manual: string): string[] {
  const out: string[] = [];
  for (const m of manual.matchAll(/«([^«»]{1,40})»/g)) {
    const t = m[1]!.trim().replace(/[.…]+$/u, '');
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out;
}

/** Casillas de voz: la frase se dice (no se puede escribir sola). */
export const isVoiceItem = (item: Pick<Item, 'manual' | 'title'>) => /\b(dicta|dictado|di\s+«|habla|voz|micr[oó]fono)/i.test(`${item.title} ${item.manual ?? ''}`);

/** El nodo que corresponde a un paso: el mismo texto, o uno que lo contenga (sin tildes ni mayúsculas). */
export function findTarget<T extends { t: string }>(nodes: T[], label: string): T | undefined {
  const f = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const want = f(label);
  return nodes.find((n) => f(n.t) === want) ?? nodes.find((n) => f(n.t).startsWith(want)) ?? nodes.find((n) => want.length >= 4 && f(n.t).includes(want));
}
