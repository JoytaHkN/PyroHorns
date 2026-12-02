/** Notas propias (F28-1) y su búsqueda (P30-1): sin tildes ni mayúsculas, sobre las notas ya cargadas. Lógica sin el móvil. */
import type { AgendaItem } from '@/types/chat';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const MAX_TITLE = 60;

/** El título que se muestra: el escrito, o la primera línea con texto. */
export function noteTitle(note: AgendaItem): string {
  const own = note.title?.trim();
  const first = own || note.text.split('\n').map((l) => l.trim()).find(Boolean) || '';
  return first.length > MAX_TITLE ? `${first.slice(0, MAX_TITLE - 1).trimEnd()}…` : first;
}

/** Notas (no tareas) que contienen todas las palabras, las más recientes primero. Sin palabras: todas. */
export function searchNotes(items: AgendaItem[], query: string, limit = Infinity): AgendaItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return items
    .filter((i) => i.kind === 'note')
    .filter((i) => {
      const hay = fold(`${i.title ?? ''}\n${i.text}`);
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
    .slice(0, Math.max(0, limit));
}

/** Un trozo del cuerpo, centrado en lo buscado. */
export function noteSnippet(note: AgendaItem, query: string, max = 80): string {
  const body = note.text.replace(/\s+/g, ' ').trim();
  const word = fold(query).split(/\s+/).find(Boolean);
  const at = word ? fold(body).indexOf(word) : -1;
  const start = at > 20 ? at - 20 : 0;
  const piece = body.slice(start, start + max).trim();
  return `${start > 0 ? '…' : ''}${piece}${start + max < body.length ? '…' : ''}`;
}

/** La respuesta a «busca en mis notas…»: título y fragmento de las 5 primeras. */
export function notesAnswer(query: string, items: AgendaItem[]): string {
  const all = searchNotes(items, query);
  if (!all.length) return query ? `No encontré notas sobre «${query}».` : 'No tienes notas guardadas.';
  const shown = all.slice(0, 5);
  const head = query ? `Encontré ${all.length} ${all.length === 1 ? 'nota' : 'notas'} sobre «${query}»:` : 'Tus últimas notas:';
  const lines = shown.map((n) => {
    const title = noteTitle(n);
    const snippet = noteSnippet(n, query);
    const rest = fold(snippet).startsWith(fold(title).replace('…', '')) ? snippet.slice(title.replace('…', '').length).trim() : snippet;
    return `- ${title}${rest ? ` — ${rest}` : ''}`;
  });
  return [head, ...lines, ...(all.length > shown.length ? [`…y ${all.length - shown.length} más en Notas y tareas.`] : [])].join('\n');
}
