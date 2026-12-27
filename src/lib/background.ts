/**
 * Trabajo en curso (P41): mientras haya alguno, un servicio en primer plano con aviso evita que Android lo frene o cierre al
 * bloquear el teléfono o cambiar de app. El micrófono no sigue en segundo plano (opción elegida: b).
 */
export interface WorkService {
  start(label: string, route: string, awake: boolean): void;
  stop(): void;
  /**
   * P108: si existe, se avisa trabajo por trabajo (y `start`/`stop` no se usan). Así el lado nativo sabe qué hay en marcha aunque
   * JavaScript esté detenido con la pantalla apagada, y aplica `maxMs` con su propio reloj (los temporizadores de JS se pausan).
   */
  hold?(key: string, label: string, route: string, awake: boolean, maxMs: number): void;
  release?(key: string): void;
}

/** Lo que quien hizo la tarea cuenta al terminarla, para el aviso «terminó». */
export interface DoneInfo {
  /** Título del aviso (por defecto, «Terminó: <rótulo>»). */
  title?: string;
  /** Resumen o detalle (por defecto, cuánto tardó). */
  text?: string;
  failed?: boolean;
  /** No avisar (la detuviste tú). */
  skip?: boolean;
}
export type DoneHandler = (e: { label: string; route: string; ms: number; info?: DoneInfo }) => void;
let doneHandler: DoneHandler | null = null;
export const setDoneHandler = (value: DoneHandler | null) => {
  doneHandler = value;
};

let service: WorkService | null = null;
let next = 0;
const active = new Map<number, { label: string; route: string; awake: boolean; started: number; maxMs: number }>();

export const setWorkService = (value: WorkService | null) => {
  service = value;
};

const safely = (run: () => void) => {
  try {
    run();
  } catch {
    // sin el servicio, el trabajo sigue como antes
  }
};

/** El aviso muestra lo último que empezó; la CPU se mantiene despierta solo si algo trabaja de verdad. */
function refresh(): void {
  if (service?.hold) return;
  const rest = [...active.values()].pop();
  safely(() => (rest ? service?.start(rest.label, rest.route, [...active.values()].some((x) => x.awake)) : service?.stop()));
}

let activityEmit: { start: (id: number, label: string, route: string) => void; end: (id: number, label: string, route: string, ms: number, info?: DoneInfo) => void } | null = null;

export const setActivityEmit = (value: typeof activityEmit) => {
  activityEmit = value;
};

function hold(label: string, route: string, awake: boolean, notify: boolean, maxMs = 0): (info?: DoneInfo) => void {
  const id = ++next;
  const started = Date.now();
  active.set(id, { label, route, awake, started, maxMs });
  safely(() => service?.hold?.(String(id), label, route, awake, maxMs));
  refresh();
  safely(() => activityEmit?.start(id, label, route));
  let watchdog: ReturnType<typeof setTimeout> | null = null;
  const finish = (info?: DoneInfo) => {
    if (watchdog) clearTimeout(watchdog);
    if (!active.delete(id)) return;
    safely(() => service?.release?.(String(id)));
    refresh();
    const ms = Date.now() - started;
    safely(() => activityEmit?.end(id, label, route, ms, info));
    if (notify && !info?.skip) safely(() => doneHandler?.({ label, route, ms, ...(info ? { info } : {}) }));
  };
  // Red de seguridad para tareas cortas por naturaleza: si nadie la cierra, no deja el teléfono despierto hasta el tope del servicio.
  if (maxMs > 0) watchdog = setTimeout(() => finish({ skip: true }), maxMs);
  return finish;
}

/**
 * Marca el comienzo de un trabajo; devuelve cómo marcar que terminó. El aviso muestra `label`, nunca textos del usuario;
 * `route` es adónde lleva tocarlo (ver `notice-route.ts`).
 */
export const keepWorking = (label: string, route = '', opts: { notify?: boolean; /** Tope en ms para tareas cortas: pasado, se suelta sola. */ maxMs?: number } = {}): ((info?: DoneInfo) => void) => hold(label, route, true, opts.notify !== false, opts.maxMs);

/**
 * Vuelve a contar al lado nativo lo que sigue en marcha (al volver a la app): renueva el tope de cada trabajo sin `maxMs`
 * y repone los que el lado nativo hubiera soltado. A los que tienen `maxMs` les queda solo lo que les faltaba.
 */
export function renewWork(now = Date.now()): void {
  if (!service?.hold) return;
  for (const [id, job] of active) {
    const left = job.maxMs > 0 ? job.maxMs - (now - job.started) : 0;
    if (job.maxMs > 0 && left <= 0) continue;
    safely(() => service?.hold?.(String(id), job.label, job.route, job.awake, left));
  }
}

/** Solo esperar (a que vuelva el cupo): la app sigue viva, pero sin gastar batería con la CPU despierta. */
export const keepWaiting = (label: string, route = ''): (() => void) => hold(label, route, false, false);
