/**
 * Servidores locales que están levantados en este teléfono. Cada programa que abre una página en 127.0.0.1 se registra aquí y la
 * app muestra un botón flotante para verla dentro (`components/local-preview.tsx`). La lista se limpia sola cuando dejan de responder.
 */
import { create } from 'zustand';
import { previewUrl } from '@/lib/preview';

export interface LocalServer {
  id: string;
  title: string;
  url: string;
  /** `starting` hasta que el servidor responde. */
  state: 'starting' | 'ready';
}

interface Store {
  servers: LocalServer[];
  /** Id del servidor que se está viendo; null si no hay vista abierta. */
  shown: string | null;
  register: (id: string, title: string, url: string, open?: boolean) => void;
  unregister: (id: string) => void;
  show: (id: string) => void;
  hide: () => void;
  /**
   * Pantallas con su propia fila de botones sobre el cuadro de escribir (el Taller y el chat general): mientras están abiertas,
   * los «Ver …» van en esa fila y no flotan encima (se tapaban con «Ir al final» y «Salto de agente»). Cuenta las abiertas.
   */
  docked: number;
  dock: () => () => void;
}

const watchers = new Map<string, boolean>();

/** Espera a que la dirección conteste (cualquier respuesta vale); false si no llega en ~2 minutos. */
export async function waitForServer(url: string, alive: () => boolean = () => true): Promise<boolean> {
  for (let i = 0; i < 120 && alive(); i++) {
    try {
      await fetch(url, { method: 'HEAD' });
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  return false;
}

export const useLocalServers = create<Store>()((set, get) => ({
  servers: [],
  shown: null,
  register: (id, title, url, open = false) => {
    if (!previewUrl(url)) return;
    set((s) => ({ servers: [...s.servers.filter((x) => x.id !== id), { id, title, url, state: 'starting' }] }));
    watchers.set(id, true);
    void waitForServer(url, () => watchers.get(id) === true).then((ok) => {
      if (!ok || watchers.get(id) !== true) return;
      set((s) => ({ servers: s.servers.map((x) => (x.id === id ? { ...x, state: 'ready' } : x)), shown: open ? id : s.shown }));
    });
  },
  unregister: (id) => {
    watchers.delete(id);
    set((s) => ({ servers: s.servers.filter((x) => x.id !== id), shown: s.shown === id ? null : s.shown }));
  },
  show: (id) => {
    if (get().servers.some((x) => x.id === id)) set({ shown: id });
  },
  hide: () => set({ shown: null }),
  docked: 0,
  dock: () => {
    set((s) => ({ docked: s.docked + 1 }));
    let done = false;
    return () => {
      if (done) return;
      done = true;
      set((s) => ({ docked: Math.max(0, s.docked - 1) }));
    };
  },
}));

/** Para otras partes de la app (una simulación, una página que el usuario pidió): abre una dirección local ya levantada. */
export function openLocalPreview(url: string, title = 'Vista previa'): void {
  useLocalServers.getState().register(`manual:${url}`, title, url, true);
}
