/**
 * Trabajo en curso (P41): mientras haya alguno, un servicio en primer plano con aviso evita que Android lo frene o cierre al
 * bloquear el teléfono o cambiar de app. El micrófono no sigue en segundo plano (opción elegida: b).
 */
export interface WorkService {
  start(label: string, route: string, awake: boolean): void;
  stop(): void;
}

let service: WorkService | null = null;
let next = 0;
const active = new Map<number, { label: string; route: string; awake: boolean }>();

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
  const rest = [...active.values()].pop();
  safely(() => (rest ? service?.start(rest.label, rest.route, [...active.values()].some((x) => x.awake)) : service?.stop()));
}

function hold(label: string, route: string, awake: boolean): () => void {
  const id = ++next;
  active.set(id, { label, route, awake });
  refresh();
  return () => {
    if (active.delete(id)) refresh();
  };
}

/**
 * Marca el comienzo de un trabajo; devuelve cómo marcar que terminó. El aviso muestra `label`, nunca textos del usuario;
 * `route` es adónde lleva tocarlo (ver `notice-route.ts`).
 */
export const keepWorking = (label: string, route = ''): (() => void) => hold(label, route, true);

/** Solo esperar (a que vuelva el cupo): la app sigue viva, pero sin gastar batería con la CPU despierta. */
export const keepWaiting = (label: string, route = ''): (() => void) => hold(label, route, false);
