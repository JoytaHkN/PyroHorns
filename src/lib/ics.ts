/**
 * Calendarios en formato iCalendar (.ics): lo que entienden Google Calendar, Outlook, Apple y casi todos. Leer, escribir y repetir
 * eventos sin conexión. Las zonas horarias con nombre (TZID) se toman como hora local del teléfono. Puro.
 */
import type { AgendaEvent } from '@/types/chat';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Hash corto y estable para formar identificadores: el mismo evento siempre tiene el mismo id. */
export function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const unescapeText = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Líneas lógicas: las que siguen con espacio o tabulador continúan la anterior. */
function lines(text: string): Prop[] {
  const unfolded: string[] = [];
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (/^[ \t]/.test(raw) && unfolded.length) unfolded[unfolded.length - 1] += raw.slice(1);
    else unfolded.push(raw);
  }
  return unfolded.flatMap((l) => {
    const i = l.indexOf(':');
    if (i < 1) return [];
    const [name, ...rest] = l.slice(0, i).split(';');
    const params: Record<string, string> = {};
    for (const p of rest) {
      const [k, ...v] = p.split('=');
      params[k!.toUpperCase()] = v.join('=').replace(/"/g, '');
    }
    return [{ name: name!.toUpperCase(), params, value: l.slice(i + 1) }];
  });
}

/** «20261209», «20261209T143000» o «20261209T143000Z» → milisegundos. */
export function parseIcsDate(value: string, params: Record<string, string> = {}): { ms: number; allDay: boolean } | null {
  const m = value.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  if (m[4] === undefined || params.VALUE === 'DATE') return { ms: new Date(y, mo, d).getTime(), allDay: true };
  const [h, mi, s] = [Number(m[4]), Number(m[5]), Number(m[6] ?? 0)];
  return { ms: m[7] ? Date.UTC(y, mo, d, h, mi, s) : new Date(y, mo, d, h, mi, s).getTime(), allDay: false };
}

function duration(value: string): number {
  const m = value.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return HOUR;
  return (Number(m[1] ?? 0) * 7 + Number(m[2] ?? 0)) * DAY + Number(m[3] ?? 0) * HOUR + Number(m[4] ?? 0) * 60_000 + Number(m[5] ?? 0) * 1000;
}

interface Rule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  count?: number;
  until?: number;
}

function rule(value: string): Rule | null {
  const o: Record<string, string> = {};
  for (const part of value.split(';')) {
    const [k, v] = part.split('=');
    if (k && v) o[k.toUpperCase()] = v;
  }
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(o.FREQ ?? '')) return null;
  return { freq: o.FREQ as Rule['freq'], interval: Math.max(1, Number(o.INTERVAL ?? 1) || 1), ...(o.COUNT ? { count: Number(o.COUNT) } : {}), ...(o.UNTIL ? { until: parseIcsDate(o.UNTIL)?.ms ?? undefined } : {}) } as Rule;
}

/** Fechas de cada repetición (sencillas: cada N días, semanas, meses o años) dentro de la ventana. */
export function occurrences(start: number, r: Rule, from: number, to: number, cap = 400): number[] {
  const out: number[] = [];
  const base = new Date(start);
  for (let n = 0; n < 5000 && out.length < cap; n++) {
    if (r.count !== undefined && n >= r.count) break;
    const d = new Date(base);
    const k = n * r.interval;
    if (r.freq === 'DAILY') d.setDate(base.getDate() + k);
    else if (r.freq === 'WEEKLY') d.setDate(base.getDate() + 7 * k);
    else if (r.freq === 'MONTHLY') d.setMonth(base.getMonth() + k);
    else d.setFullYear(base.getFullYear() + k);
    const t = d.getTime();
    if (t > to || (r.until !== undefined && t > r.until)) break;
    if (t >= from) out.push(t);
  }
  return out;
}

export interface ParsedEvent {
  uid: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  notes?: string;
  rule?: Rule;
}

export function parseIcs(text: string): ParsedEvent[] {
  const out: ParsedEvent[] = [];
  let cur: Prop[] | null = null;
  for (const p of lines(text)) {
    if (p.name === 'BEGIN' && p.value === 'VEVENT') cur = [];
    else if (p.name === 'END' && p.value === 'VEVENT' && cur) {
      const get = (n: string) => cur!.find((x) => x.name === n);
      const s = get('DTSTART') && parseIcsDate(get('DTSTART')!.value, get('DTSTART')!.params);
      if (s) {
        const e = get('DTEND') && parseIcsDate(get('DTEND')!.value, get('DTEND')!.params);
        const end = e ? e.ms : get('DURATION') ? s.ms + duration(get('DURATION')!.value) : s.allDay ? s.ms + DAY : s.ms + HOUR;
        const where = get('LOCATION')?.value ? unescapeText(get('LOCATION')!.value) : '';
        const what = get('DESCRIPTION')?.value ? unescapeText(get('DESCRIPTION')!.value) : '';
        const notes = [where && `Lugar: ${where}`, what].filter(Boolean).join('\n');
        const r = get('RRULE') ? rule(get('RRULE')!.value) : null;
        const title = unescapeText(get('SUMMARY')?.value ?? '').trim() || 'Sin título';
        out.push({ uid: get('UID')?.value.trim() || `${title}|${s.ms}`, title, start: s.ms, end: Math.max(end, s.ms), allDay: s.allDay, ...(notes ? { notes: notes.slice(0, 500) } : {}), ...(r ? { rule: r } : {}) });
      }
      cur = null;
    } else cur?.push(p);
  }
  return out;
}

/** Eventos de la agenda con identificador estable: `ics:<calendario>:<uid>`; así importar dos veces no duplica. */
export function toAgenda(parsed: ParsedEvent[], source: string, now: number, window = { before: 30 * DAY, after: 365 * DAY }): AgendaEvent[] {
  const out: AgendaEvent[] = [];
  for (const e of parsed) {
    const starts = e.rule ? occurrences(e.start, e.rule, now - window.before, now + window.after) : [e.start];
    for (const s of starts) {
      out.push({ id: `ics:${hash(source)}:${hash(e.uid)}${e.rule ? `:${s}` : ''}`, title: e.title, start: s, end: s + (e.end - e.start), ...(e.allDay ? { allDay: true } : {}), ...(e.notes ? { notes: e.notes } : {}), createdAt: now });
    }
  }
  return out;
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateOnly = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

/** Todos los eventos como archivo .ics (se abre en cualquier calendario). */
export function toIcs(events: AgendaEvent[], now: number): string {
  const rows = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PyroHorns//Agenda//ES', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    rows.push('BEGIN:VEVENT', `UID:${e.id}@pyrohorns`, `DTSTAMP:${stamp(now)}`);
    if (e.allDay) rows.push(`DTSTART;VALUE=DATE:${dateOnly(e.start)}`, `DTEND;VALUE=DATE:${dateOnly(Math.max(e.end, e.start + DAY))}`);
    else rows.push(`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`);
    rows.push(`SUMMARY:${escapeText(e.title)}`);
    if (e.notes) rows.push(`DESCRIPTION:${escapeText(e.notes)}`);
    rows.push('END:VEVENT');
  }
  rows.push('END:VCALENDAR');
  return `${rows.join('\r\n')}\r\n`;
}

/** `webcal://` es https; solo se aceptan direcciones https. */
export function feedUrl(input: string): string | null {
  const url = input.trim().replace(/^webcal:\/\//i, 'https://');
  return /^https:\/\/[^\s]+$/i.test(url) ? url : null;
}

/** Prefijo de los ids de un calendario: para quitar los eventos que ya no están en él. */
export const feedPrefix = (url: string) => `ics:${hash(url)}:`;

/** Trae los eventos nuevos o cambiados y quita los que desaparecieron del calendario. Devuelve cuántos se guardaron y cuántos se quitaron. */
export function applyFeed(existing: AgendaEvent[], fresh: AgendaEvent[], url: string): { save: AgendaEvent[]; drop: string[] } {
  const ids = new Set(fresh.map((e) => e.id));
  const prefix = feedPrefix(url);
  const known = new Map(existing.map((e) => [e.id, e]));
  return {
    save: fresh.filter((e) => {
      const old = known.get(e.id);
      return !old || old.title !== e.title || old.start !== e.start || old.end !== e.end || old.notes !== e.notes || !!old.allDay !== !!e.allDay;
    }),
    drop: existing.filter((e) => e.id.startsWith(prefix) && !ids.has(e.id)).map((e) => e.id),
  };
}

