/**
 * Trabajo en curso (P41): mientras haya alguno, un servicio en primer plano con aviso evita que Android lo frene o cierre al
 * bloquear el teléfono o cambiar de app. El micrófono no sigue en segundo plano (opción elegida: b).
 */
export interface WorkService {
  start(label: string, route: string): void;
  stop(): void;
}

let service: WorkService | null = null;
let next = 0;
const active = new Map<number, { label: string; route: string }>();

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

/**
 * Marca el comienzo de un trabajo; devuelve cómo marcar que terminó. El aviso muestra `label`, nunca textos del usuario;
 * `route` es adónde lleva tocarlo (ver `notice-route.ts`).
 */
export function keepWorking(label: string, route = ''): () => void {
  const id = ++next;
  active.set(id, { label, route });
  safely(() => service?.start(label, route));
  return () => {
    if (!active.delete(id)) return;
    const rest = [...active.values()].pop();
    safely(() => (rest ? service?.start(rest.label, rest.route) : service?.stop()));
  };
}
