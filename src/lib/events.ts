/**
 * Agenda propia (F28-2): fechas, agrupación por día y el cambio entre el calendario del teléfono y la agenda de PyroHorns.
 * La parte pura (sin el móvil) se prueba aparte; `withOwnAgenda` solo usa los almacenes de la app.
 */
import type { CalendarEvent } from '@/lib/assistant/agenda';
import type { Device, SavedEvent } from '@/lib/assistant/run';
import { uid, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import type { AgendaEvent } from '@/types/chat';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAY = 86_400_000;

/** «05/12/2026», «5-12-2026» o «5/12» (este año) → medianoche de ese día, o null si no existe. */
export function parseDay(text: string, now: Date): number | null {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : now.getFullYear()];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date.getTime() : null;
}

/** «09:30», «9.05» o «18» → minutos desde la medianoche, o null. */
export function parseTime(text: string): number | null {
  const m = text.trim().match(/^(\d{1,2})(?:[:.](\d{1,2}))?$/);
  if (!m) return null;
  const [h, min] = [Number(m[1]), m[2] === undefined ? 0 : Number(m[2])];
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Inicio y fin a partir de lo que se escribe en el formulario. Sin hora (y sin «todo el día») no vale. */
export function eventRange(dayText: string, timeText: string, minutesText: string, allDay: boolean, now: Date): { start: number; end: number; allDay: boolean } | null {
  const day = parseDay(dayText, now);
  if (day === null) return null;
  if (allDay) return { start: day, end: day + DAY, allDay: true };
  const time = parseTime(timeText);
  if (time === null) return null;
  const minutes = Math.max(1, Math.min(24 * 60, Number(minutesText) || 60));
  const start = day + time * 60_000;
  return { start, end: start + minutes * 60_000, allDay: false };
}

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** «Hoy», «Mañana» o «sábado 5 de diciembre». */
export function formatDay(ms: number, now: Date): string {
  const today = startOfDay(now.getTime());
  const day = startOfDay(ms);
  if (day === today) return 'Hoy';
  if (day === today + DAY) return 'Mañana';
  const d = new Date(day);
  return `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** Lo que viene (los eventos de hoy aunque ya hayan empezado), agrupado por día y ordenado. Lo pasado no se enseña. */
export function groupByDay(events: AgendaEvent[], now: Date): { label: string; day: number; events: AgendaEvent[] }[] {
  const today = startOfDay(now.getTime());
  const groups = new Map<number, AgendaEvent[]>();
  for (const e of events) {
    if (e.end <= today) continue;
    const day = Math.max(startOfDay(e.start), today);
    groups.set(day, [...(groups.get(day) ?? []), e]);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, list]) => ({
      day,
      label: formatDay(day, now),
      events: list.sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay) || a.start - b.start),
    }));
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** «todo el día» o «09:30–10:15». */
export function formatEventTime(e: AgendaEvent): string {
  if (e.allDay) return 'todo el día';
  const [a, b] = [new Date(e.start), new Date(e.end)];
  return `${pad2(a.getHours())}:${pad2(a.getMinutes())}–${pad2(b.getHours())}:${pad2(b.getMinutes())}`;
}

/** Lo contrario de `eventRange`: los campos del formulario de un evento que ya existe. */
export function eventFields(e: AgendaEvent): { day: string; time: string; minutes: string } {
  const d = new Date(e.start);
  return {
    day: `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`,
    time: e.allDay ? '' : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
    minutes: e.allDay ? '60' : String(Math.round((e.end - e.start) / 60_000)),
  };
}

export const toCalendarEvents = (events: AgendaEvent[]): CalendarEvent[] =>
  events.map((e) => ({ title: e.title, start: e.start, end: e.end, allDay: !!e.allDay }));

/** Quién abre la pantalla de la agenda (lo pone la app: aquí no se conoce el navegador). */
let openOwn: ((start: number) => void) | null = null;
export const setOwnAgendaOpener = (fn: ((start: number) => void) | null) => {
  openOwn = fn;
};

/**
 * Con la agenda propia elegida (Perfil → Asistente y automatización → Apps predeterminadas), el asistente crea, lee, deshace y abre eventos en PyroHorns y no
 * en el calendario del teléfono. Con «sistema» devuelve el dispositivo tal cual.
 */
export function withOwnAgenda(base: Device): Device {
  if (useSettings.getState().agendaApp !== 'pyrohorns') return base;
  return {
    ...base,
    addEvent: async (title: string, start: number, end: number): Promise<SavedEvent> => {
      const id = uid();
      useChat.getState().saveEvent({ id, title, start, end, createdAt: Date.now() });
      return { id, calendar: 'PyroHorns', visible: true };
    },
    deleteEvent: async (id: string) => useChat.getState().removeEvent(id),
    events: async (from: number, to: number) => toCalendarEvents(useChat.getState().events.filter((e) => e.start < to && e.end > from)),
    openCalendar: async (start: number) => {
      if (!openOwn) throw new Error('La agenda de PyroHorns solo se abre en la app.');
      openOwn(start);
    },
  };
}
