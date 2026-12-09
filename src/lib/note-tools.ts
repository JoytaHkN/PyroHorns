/**
 * Notas al estilo Obsidian y Notion, sobre las notas cifradas de la app: etiquetas (#así), nota del día, plantillas, mapa de enlaces,
 * vista de tabla y archivos `.md` con propiedades (compatibles con Obsidian). Puro.
 */
import type { AgendaItem } from '@/types/chat';
import { extractLinks, linksOf } from './note-links';
import { noteTitle } from './notes';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Etiquetas `#algo` del texto (no los títulos «# Título», ni los enlaces con # ni los colores). */
export function extractTags(text: string): string[] {
  const out = new Set<string>();
  for (const line of text.split('\n')) {
    if (/^\s{0,3}#{1,6}\s/.test(line)) continue;
    for (const m of line.matchAll(/(?:^|[\s(,;])#([\p{L}\p{N}_/-]{2,40})(?![\p{L}\p{N}_/-]*[:/.])/gu)) {
      if (/^[0-9a-f]{6}$/i.test(m[1]!) || /^\d+$/.test(m[1]!)) continue;
      out.add(fold(m[1]!));
    }
  }
  return [...out];
}

export function tagCounts(notes: AgendaItem[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const n of notes) if (n.kind === 'note') for (const t of extractTags(n.text)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export const withTag = (notes: AgendaItem[], tag: string) => notes.filter((n) => n.kind === 'note' && extractTags(n.text).includes(fold(tag)));

export const dayTitle = (now: Date) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export interface Template {
  id: string;
  name: string;
  text: string;
}

export const TEMPLATES: Template[] = [
  { id: 'diario', name: 'Nota del día', text: '## Hoy\n- \n\n## Pendientes\n- [ ] \n\n## Para recordar\n' },
  { id: 'reunion', name: 'Reunión', text: '## Participantes\n- \n\n## Temas\n- \n\n## Acuerdos\n- \n\n## Tareas\n- [ ] \n' },
  { id: 'estudio', name: 'Apuntes de estudio (Cornell)', text: '## Preguntas clave\n- \n\n## Apuntes\n\n\n## Resumen en mis palabras\n\n\n#estudio' },
  { id: 'proyecto', name: 'Proyecto', text: '## Objetivo\n\n## Pasos\n- [ ] \n\n## Riesgos\n- \n\n## Enlaces\n- [[ ]]\n' },
  { id: 'lectura', name: 'Lectura', text: '## Qué dice\n\n## Ideas que me sirven\n- \n\n## Citas\n> \n\n#lectura' },
];

/** La nota del día: la que ya existe con el título de hoy, o una nueva con la plantilla. */
export function dailyNote(items: AgendaItem[], now: Date, id: string): AgendaItem {
  const title = dayTitle(now);
  const existing = items.find((i) => i.kind === 'note' && i.title === title);
  if (existing) return existing;
  const t = now.getTime();
  return { id, kind: 'note', title, text: TEMPLATES[0]!.text, createdAt: t, updatedAt: t };
}

export interface Connection {
  note: AgendaItem;
  /** Notas a las que enlaza y que la enlazan. */
  neighbors: AgendaItem[];
}

/** Mapa de enlaces: cada nota con sus vecinas (en ambos sentidos), las más conectadas primero. */
export function connections(items: AgendaItem[]): Connection[] {
  const notes = items.filter((i) => i.kind === 'note');
  const links = new Map<string, Set<string>>();
  for (const n of notes) {
    const out = linksOf(items, n).resolved;
    for (const t of out) {
      links.set(n.id, (links.get(n.id) ?? new Set()).add(t.id));
      links.set(t.id, (links.get(t.id) ?? new Set()).add(n.id));
    }
  }
  return notes
    .map((note) => ({ note, neighbors: [...(links.get(note.id) ?? [])].map((id) => notes.find((x) => x.id === id)!).filter(Boolean) }))
    .sort((a, b) => b.neighbors.length - a.neighbors.length || noteTitle(a.note).localeCompare(noteTitle(b.note)));
}

export type TableSort = 'recientes' | 'titulo';

export interface Row {
  id: string;
  title: string;
  tags: string[];
  links: number;
  updated: number;
}

/** Vista de tabla (como una base de datos de Notion): una fila por nota. */
export function tableRows(notes: AgendaItem[], sort: TableSort): Row[] {
  const rows = notes.filter((n) => n.kind === 'note').map((n) => ({ id: n.id, title: noteTitle(n) || 'Sin título', tags: extractTags(n.text), links: extractLinks(n.text).length, updated: n.updatedAt ?? n.createdAt }));
  return rows.sort((a, b) => (sort === 'titulo' ? a.title.localeCompare(b.title) : b.updated - a.updated));
}

// ── Estilo Notion: tablero y páginas dentro de páginas (sin cambiar el formato de las notas) ─────
export const BOARD = [
  { tag: 'pendiente', label: 'Pendiente' },
  { tag: 'haciendo', label: 'Haciendo' },
  { tag: 'hecho', label: 'Hecho' },
] as const;
export type BoardTag = (typeof BOARD)[number]['tag'];

/** En qué columna está: la más avanzada de las etiquetas que tenga; null si no está en el tablero. */
export const boardTag = (text: string): BoardTag | null => {
  const tags = extractTags(text);
  return [...BOARD].reverse().find((c) => tags.includes(c.tag))?.tag ?? null;
};

/** Cambia de columna reescribiendo la etiqueta (null la saca del tablero). */
export function moveToColumn(text: string, to: BoardTag | null): string {
  const clean = text.replace(/(^|[ \t])#(?:pendiente|haciendo|hecho)(?![\p{L}\p{N}_/-])/gimu, '$1').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd();
  if (!to) return clean;
  return clean ? `${clean}\n\n#${to}` : `#${to}`;
}

const SEP = ' / ';

/** Las subpáginas directas: sus títulos son «Padre / Hija». */
export function subpages(items: AgendaItem[], title: string): AgendaItem[] {
  if (!title) return [];
  return items.filter((i) => i.kind === 'note' && i.title?.startsWith(title + SEP) && !i.title.slice(title.length + SEP.length).includes(SEP));
}

export const parentTitle = (title: string): string | null => (title.includes(SEP) ? title.slice(0, title.lastIndexOf(SEP)) : null);

/** Un título libre para la subpágina nueva. */
export function newSubpageTitle(items: AgendaItem[], parent: string): string {
  const used = new Set(items.map((i) => i.title));
  let n = 1;
  while (used.has(`${parent}${SEP}Página ${n}`)) n++;
  return `${parent}${SEP}Página ${n}`;
}

// ── Archivos .md compatibles con Obsidian ──────────────────────────────────────────────────────
export const fileName = (note: AgendaItem) => `${(noteTitle(note) || 'Sin título').replace(/[\\/:*?"<>|#^[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)}.md`;

const iso = (ms: number) => new Date(ms).toISOString();

export function toMarkdown(note: AgendaItem): string {
  const tags = extractTags(note.text);
  const head = ['---', `title: "${(note.title ?? noteTitle(note)).replace(/"/g, "'")}"`, ...(tags.length ? [`tags: [${tags.join(', ')}]`] : []), `created: ${iso(note.createdAt)}`, `updated: ${iso(note.updatedAt ?? note.createdAt)}`, '---', ''];
  return `${head.join('\n')}${note.text}\n`;
}

/** Lee un `.md` (con o sin propiedades al inicio) como nota. El título sale de las propiedades o del nombre del archivo. */
export function fromMarkdown(name: string, raw: string, id: string, now: number): AgendaItem {
  const text = raw.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  const prop = (key: string) => m?.[1]!.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1]!.trim().replace(/^(["'])(.*)\1$/, '$2');
  const body = (m ? text.slice(m[0].length) : text).trim();
  const date = (v?: string) => (v && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : now);
  const fromFile = name.replace(/\.(md|markdown|txt)$/i, '').trim();
  return { id, kind: 'note', title: prop('title') || fromFile, text: body, createdAt: date(prop('created')), updatedAt: date(prop('updated')) };
}
