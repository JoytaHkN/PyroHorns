/**
 * Notas al estilo Open Keep (pedido del 2026-12-14; solo ideas y funciones, hecho desde cero: Open Keep es AGPL-3.0). Puro: la paleta,
 * secciones (Notas, Recordatorios, Archivo, Papelera, etiquetas), orden propio, lista con casillas, papelera de 7 días y texto para compartir.
 */
import type { AgendaItem, CheckItem, KeepMeta } from '@/types/chat';

export interface KeepColor {
  id: string;
  label: string;
  /** Fondo de la tarjeta en tema oscuro. */
  dark: string;
  /** Fondo en tema claro. */
  light: string;
}

export const KEEP_COLORS: KeepColor[] = [
  { id: 'coral', label: 'Coral', dark: '#77172e', light: '#faafa8' },
  { id: 'durazno', label: 'Durazno', dark: '#692b17', light: '#f39f76' },
  { id: 'arena', label: 'Arena', dark: '#7c4a03', light: '#fff8b8' },
  { id: 'menta', label: 'Menta', dark: '#264d3b', light: '#e2f6d3' },
  { id: 'salvia', label: 'Salvia', dark: '#0c625d', light: '#b4ddd3' },
  { id: 'niebla', label: 'Niebla', dark: '#256377', light: '#d4e4ed' },
  { id: 'tormenta', label: 'Tormenta', dark: '#284255', light: '#aeccdc' },
  { id: 'crepusculo', label: 'Crepúsculo', dark: '#472e5b', light: '#d3bfdb' },
  { id: 'flor', label: 'Flor', dark: '#6c394f', light: '#f6e2dd' },
  { id: 'arcilla', label: 'Arcilla', dark: '#4b443a', light: '#e9e3d4' },
  { id: 'tiza', label: 'Tiza', dark: '#232427', light: '#efeff1' },
];

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const colorOf = (id: string | undefined): KeepColor | undefined => KEEP_COLORS.find((c) => c.id === id);

export const keepOf = (n: AgendaItem): KeepMeta => n.keep ?? {};

/** Cambia la parte de Keep de una nota y la marca como editada; deja `keep` fuera si quedó vacío. */
export function withKeep(n: AgendaItem, change: Partial<KeepMeta> | ((k: KeepMeta) => KeepMeta), now = Date.now()): AgendaItem {
  const current = keepOf(n);
  const next = typeof change === 'function' ? change(current) : { ...current, ...change };
  const clean: KeepMeta = {};
  if (next.color) clean.color = next.color;
  if (next.pinned) clean.pinned = true;
  if (next.archived) clean.archived = true;
  if (next.trashed) clean.trashed = next.trashed;
  if (next.labels?.length) {
    const seen = new Set<string>();
    clean.labels = next.labels.map((l) => l.trim()).filter((l) => l && !seen.has(fold(l)) && !!seen.add(fold(l)));
    if (!clean.labels.length) delete clean.labels;
  }
  if (next.list) clean.list = next.list;
  if (next.remind) clean.remind = next.remind;
  if (next.order !== undefined) clean.order = next.order;
  const { keep: _old, ...rest } = n;
  void _old;
  return { ...rest, updatedAt: now, ...(Object.keys(clean).length ? { keep: clean } : {}) };
}

export type Section = 'notas' | 'recordatorios' | 'archivo' | 'papelera' | `etiqueta:${string}`;

/** La papelera guarda lo borrado 7 días. */
export const TRASH_DAYS = 7;
const DAY = 86_400_000;

export type Sort = 'recientes' | 'manual';

/** Las notas de una sección, buscadas, con las fijadas arriba. `manual` respeta el orden propio. */
export function inSection(items: AgendaItem[], section: Section, query: string, sort: Sort): AgendaItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const label = section.startsWith('etiqueta:') ? section.slice(9) : null;
  const list = items.filter((n) => {
    if (n.kind !== 'note') return false;
    const k = keepOf(n);
    if (section === 'papelera') {
      if (!k.trashed) return false;
    } else if (k.trashed) return false;
    else if (section === 'archivo') {
      if (!k.archived) return false;
    } else if (section === 'recordatorios') {
      if (!k.remind) return false;
    } else if (k.archived) return false;
    if (label && !(k.labels ?? []).some((l) => fold(l) === fold(label))) return false;
    if (!words.length) return true;
    const hay = fold(`${n.title ?? ''}\n${n.text}\n${(k.labels ?? []).join(' ')}`);
    return words.every((w) => hay.includes(w));
  });
  const stamp = (n: AgendaItem) => n.updatedAt ?? n.createdAt;
  return list.sort((a, b) => {
    const pin = Number(!!keepOf(b).pinned) - Number(!!keepOf(a).pinned);
    if (pin) return pin;
    if (section === 'recordatorios') return (keepOf(a).remind ?? 0) - (keepOf(b).remind ?? 0);
    if (sort === 'manual') {
      const [oa, ob] = [keepOf(a).order, keepOf(b).order];
      if (oa !== undefined && ob !== undefined && oa !== ob) return oa - ob;
      if (oa !== undefined && ob === undefined) return 1;
      if (oa === undefined && ob !== undefined) return -1;
    }
    return stamp(b) - stamp(a);
  });
}

/** Las etiquetas que hay (en las notas que no están en la papelera), con su cuenta, de A a Z. */
export function labelCounts(items: AgendaItem[]): { label: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const n of items) {
    if (n.kind !== 'note' || keepOf(n).trashed) continue;
    for (const l of keepOf(n).labels ?? []) {
      const key = fold(l);
      const old = counts.get(key);
      counts.set(key, { label: old?.label ?? l, count: (old?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

/** Mueve una nota un lugar hacia arriba (-1) o abajo (+1) dentro de su lista visible; devuelve las notas cuyo orden cambió. */
export function move(visible: AgendaItem[], id: string, dir: -1 | 1): AgendaItem[] {
  const at = visible.findIndex((n) => n.id === id);
  const to = at + dir;
  if (at < 0 || to < 0 || to >= visible.length) return [];
  // Una fijada solo se mueve entre las fijadas, y una suelta entre las sueltas.
  if (!!keepOf(visible[at]!).pinned !== !!keepOf(visible[to]!).pinned) return [];
  const order = [...visible];
  [order[at], order[to]] = [order[to]!, order[at]!];
  const changed: AgendaItem[] = [];
  order.forEach((n, i) => {
    if (keepOf(n).order !== i) changed.push(withKeep(n, { order: i }, n.updatedAt ?? n.createdAt));
  });
  return changed;
}

/**
 * Pone una nota delante de otra en la lista visible y devuelve las que cambiaron de lugar. Las fijadas y las sueltas no se mezclan: si cruzan
 * de grupo, la nota queda al borde de su propio grupo.
 */
export function placeBefore(visible: AgendaItem[], id: string, targetId: string | null): AgendaItem[] {
  const from = visible.findIndex((n) => n.id === id);
  if (from < 0) return [];
  const moved = visible[from]!;
  const group = visible.filter((n) => !!keepOf(n).pinned === !!keepOf(moved).pinned);
  const rest = group.filter((n) => n.id !== id);
  const at = targetId ? rest.findIndex((n) => n.id === targetId) : -1;
  const placed = [...rest.slice(0, at < 0 ? rest.length : at), moved, ...rest.slice(at < 0 ? rest.length : at)];
  const result: AgendaItem[] = [];
  const queue = [...placed];
  // Se vuelve a armar la lista completa: cada lugar del grupo recibe la siguiente nota del grupo reordenado.
  const final = visible.map((n) => (!!keepOf(n).pinned === !!keepOf(moved).pinned ? queue.shift()! : n));
  final.forEach((n, i) => {
    if (keepOf(n).order !== i) result.push(withKeep(n, { order: i }, n.updatedAt ?? n.createdAt));
  });
  return result;
}

/** Notas que llevan más de 7 días en la papelera. */
export const expired = (items: AgendaItem[], now: number): AgendaItem[] => items.filter((n) => n.kind === 'note' && keepOf(n).trashed && now - keepOf(n).trashed! > TRASH_DAYS * DAY);

/** Días que le quedan en la papelera. */
export const daysLeft = (n: AgendaItem, now: number): number => Math.max(0, Math.ceil(TRASH_DAYS - (now - (keepOf(n).trashed ?? now)) / DAY));

// ---- Lista con casillas ----

/** «- [ ] leche» y «- [x] pan» → casillas; las demás líneas con texto también son puntos. */
export function toChecklist(text: string, id: () => string): CheckItem[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^[-*]\s*\[( |x|X)\]\s*(.*)$/.exec(l);
      return m ? { id: id(), text: m[2]!.trim(), done: m[1]!.toLowerCase() === 'x' } : { id: id(), text: l.replace(/^[-*•]\s+/, ''), done: false };
    })
    .filter((c) => c.text);
}

/** La lista como Markdown (así se busca, se exporta y se lee en otras apps). */
export const checklistText = (list: CheckItem[]): string => list.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`).join('\n');

/** Marca o desmarca un punto. Las hechas pasan al final al guardar con `settle`. */
export const toggle = (list: CheckItem[], id: string): CheckItem[] => list.map((c) => (c.id === id ? { ...c, done: !c.done } : c));

/** Pendientes primero y hechas después, sin cambiar el orden dentro de cada grupo. */
export const settle = (list: CheckItem[]): CheckItem[] => [...list.filter((c) => !c.done), ...list.filter((c) => c.done)];

/** Cuántas casillas hay hechas y cuántas en total. */
export const progress = (list: CheckItem[]): { done: number; total: number } => ({ done: list.filter((c) => c.done).length, total: list.length });

/** El texto de la nota para copiar o compartir (título y contenido; en lista, con casillas ☐ ☑). */
export function shareText(n: AgendaItem): string {
  const k = keepOf(n);
  const body = k.list ? k.list.map((c) => `${c.done ? '☑' : '☐'} ${c.text}`).join('\n') : n.text.trim();
  return [n.title?.trim(), body].filter(Boolean).join('\n\n');
}

// ---- Deshacer y rehacer al escribir ----

export interface History {
  past: string[];
  now: string;
  future: string[];
}

export const startHistory = (text: string): History => ({ past: [], now: text, future: [] });

/** Anota un cambio; los saltos pequeños seguidos se juntan (el que llama decide cuándo con `merge`). */
export function record(h: History, text: string, merge = false): History {
  if (text === h.now) return h;
  return { past: merge ? h.past : [...h.past, h.now].slice(-100), now: text, future: [] };
}

export const undo = (h: History): History => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1]!, future: [h.now, ...h.future] } : h);
export const redo = (h: History): History => (h.future.length ? { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1) } : h);

/** Cuándo avisar con las opciones rápidas: dentro de una hora, hoy a las 20:00, mañana a las 9:00. */
export function quickReminders(now: number): { id: string; label: string; at: number }[] {
  const d = new Date(now);
  const at = (days: number, hour: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour, 0, 0).getTime();
  const list = [{ id: 'hora', label: 'En 1 hora', at: now + 3_600_000 }];
  if (at(0, 20) > now + 600_000) list.push({ id: 'noche', label: 'Hoy 20:00', at: at(0, 20) });
  list.push({ id: 'manana', label: 'Mañana 9:00', at: at(1, 9) });
  list.push({ id: 'semana', label: 'En una semana', at: at(7, 9) });
  return list;
}

// ---- Importar de Google Keep (Google Takeout) ----

/** Colores de Google Keep → los de la paleta de la app. */
const TAKEOUT_COLORS: Record<string, string> = {
  RED: 'coral',
  ORANGE: 'durazno',
  YELLOW: 'arena',
  GREEN: 'menta',
  TEAL: 'salvia',
  BLUE: 'niebla',
  CERULEAN: 'tormenta',
  DARK_BLUE: 'tormenta',
  PURPLE: 'crepusculo',
  PINK: 'flor',
  BROWN: 'arcilla',
  GRAY: 'tiza',
};

interface TakeoutNote {
  title?: unknown;
  textContent?: unknown;
  listContent?: unknown;
  color?: unknown;
  isPinned?: unknown;
  isArchived?: unknown;
  isTrashed?: unknown;
  labels?: unknown;
  createdTimestampUsec?: unknown;
  userEditedTimestampUsec?: unknown;
}

/**
 * Una nota de Google Takeout (cada nota es un .json dentro de «Keep»). Devuelve null si el archivo no es una nota de Keep o está vacía.
 * `newId` crea los identificadores; `now` marca la papelera de lo que ya estaba borrado (se vacía a los 7 días).
 */
export function fromTakeout(json: string, newId: () => string, now = Date.now()): AgendaItem | null {
  let raw: TakeoutNote;
  try {
    raw = JSON.parse(json) as TakeoutNote;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const text = typeof raw.textContent === 'string' ? raw.textContent.trim() : '';
  const list: CheckItem[] = Array.isArray(raw.listContent)
    ? (raw.listContent as { text?: unknown; isChecked?: unknown }[])
        .filter((c) => c && typeof c.text === 'string' && c.text.trim())
        .map((c) => ({ id: newId(), text: String(c.text).trim(), done: !!c.isChecked }))
    : [];
  if (!title && !text && !list.length) return null;
  const usec = (v: unknown, fallback: number) => (typeof v === 'number' && v > 0 ? Math.round(v / 1000) : fallback);
  const created = usec(raw.createdTimestampUsec, now);
  const edited = usec(raw.userEditedTimestampUsec, created);
  const labels = Array.isArray(raw.labels) ? (raw.labels as { name?: unknown }[]).map((l) => (typeof l?.name === 'string' ? l.name : '')).filter(Boolean) : [];
  const color = typeof raw.color === 'string' ? TAKEOUT_COLORS[raw.color.toUpperCase()] : undefined;
  const base: AgendaItem = {
    id: newId(),
    kind: 'note',
    text: list.length ? checklistText(list) : text,
    createdAt: created,
    updatedAt: edited,
    ...(title ? { title } : {}),
  };
  return withKeep(
    base,
    {
      ...(color ? { color } : {}),
      ...(raw.isPinned ? { pinned: true } : {}),
      ...(raw.isArchived ? { archived: true } : {}),
      ...(raw.isTrashed ? { trashed: now } : {}),
      ...(labels.length ? { labels } : {}),
      ...(list.length ? { list } : {}),
    },
    edited,
  );
}
