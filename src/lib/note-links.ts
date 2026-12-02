/** Enlaces entre notas (F28-3): `[[Título]]` o `[[Título|texto]]`, y quién enlaza a cada nota. Puro. */
import { noteTitle } from '@/lib/notes';
import type { AgendaItem } from '@/types/chat';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Los títulos enlazados, en orden y sin repetir (sin el texto alternativo). */
export function extractLinks(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\[\[([^\[\]\n]+?)\]\]/g)) {
    const title = (m[1] ?? '').split('|')[0]!.trim();
    if (title && !out.some((t) => fold(t) === fold(title))) out.push(title);
  }
  return out;
}

/** La nota con ese título (el escrito o la primera línea), sin tildes ni mayúsculas. Solo notas. */
export function resolveLink(items: AgendaItem[], title: string): AgendaItem | null {
  const wanted = fold(title);
  if (!wanted) return null;
  return items.find((i) => i.kind === 'note' && fold(noteTitle(i)) === wanted) ?? null;
}

/** A qué notas enlaza `note`, y qué títulos todavía no existen. */
export function linksOf(items: AgendaItem[], note: AgendaItem): { resolved: AgendaItem[]; missing: string[] } {
  const resolved: AgendaItem[] = [];
  const missing: string[] = [];
  for (const title of extractLinks(note.text)) {
    const target = resolveLink(items, title);
    if (!target) missing.push(title);
    else if (target.id !== note.id && !resolved.some((r) => r.id === target.id)) resolved.push(target);
  }
  return { resolved, missing };
}

/** Las notas que enlazan a `note` (retroenlaces), sin contarse a sí misma. */
export function backlinks(items: AgendaItem[], note: AgendaItem): AgendaItem[] {
  const mine = fold(noteTitle(note));
  if (!mine) return [];
  return items.filter((i) => i.kind === 'note' && i.id !== note.id && extractLinks(i.text).some((t) => fold(t) === mine));
}
