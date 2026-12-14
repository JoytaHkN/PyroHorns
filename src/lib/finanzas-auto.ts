/**
 * Actualización automática de Finanzas (pedido del 2026-12-14): al abrir la app, si Claude Code o Codex están listos, se piden los
 * movimientos nuevos. La primera vez se pide el año completo (de a un mes, para que un corte no pierda todo); después solo lo que falta
 * desde la última vez, porque no aparecen movimientos hacia atrás. Puro: qué ventana pedir y cómo contarla.
 */

export type AutoAgent = 'off' | 'claude' | 'codex';

export interface Entry {
  /** Cuándo se hizo la petición. */
  at: number;
  /** La ventana pedida. */
  from: number;
  to: number;
  /** Quién lo pidió: un agente, o `correo` (notificaciones y correo leídos por la app, con reglas y un modelo de respaldo). */
  agent: Exclude<AutoAgent, 'off'> | 'correo';
  /** Movimientos nuevos que entraron (los repetidos no cuentan). */
  added: number;
  ok: boolean;
  /** Si falló, por qué (corto). */
  note?: string;
  /** Lo pidió el sistema solo al abrir la app. */
  auto: boolean;
}

export interface Progress {
  /** Todo lo anterior a esto ya se pidió con éxito (0: nada todavía). */
  coveredUntil: number;
  lastTry: number;
  /** Fallos seguidos. */
  failures: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Se vuelve a mirar un día hacia atrás: un correo puede llegar tarde. Lo repetido no se duplica. */
export const OVERLAP = DAY;
/** No se pide más seguido que esto (abrir la app varias veces no gasta tu cupo). */
export const MIN_GAP = 20 * 60_000;
/** Cada petición del año completo cubre como máximo esto. */
export const CHUNK = 31 * DAY;
/** Tras 3 fallos seguidos se espera antes de reintentar. */
export const BACKOFF = 6 * HOUR;
export const LOG_MAX = 40;

/** Desde cuándo se pide «el año completo»: el 1 de enero de este año (o del anterior si estamos en enero o febrero). */
export function yearStart(now: number): number {
  const d = new Date(now);
  return new Date(d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear(), 0, 1).getTime();
}

export interface Window {
  from: number;
  to: number;
  /** Es parte del año completo (la primera vez o al pedirlo de nuevo). */
  full: boolean;
  /** Después de esta quedan más ventanas por pedir. */
  more: boolean;
}

/** La próxima ventana a pedir, o null si todavía no toca. `force` ignora la espera mínima (el botón manual). */
export function nextWindow(p: Progress, now: number, force = false): Window | null {
  if (!force) {
    if (now - p.lastTry < MIN_GAP) return null;
    if (p.failures >= 3 && now - p.lastTry < BACKOFF) return null;
  }
  const full = p.coveredUntil <= 0;
  const from = full ? yearStart(now) : Math.max(0, p.coveredUntil - OVERLAP);
  if (from >= now) return null;
  const to = Math.min(now, from + CHUNK);
  return { from, to, full, more: to < now };
}

/** Cómo se anota una petición terminada: avanza hasta donde se pidió; un fallo no avanza. */
export function after(p: Progress, w: Window, ok: boolean, now: number): Progress {
  return ok ? { coveredUntil: w.to, lastTry: now, failures: 0 } : { ...p, lastTry: now, failures: p.failures + 1 };
}

/** «desde el 1 de enero hasta el 1 de febrero de 2026»: lo que se le dice al agente. Con hora si la ventana termina ahora. */
export function windowText(from: number, to: number, now = to): string {
  const day = (t: number) => new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  const hour = (t: number) => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  const tail = now - to < 2 * 60_000 ? `${day(to)} a las ${hour(to)}` : day(to);
  return `desde el ${day(from)} hasta el ${tail}`;
}

/** Una línea para el registro: «14 dic 03:10 · desde 13 dic · 5 nuevos». */
export function logLine(e: Entry): string {
  const short = (t: number) => new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '');
  const when = `${short(e.at)} ${new Date(e.at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  const span = `${short(e.from)} → ${short(e.to)}`;
  return `${when} · ${span} · ${e.ok ? `${e.added} ${e.added === 1 ? 'nuevo' : 'nuevos'}` : `falló${e.note ? `: ${e.note}` : ''}`}${e.auto ? '' : ' · a mano'}`;
}

/** El texto corto del título de Finanzas: cuándo se actualizó por última vez. */
export function lastText(log: Entry[], now: number): string {
  const last = log.find((e) => e.ok);
  if (!last) return '';
  const mins = Math.max(0, Math.round((now - last.at) / 60_000));
  const ago = mins < 1 ? 'recién' : mins < 60 ? `hace ${mins} min` : mins < 1440 ? `hace ${Math.round(mins / 60)} h` : `hace ${Math.round(mins / 1440)} d`;
  return `Actualizado ${ago}${last.added ? ` · ${last.added} ${last.added === 1 ? 'nuevo' : 'nuevos'}` : ''}`;
}

/** ¿La respuesta del agente dice que no hay sesión, que venció la suscripción o que se acabó el cupo? Entonces no sirve reintentar cada vez. */
export const authProblem = (output: string): boolean =>
  /please run \/login|not logged in|invalid api key|authentication|unauthori[sz]ed|\b401\b|credit balance|subscription|usage limit|limit reached|session expired|log in again|sign in/i.test(output);
