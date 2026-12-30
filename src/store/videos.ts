/** P118: las descargas de video en marcha y su historial (guardado en el teléfono; solo lo terminado, hasta 100). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { historyToSave, isActive, parseHistory, type Descarga } from '@/lib/videos-descarga';

export const VIDEOS_KEY = 'pyrohorns-videos-historial';

interface VideosState {
  items: Descarga[];
  loaded: boolean;
  load: () => Promise<void>;
  upsert: (d: Descarga) => void;
  patch: (id: string, change: Partial<Descarga>) => void;
  remove: (id: string) => void;
}

const persist = (items: Descarga[]) => {
  void AsyncStorage.setItem(VIDEOS_KEY, JSON.stringify(historyToSave(items))).catch(() => {});
};

export const useVideos = create<VideosState>((set, get) => ({
  items: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const saved = parseHistory(await AsyncStorage.getItem(VIDEOS_KEY).catch(() => null));
    // Lo que ya está en memoria (una descarga empezada antes de abrir la pantalla) manda sobre lo guardado.
    const mine = new Set(get().items.map((d) => d.id));
    set({ loaded: true, items: [...get().items, ...saved.filter((d) => !mine.has(d.id))].sort((a, b) => b.at - a.at) });
  },
  upsert: (d) => {
    const items = [d, ...get().items.filter((x) => x.id !== d.id)].sort((a, b) => b.at - a.at);
    set({ items });
    if (!isActive(d)) persist(items);
  },
  patch: (id, change) => {
    const items = get().items.map((d) => (d.id === id ? { ...d, ...change } : d));
    set({ items });
    // El progreso cambia varias veces por segundo: solo se escribe al terminar.
    if (change.status && !isActive({ status: change.status })) persist(items);
  },
  remove: (id) => {
    const items = get().items.filter((d) => d.id !== id);
    set({ items });
    persist(items);
  },
}));
