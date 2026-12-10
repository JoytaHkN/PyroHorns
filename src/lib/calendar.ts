/** El calendario propio: cuadrícula del mes, en qué días cae cada evento y las órdenes que llegan de fuera. Puro. */
export interface DeviceCalendar {
  id: string;
  name: string;
  account: string;
  color: string;
  writable: boolean;
  visible: boolean;
  primary: boolean;
}

export interface CalEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location: string;
  notes: string;
  calendarId: string;
  color: string;
  repeats: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Seis semanas que cubren el mes, empezando en lunes. */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i));
}

/** Los de todo el día vienen en medianoche UTC: se pasan a la medianoche del mismo día en la hora del teléfono, y al revés. */
export const fromUtcDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
};
export const toUtcDay = (ms: number) => {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

/** El inicio y fin de un evento en la hora del teléfono. */
export const localRange = (e: Pick<CalEvent, 'start' | 'end' | 'allDay'>) => (e.allDay ? { start: fromUtcDay(e.start), end: fromUtcDay(e.end) } : { start: e.start, end: e.end });

/** Eventos por día (un evento de varios días aparece en todos), dentro de lo que muestra la cuadrícula. */
export function byDay(events: CalEvent[], grid: Date[]): Map<string, CalEvent[]> {
  const out = new Map<string, CalEvent[]>();
  for (const day of grid) {
    const from = day.getTime();
    const to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    const list = events
      .filter((e) => {
        const r = localRange(e);
        return r.start < to && (r.end > from || r.start >= from);
      })
      .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
    if (list.length) out.set(dayKey(day), list);
  }
  return out;
}

export const REPEATS = [
  { id: '', label: 'No se repite' },
  { id: 'DAILY', label: 'Cada día' },
  { id: 'WEEKLY', label: 'Cada semana' },
  { id: 'MONTHLY', label: 'Cada mes' },
  { id: 'YEARLY', label: 'Cada año' },
] as const;

export const REMINDERS = [
  { minutes: -1, label: 'Sin aviso' },
  { minutes: 0, label: 'A la hora' },
  { minutes: 10, label: '10 min antes' },
  { minutes: 60, label: '1 hora antes' },
  { minutes: 1440, label: '1 día antes' },
] as const;

export interface CalendarOrder {
  open: 'home' | 'day' | 'new';
  title?: string;
  location?: string;
  notes?: string;
  start?: number;
  end?: number;
  allDay?: boolean;
}

export function parseOrder(raw: string | undefined): CalendarOrder | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<CalendarOrder>;
    if (o.open !== 'home' && o.open !== 'day' && o.open !== 'new') return null;
    return o as CalendarOrder;
  } catch {
    return null;
  }
}
