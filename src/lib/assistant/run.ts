import { LOCKED_MESSAGE, notesForAssistant } from '@/lib/notes-access';
/** Ejecuta las acciones del asistente. El acceso al teléfono se inyecta para poder probarlo. */
import { uid, useChat } from '@/store/chat';
import type { AgendaItem } from '@/types/chat';
import { dayText, durationText, when, type Action } from './actions';
import { agendaAnswer, type AgendaRange, type CalendarEvent } from './agenda';
import { diag } from '@/lib/diag-log';
import { withOwnAgenda } from '@/lib/events';
import { pickContact } from './contacts';
import { dayLabel } from './slots';

export interface PhoneContact {
  name: string;
  phones: string[];
  emails: string[];
}

/** Evento guardado: su id, el calendario donde quedó y si ese calendario está visible. */
export interface SavedEvent {
  id: string;
  calendar: string;
  visible: boolean;
}

/** «guardada»: se pulsó ✓. «apagado»: sin control por accesibilidad. El resto, dónde falló. */
export type AlarmOutcome = 'guardada' | 'apagado' | 'sin_editor' | 'sin_boton' | 'no_cerro';

export interface Device {
  /** Contactos que coinciden con el nombre (pide el permiso si falta). */
  contacts(name: string): Promise<PhoneContact[]>;
  /** Abre el marcador con el número; el usuario pulsa llamar. */
  dial(number: string): Promise<void>;
  /** Abre el chat de WhatsApp con el número; el usuario envía. */
  whatsapp(number: string): Promise<void>;
  /** Pide el permiso de calendario si falta, guarda el evento y lo vuelve a leer para confirmarlo. */
  addEvent(title: string, start: number, end: number): Promise<SavedEvent>;
  deleteEvent(id: string): Promise<void>;
  /** Eventos de los calendarios visibles (pide el permiso si falta). */
  events(from: number, to: number): Promise<CalendarEvent[]>;
  /** Si quedó guardada, o por qué hay que confirmarla a mano. */
  setAlarm(hour: number, minute: number, label: string): Promise<AlarmOutcome>;
  setTimer(seconds: number, label: string): Promise<void>;
  /** Abre la lista de alarmas del Reloj. Android no deja leerlas ni borrarlas desde otra app. */
  showAlarms(): Promise<void>;
  /** Abre la app Calendario en ese día (solo lectura). */
  openCalendar(start: number): Promise<void>;
}

let device: Device | null = null;
export const setDevice = (d: Device | null) => {
  device = d;
};

const phone = (): Device => {
  if (!device) throw new Error('Esta acción solo funciona en la app de Android.');
  // F28-2: con la agenda propia elegida, los eventos van a PyroHorns y no al calendario del teléfono.
  return withOwnAgenda(device);
};

/** La respuesta a «¿qué tengo mañana?», con lo que haya en el calendario del teléfono. */
export const readAgenda = async (range: AgendaRange) => agendaAnswer(range, await phone().events(range.from, range.to));

export async function openAlarms(): Promise<string> {
  await phone().showAlarms();
  return 'Abrí tus alarmas en el Reloj. Puedo crear alarmas, pero Android no me deja leerlas ni borrarlas.';
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

function addItem(item: Omit<AgendaItem, 'id' | 'createdAt'>): string {
  const id = uid();
  useChat.getState().saveItem({ id, createdAt: Date.now(), ...item });
  return id;
}

export interface Outcome {
  result: string;
  /** Identifica lo creado para poder deshacerlo. */
  ref?: string;
  /** Hay duda sobre el contacto: no se hizo nada y el usuario toca uno. */
  choices?: string[];
}

/**
 * Lo que se dice al pedir una alarma: la hora con «de la mañana/tarde/noche» y el día en que sonará. El Reloj de Huawei no
 * guarda hasta tocar ✓: solo se dice «Puse» si se pulsó.
 */
export function alarmSpoken(hour: number, minute: number, now: Date, outcome: AlarmOutcome): string {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  const diff = Math.round((at.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const day = diff === 0 ? 'hoy' : diff === 1 ? 'mañana' : dayLabel(at);
  const part = hour >= 20 || hour < 5 ? 'de la noche' : hour < 12 ? 'de la mañana' : 'de la tarde';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const at12 = `${day}, a las ${h12}:${String(minute).padStart(2, '0')} ${part}`;
  if (outcome === 'guardada') return `Puse la alarma para ${at12}.`;
  if (outcome === 'apagado')
    return `Abrí el Reloj con la alarma para ${at12}. Toca ✓ para que quede puesta. Para que la confirme yo, activa PyroHorns en Accesibilidad.`;
  return `Abrí el Reloj con la alarma para ${at12}, pero no pude confirmarla. Toca ✓ para que quede puesta.`;
}

const choose = (name: string, candidates: PhoneContact[]): Outcome => ({
  result: `Hay ${new Set(candidates.map((c) => c.name)).size} personas con «${name}». Escoge una tocándola o diciendo su número.`,
  choices: [...new Set(candidates.map((c) => c.name))],
});

export async function runAction(a: Action): Promise<Outcome> {
  switch (a.type) {
    case 'note':
      return { result: 'Nota guardada', ref: addItem({ kind: 'note', text: a.text }) };
    case 'task':
      return { result: 'Tarea anotada', ref: addItem({ kind: 'task', text: a.text, ...(a.due ? { due: a.due } : {}) }) };
    case 'complete': {
      const t = fold(a.text);
      const found = useChat.getState().items.find((i) => i.kind === 'task' && !i.done && fold(i.text).includes(t));
      if (!found) throw new Error('No encontré una tarea pendiente con ese texto.');
      useChat.getState().saveItem({ ...found, done: true });
      return { result: `Hecha: ${found.text}`, ref: found.id };
    }
    case 'list': {
      const readable = notesForAssistant(useChat.getState().items);
      if (a.what === 'notes' && !readable) return { result: LOCKED_MESSAGE };
      const items = (readable ?? []).filter((i) => (a.what === 'notes' ? i.kind === 'note' : i.kind === 'task' && !i.done));
      if (!items.length) return { result: a.what === 'notes' ? 'No tienes notas.' : 'No tienes tareas pendientes.' };
      return { result: items.map((i) => `• ${i.text}${i.due ? ` (${when(i.due)})` : ''}`).join('\n') };
    }
    case 'event': {
      let title = a.title;
      if (a.guest) {
        // El correo del invitado solo se añade si no hay duda de quién es.
        const pick = pickContact(a.guest, await phone().contacts(a.guest));
        const c = pick && 'contact' in pick ? pick.contact : null;
        if (c?.emails[0]) title = `${a.title} (${c.name}: ${c.emails[0]})`;
      }
      const saved = await phone().addEvent(title, a.start, a.start + a.minutes * 60_000);
      return {
        result: saved.visible
          ? `Evento guardado en «${saved.calendar}»`
          : `Evento guardado en «${saved.calendar}», pero ese calendario está oculto: muéstralo en la app Calendario.`,
        ref: saved.id,
      };
    }
    case 'call': {
      const withPhone = (await phone().contacts(a.name)).filter((c) => c.phones.length > 0);
      const pick = pickContact(a.name, withPhone, a.exact);
      if (!pick) throw new Error(`No encontré a ${a.name} con número en tus contactos.`);
      if ('candidates' in pick) return choose(a.name, pick.candidates);
      const c = pick.contact;
      const number = c.phones[0]!;
      if (a.channel === 'whatsapp') {
        await phone().whatsapp(number);
        return { result: `WhatsApp abierto con ${c.name}: envía tú el mensaje.` };
      }
      await phone().dial(number);
      return { result: `Marcador abierto con ${c.name} (${number}): pulsa llamar.` };
    }
    case 'email': {
      const found = await phone().contacts(a.name);
      const withMail = found.filter((c) => c.emails.length > 0);
      const pick = pickContact(a.name, withMail.length ? withMail : found, a.exact);
      if (!pick) throw new Error(`No encontré a ${a.name} en tus contactos.`);
      if ('candidates' in pick) return choose(a.name, pick.candidates);
      const c = pick.contact;
      if (!c.emails.length) return { result: `${c.name} no tiene correo guardado.` };
      return { result: `${c.name}: ${c.emails.join(', ')}` };
    }
    case 'alarm': {
      const outcome = await phone().setAlarm(a.hour, a.minute, a.label);
      diag('accion', 'alarma_confirmar', { estado: outcome });
      return { result: alarmSpoken(a.hour, a.minute, new Date(), outcome), ref: 'reloj' };
    }
    case 'timer':
      await phone().setTimer(a.seconds, a.label);
      return { result: `Puse un temporizador de ${durationText(a.seconds)}.`, ref: 'reloj' };
    case 'openCalendar':
      await phone().openCalendar(a.start);
      return { result: `Calendario abierto en ${dayText(a.start)}.` };
  }
}

export async function undoAction(a: Action, ref: string): Promise<void> {
  const chat = useChat.getState();
  if (a.type === 'note' || a.type === 'task') chat.removeItem(ref);
  else if (a.type === 'complete') {
    const item = chat.items.find((i) => i.id === ref);
    if (item) chat.saveItem({ ...item, done: false });
  } else if (a.type === 'event') await phone().deleteEvent(ref);
  // P89: Android no deja que otra app borre una alarma; se abre la lista del Reloj para quitarla con un toque.
  else if (a.type === 'alarm' || a.type === 'timer') await phone().showAlarms();
}

/** Qué se puede deshacer: lo de la app y los eventos; las alarmas y temporizadores abren el Reloj para quitarlos (P89). */
export const canUndo = (a: Action) =>
  a.type === 'note' || a.type === 'task' || a.type === 'complete' || a.type === 'event' || a.type === 'alarm' || a.type === 'timer';
