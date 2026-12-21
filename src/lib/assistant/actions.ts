/**
 * Asistente (P20, punto 1; aprobado por el usuario el 2026-11-25): notas, tareas, eventos, alarmas y temporizadores.
 * El modelo solo recibe las instrucciones cuando el mensaje pide algo de esto, y solo entonces se ejecutan sus bloques.
 */

import { normalizeOrder } from './normalize';
import { stripHonorifics } from './slots';
import { APPS, settingLabel, type AppId, type AppVerb, type SearchKind, type SettingKind } from './extras';

export type Action =
  | { type: 'note'; text: string }
  | { type: 'task'; text: string; due?: number }
  | { type: 'complete'; text: string }
  | { type: 'list'; what: 'tasks' | 'notes' }
  | { type: 'event'; title: string; start: number; minutes: number; guest?: string }
  /** `exact`: el usuario tocó ese contacto, así que vale solo el nombre completo. */
  | { type: 'call'; name: string; channel: 'phone' | 'whatsapp'; exact?: boolean }
  | { type: 'email'; name: string; exact?: boolean }
  | { type: 'alarm'; hour: number; minute: number; label: string }
  | { type: 'timer'; seconds: number; label: string }
  | { type: 'openCalendar'; start: number }
  /** Abrir apps (P20, siguiente punto aprobado): sin preguntar, es reversible (como mucho se abrió la que no era). */
  | { type: 'openApp'; name: string }
  /** Ajustes del teléfono (P20): volumen, brillo y wifi. Libres, sin confirmar (reversibles). */
  | { type: 'volume'; direction: 'subir' | 'bajar' | 'silenciar' }
  | { type: 'brightness'; direction: 'subir' | 'bajar' }
  | { type: 'wifi' }
  | { type: 'notifications'; limit: number }
  /** P20 (SMS): leer es libre; enviar siempre se confirma antes (nunca se manda solo). `number`/`exact`: ver run.ts. */
  | { type: 'sms_read'; limit: number }
  | { type: 'sms_send'; name: string; body: string; exact?: boolean; number?: string }
  /** Habilidades tipo Celia (2026-12-20): se abren apps o ajustes; nada que confirmar (ver `extras.ts`). */
  | { type: 'media'; kind: 'music' | 'video'; query: string; pkg?: string }
  | { type: 'navigate'; destination: string; home?: boolean }
  | { type: 'search'; kind: SearchKind; query: string }
  | { type: 'torch'; on: boolean }
  | { type: 'screenshot' }
  | { type: 'setting'; which: SettingKind }
  | { type: 'camera'; mode: 'photo' | 'video' | 'selfie' }
  /** Apps de Google y mensajería con acción propia (fase 3, 2026-12-21). Redactar nunca envía: deja el borrador. */
  | { type: 'appTask'; app: AppId; verb: AppVerb; text?: string }
  /** Pasos dentro de otras apps por accesibilidad (4d): solo desde una rutina, nunca el modelo. */
  | { type: 'ui'; step: 'tap' | 'type' | 'back' | 'wait'; text?: string; seconds?: number };

const INTENT =
  /(an[oó]ta|ap[uú]nta|recu[eé]rda|recordatorio|ag[eé]nda|calendario|\bevento\b|reuni[oó]n|\bcita\b|\b\w?larma|despi[eé]rta|temporizador|av[ií]same|\btareas?\b|\bpendientes?\b|\bnotas?\b|\babre\b|\babrir\b|\bvolumen\b|\bbrillo\b|\bwifi\b|\bwi-fi\b|\bsms\b|mensajes? de texto|notificaciones?)/i;

/** ¿Pide hacer algo? P98: también llamar («llama a…», y lo mal oído, que `normalizeOrder` corrige antes). */
export const wantsAction = (text: string) => {
  const t = normalizeOrder(text);
  return INTENT.test(t) || /^[\s¿¡]*(?:llama|llamar|marca|marcale)\s+(?:a|al|por)\b/i.test(t);
};

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayLabel = (d: Date) => `${DAYS[d.getDay()]} ${isoDay(d)}`;
/** Día con su fecha, como «miércoles 2026-11-25». */
export const dayText = (ms: number) => dayLabel(new Date(ms));
/** «5 min» o «90 s». */
export const durationText = (seconds: number) => (seconds >= 60 ? `${Math.round(seconds / 60)} min` : `${seconds} s`);

/** Instrucciones que acompañan al mensaje. Llevan la fecha para que «mañana» o «el viernes» tengan sentido. */
export function assistContext(now: Date): string {
  const day = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  return [
    `[Asistente] Hoy es ${dayLabel(now)} y son las ${pad(now.getHours())}:${pad(now.getMinutes())}. Mañana es ${dayLabel(day(1))}. ` +
      `Después: ${[2, 3, 4, 5, 6, 7].map((n) => dayLabel(day(n))).join(', ')}.`,
    'Si el mensaje pide hacer algo, contesta con una frase corta y un bloque por cada acción, así:',
    '```accion\ntipo: evento\ntitulo: Dentista\ninicio: AAAA-MM-DD HH:MM\nduracion: 60\n```',
    'Tipos: nota (texto) · tarea (texto; fecha opcional AAAA-MM-DD HH:MM) · completar (texto de la tarea) · listar (que: tareas o notas) · ' +
      'evento (titulo, inicio, duracion en minutos) · alarma (hora: HH:MM, etiqueta) · temporizador (minutos, etiqueta) · ' +
      'llamar (nombre: como lo dijo el usuario) · abrirapp (nombre: el nombre de la app, tal como la dijo el usuario, ej. «Spotify») · ' +
      'volumen (direccion: subir, bajar o silenciar) · brillo (direccion: subir o bajar) · wifi (sin datos: abre el panel de wifi) · ' +
      'notificaciones (cantidad: cuántas, por defecto 5) · leersms (cantidad: cuántos, por defecto 5) · enviarsms (nombre: como lo dijo el usuario, mensaje: el texto a mandar; nunca se manda sin que el usuario confirme en el chat).',
    'Si falta un dato necesario, pregúntalo y no pongas bloque.',
    'No sabes qué tareas, notas, eventos ni alarmas ya tiene el usuario: si pregunta por ellos, dile que todavía no puedes consultarlos y no inventes.',
    'Nunca digas que llamaste, buscaste, agendaste o pusiste algo si no escribiste el bloque de acción: sin bloque, la app no hizo nada.',
  ].join('\n');
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** «AAAA-MM-DD HH:MM» en hora local; null si la fecha no existe. */
function parseDate(value: string | undefined, defaultHour = 9): number | null {
  const m = value?.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4] ?? String(defaultHour), m[5] ?? '0'].map(Number) as [number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi);
  return date.getMonth() === mo - 1 && date.getDate() === d && h < 24 && mi < 60 ? date.getTime() : null;
}

/** Un JSON con una lista de acciones; null si no es una lista. */
function jsonList(body: string): Record<string, string>[] | null {
  const trimmed = body.trim();
  if (!trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [fold(k), String(v)])));
  } catch {
    return null;
  }
}

function fields(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  const trimmed = body.trim();
  if (trimmed.startsWith('{')) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(trimmed) as Record<string, unknown>)) out[fold(k)] = String(v);
      return out;
    } catch {
      return {};
    }
  }
  for (const line of trimmed.split('\n')) {
    const m = line.match(/^\s*[-*]?\s*([\p{L}_]+)\s*:\s*(.*?)\s*$/u);
    if (m) out[fold(m[1]!)] = m[2]!.replace(/^["']|["',]+$/g, '');
    // Un modelo pequeño pone el tipo como primera línea sin «tipo:» (p. ej. «alarma»).
    else if (!Object.keys(out).length && line.trim()) out.tipo = fold(line.replace(/[*`]/g, '').trim());
  }
  return out;
}

function toAction(f: Record<string, string>): Action | null {
  const type = fold(f.tipo ?? f.type ?? '');
  const text = (f.texto ?? f.titulo ?? f.title ?? f.text ?? '').slice(0, 500).trim();
  const label = (f.etiqueta ?? f.texto ?? f.titulo ?? '').slice(0, 80).trim();
  switch (type) {
    case 'nota':
      return text ? { type: 'note', text } : null;
    case 'tarea': {
      const due = parseDate(f.fecha ?? f.inicio);
      return text ? { type: 'task', text, ...(due ? { due } : {}) } : null;
    }
    case 'completar':
      return text ? { type: 'complete', text } : null;
    case 'listar':
      return { type: 'list', what: fold(f.que ?? '').startsWith('nota') ? 'notes' : 'tasks' };
    case 'evento': {
      const start = parseDate(f.inicio ?? f.fecha);
      const minutes = parseInt(f.duracion ?? '60', 10);
      return text && start ? { type: 'event', title: text, start, minutes: minutes > 0 && minutes <= 1440 ? minutes : 60 } : null;
    }
    case 'alarma': {
      const m = (f.hora ?? '').match(/^(\d{1,2})[:.h](\d{2})/);
      const hour = Number(m?.[1]);
      const minute = Number(m?.[2]);
      return m && hour < 24 && minute < 60 ? { type: 'alarm', hour, minute, label } : null;
    }
    case 'temporizador': {
      const seconds = Math.round(parseFloat((f.minutos ?? '').replace(',', '.')) * 60);
      return seconds > 0 && seconds <= 86400 ? { type: 'timer', seconds, label } : null;
    }
    // P98: el modelo también puede pedir una llamada («Jama, Pao» → llamar a Pao); se busca en toda la agenda y se pregunta si hay duda.
    case 'llamar': {
      const name = stripHonorifics((f.nombre ?? f.texto ?? f.contacto ?? '').trim()).slice(0, 80);
      return name ? { type: 'call', name, channel: fold(f.canal ?? '').startsWith('whats') ? 'whatsapp' : 'phone' } : null;
    }
    case 'abrirapp': {
      const name = (f.nombre ?? f.texto ?? f.titulo ?? '').trim().slice(0, 80);
      return name ? { type: 'openApp', name } : null;
    }
    case 'volumen': {
      const d = fold(f.direccion ?? f.texto ?? '');
      return { type: 'volume', direction: d.startsWith('sil') ? 'silenciar' : d.startsWith('baj') ? 'bajar' : 'subir' };
    }
    case 'brillo': {
      const d = fold(f.direccion ?? f.texto ?? '');
      return { type: 'brightness', direction: d.startsWith('baj') ? 'bajar' : 'subir' };
    }
    case 'wifi':
      return { type: 'wifi' };
    case 'notificaciones': {
      const limit = Number.parseInt(f.cantidad ?? f.limite ?? '5', 10);
      return { type: 'notifications', limit: Number.isFinite(limit) ? Math.min(20, Math.max(1, limit)) : 5 };
    }
    case 'leersms': {
      const limit = Number.parseInt(f.cantidad ?? f.limite ?? '5', 10);
      return { type: 'sms_read', limit: Number.isFinite(limit) ? Math.min(20, Math.max(1, limit)) : 5 };
    }
    case 'enviarsms': {
      const name = stripHonorifics((f.nombre ?? f.contacto ?? '').trim()).slice(0, 80);
      const body = (f.mensaje ?? f.cuerpo ?? f.texto ?? '').trim().slice(0, 1000);
      return name && body ? { type: 'sms_send', name, body } : null;
    }
    default:
      return null;
  }
}

const TYPE_WORDS = ['nota', 'tarea', 'completar', 'listar', 'evento', 'alarma', 'temporizador', 'llamar', 'abrirapp', 'volumen', 'brillo', 'wifi', 'notificaciones', 'leersms', 'enviarsms'];
/** Bloque con cualquier etiqueta: ```accion, ```nota… (los modelos pequeños no siempre usan «accion»). */
const FENCE = /```([\w-]*)[ \t]*\n([\s\S]*?)(```|$)/g;
/** Acción sin ``` : una palabra de tipo en su línea seguida de líneas «clave: valor» (Nemotron Nano lo hace así). */
const BARE = /(^|\n)[ \t]*(nota|tarea|completar|listar|evento|alarma|temporizador|llamar|abrirapp|volumen|brillo|wifi|notificaciones|leersms|enviarsms)[ \t]*\n((?:[ \t]*[-*]?[ \t]*[\p{L}_]+[ \t]*:[^\n]*(?:\n|$))+)/giu;
const MAX_ACTIONS = 5;

/**
 * Separa las acciones del texto. Un bloque sin cerrar (aún llegando) se oculta y no se ejecuta.
 * Repetidas idénticas cuentan una vez. `invalid` cuenta bloques de acción que no se entendieron.
 */
export function extractActions(content: string): { text: string; actions: Action[]; invalid: number } {
  const actions: Action[] = [];
  let invalid = 0;
  const push = (action: Action) => {
    const key = JSON.stringify(action);
    if (actions.length < MAX_ACTIONS && !actions.some((a) => JSON.stringify(a) === key)) actions.push(action);
  };
  let text = content.replace(FENCE, (all, lang: string, body: string, closed: string) => {
    const l = fold(lang);
    const isAction = l === 'accion' || l === 'action' || TYPE_WORDS.includes(l) || /^\s*tipo\s*:/im.test(body) || /"tipo"\s*:/.test(body);
    if (!isAction) return all; // código normal: se queda como está
    if (!closed) return ''; // aún llegando
    // P93: varias acciones en JSON («[{"tipo": "alarma", "hora": "09:00"}]», en ```json): LFM3 lo hizo y la alarma no se puso.
    const list = jsonList(body);
    if (list) {
      for (const f of list) {
        const action = toAction(f);
        if (action) push(action);
        else invalid++;
      }
      return '';
    }
    const f = fields(body);
    if (TYPE_WORDS.includes(l) && !f.tipo) f.tipo = l;
    const action = toAction(f);
    if (action) push(action);
    else invalid++;
    return '';
  });
  text = text.replace(BARE, (all, lead: string, type: string, body: string) => {
    const f = fields(`tipo: ${type}\n${body}`);
    const action = toAction(f);
    if (!action) return all; // no es una acción: texto normal
    push(action);
    return lead;
  });
  return { text: text.trim(), actions, invalid };
}

export function when(ms: number): string {
  const d = new Date(ms);
  return `${dayLabel(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function describeAction(a: Action): string {
  switch (a.type) {
    case 'note':
      return `Nota: ${a.text}`;
    case 'call':
      return `Llamar a ${a.name}${a.channel === 'whatsapp' ? ' por WhatsApp' : ''}`;
    case 'email':
      return `Correo de ${a.name}`;
    case 'task':
      return `Tarea: ${a.text}${a.due ? ` · ${when(a.due)}` : ''}`;
    case 'complete':
      return `Marcar como hecha: ${a.text}`;
    case 'list':
      return a.what === 'notes' ? 'Ver notas' : 'Ver tareas pendientes';
    case 'event':
      return `Evento: ${a.title} · ${when(a.start)} (${a.minutes} min)${a.guest ? ` · con ${a.guest}` : ''}`;
    case 'alarm':
      return `Alarma ${pad(a.hour)}:${pad(a.minute)}${a.label ? ` · ${a.label}` : ''}`;
    case 'timer':
      return `Temporizador de ${durationText(a.seconds)}${a.label ? ` · ${a.label}` : ''}`;
    case 'openCalendar':
      return `Abrir el calendario · ${dayText(a.start)}`;
    case 'openApp':
      return `Abrir ${a.name}`;
    case 'volume':
      return a.direction === 'silenciar' ? 'Silenciar el volumen' : a.direction === 'subir' ? 'Subir el volumen' : 'Bajar el volumen';
    case 'brightness':
      return a.direction === 'subir' ? 'Subir el brillo' : 'Bajar el brillo';
    case 'wifi':
      return 'Abrir el panel de wifi';
    case 'notifications':
      return `Leer las últimas ${a.limit} notificaciones`;
    case 'sms_read':
      return `Leer los últimos ${a.limit} SMS`;
    case 'sms_send':
      return `Enviar un SMS a ${a.name}: «${a.body}»`;
    case 'media':
      return `${a.kind === 'music' ? 'Música' : 'Vídeo'}: ${a.query || 'abrir la app'}`;
    case 'navigate':
      return a.home ? 'Navegar a casa' : `Navegar a ${a.destination}`;
    case 'search':
      return `Buscar: ${a.query}`;
    case 'torch':
      return a.on ? 'Encender la linterna' : 'Apagar la linterna';
    case 'screenshot':
      return 'Captura de pantalla';
    case 'setting':
      return `Abrir ajustes de ${settingLabel(a.which)}`;
    case 'camera':
      return a.mode === 'video' ? 'Grabar un vídeo' : a.mode === 'selfie' ? 'Hacer un selfie' : 'Hacer una foto';
    case 'ui':
      return a.step === 'tap' ? `Tocar «${a.text ?? ''}»` : a.step === 'type' ? `Escribir «${a.text ?? ''}»` : a.step === 'back' ? 'Volver atrás' : `Esperar ${a.seconds ?? 1} s`;
    case 'appTask':
      return a.verb === 'search' ? `Buscar «${a.text ?? ''}» en ${APPS[a.app].label}` : a.verb === 'compose' ? `Redactar en ${APPS[a.app].label}` : a.verb === 'newContact' ? 'Crear un contacto' : a.verb === 'stopwatch' ? 'Abrir el cronómetro' : `Abrir ${APPS[a.app].label}`;
  }
}

const DAY_MS = 24 * 3600_000;
const VAGUE = new Set(['calendario', 'alarma', 'nota', 'tarea', 'evento', 'recordatorio', 'reloj', 'temporizador', 'agenda', 'eso', 'esto', 'algo', 'cosa', 'listo', 'hecho']);

/** Un texto vacío o demasiado general («calendario», «algo») no dice qué hacer. */
function vague(text: string): boolean {
  const t = fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return t.length < 2 || VAGUE.has(t);
}

/** Un nombre de una sola letra buscaría cualquier contacto que empiece así (P32-2). */
const unclearName = (a: { name: string; exact?: boolean }) =>
  !a.exact && (vague(a.name) || a.name.replace(/[^\p{L}\p{N}]/gu, '').length < 2);

/**
 * Por qué no debe hacerse una acción tal como está, o null si puede hacerse. Se mira antes de ejecutarla, en la
 * planilla, en lo que propone el modelo y al confirmarla: el modelo puede inventar una nota o un evento (P26-C1).
 */
export function problemOf(a: Action, now: Date): string | null {
  switch (a.type) {
    case 'note':
      return vague(a.text) ? '¿Qué quieres anotar?' : null;
    case 'task':
      return vague(a.text) ? '¿Qué tarea quieres anotar?' : null;
    case 'complete':
      return vague(a.text) ? '¿Qué tarea quieres marcar como hecha?' : null;
    case 'event': {
      if (vague(a.title)) return '¿Cómo se llama el evento?';
      if (a.start < now.getTime() - DAY_MS) return `Esa fecha ya pasó (${dayText(a.start)}). ¿La quieres en otro año?`;
      const d = new Date(a.start);
      if (d.getHours() === 0 && d.getMinutes() === 0) return '¿A qué hora?';
      return null;
    }
    case 'call':
      return unclearName(a) ? '¿A quién quieres llamar?' : null;
    case 'email':
      return unclearName(a) ? '¿De quién quieres el correo?' : null;
    case 'sms_send':
      if (unclearName(a)) return '¿A quién quieres enviar el SMS?';
      if (vague(a.body)) return '¿Qué texto quieres enviar?';
      return null;
    default:
      return null;
  }
}
