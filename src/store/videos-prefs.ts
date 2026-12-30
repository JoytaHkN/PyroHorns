/**
 * P044: lo que se recuerda de «Descargar videos»: la última elección (formato y dónde guardar, para no elegir de nuevo si es la
 * misma) y las rutas de descarga predefinidas (carpetas de la galería o carpetas del teléfono elegidas a mano).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DESTINO_GALERIA, destinosDe, formatoDe, FORMATO_INICIAL, type Destino, type Formato } from '@/lib/videos-descarga';
import { persistStorage } from './storage';

interface VideosPrefs {
  ultimo: Formato;
  ultimoDestino: string;
  destinos: Destino[];
  recordar: (formato: Formato, destinoId: string) => void;
  agregarDestino: (d: Destino) => void;
  quitarDestino: (id: string) => void;
}

export const useVideosPrefs = create<VideosPrefs>()(
  persist(
    (set) => ({
      ultimo: FORMATO_INICIAL,
      ultimoDestino: DESTINO_GALERIA.id,
      destinos: [DESTINO_GALERIA],
      recordar: (ultimo, ultimoDestino) => set({ ultimo, ultimoDestino }),
      agregarDestino: (d) => set((s) => ({ destinos: destinosDe([...s.destinos.filter((x) => x.id !== d.id), d]) })),
      quitarDestino: (id) =>
        set((s) => ({
          destinos: destinosDe(s.destinos.filter((x) => x.id !== id)),
          ultimoDestino: s.ultimoDestino === id ? DESTINO_GALERIA.id : s.ultimoDestino,
        })),
    }),
    {
      name: 'pyrohorns-videos-prefs',
      storage: persistStorage,
      version: 1,
      merge: (saved, actual) => {
        const s = (saved ?? {}) as Partial<VideosPrefs>;
        const destinos = destinosDe(s.destinos);
        const ultimoDestino = destinos.some((d) => d.id === s.ultimoDestino) ? (s.ultimoDestino as string) : DESTINO_GALERIA.id;
        return { ...actual, ultimo: formatoDe(s.ultimo), ultimoDestino, destinos };
      },
    },
  ),
);
