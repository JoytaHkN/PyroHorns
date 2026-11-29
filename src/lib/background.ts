/**
 * Trabajo en curso (P41): mientras haya alguno, un servicio en primer plano con aviso evita que Android lo frene o cierre al
 * bloquear el teléfono o cambiar de app. El micrófono no sigue en segundo plano (opción elegida: b).
 */
export interface WorkService {
  start(label: string): void;
  stop(): void;
}

let service: WorkService | null = null;
let next = 0;
const active = new Map<number, string>();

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

/** Marca el comienzo de un trabajo; devuelve cómo marcar que terminó. El aviso muestra `label`, nunca textos del usuario. */
export function keepWorking(label: string): () => void {
  const id = ++next;
  active.set(id, label);
  safely(() => service?.start(label));
  return () => {
    if (!active.delete(id)) return;
    const rest = [...active.values()].pop();
    safely(() => (rest ? service?.start(rest) : service?.stop()));
  };
}
