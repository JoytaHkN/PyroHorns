/** Espera a que la base cifrada esté abierta y los ajustes guardados, ya cargados. Las tareas automáticas del arranque no deben mirar datos a medio cargar. */
import { useBoot } from '@/store/boot';

interface Persisted {
  persist: { hasHydrated: () => boolean };
}

/** Devuelve true cuando todo está listo, o false si no lo estuvo en `seconds` (por ejemplo, la base sigue bloqueada). */
export async function whenReady(stores: Persisted[], seconds = 90): Promise<boolean> {
  const limit = Date.now() + seconds * 1000;
  while (Date.now() < limit) {
    if (useBoot.getState().state === 'ready' && stores.every((s) => s.persist.hasHydrated())) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}
