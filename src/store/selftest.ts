/** Última Autoprueba y las marcas a mano (P39): se guardan para poder salir a probar y volver. Sin nombres (S9). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { APP_BUILD } from '@/lib/app-build';
import type { Manual, SelfTestRun } from '@/lib/selftest/report';
import { persistStorage } from './storage';

interface SelfTestState {
  run: SelfTestRun | null;
  /** Archivo del informe en APK IA/diagnosticos. */
  path: string | null;
  /** Qué se está probando ahora; null si no corre. No se guarda. */
  current: string | null;
  setCurrent: (current: string | null) => void;
  start: (run: SelfTestRun, path: string | null) => void;
  update: (run: SelfTestRun) => void;
  /** Tocar otra vez la misma marca la quita. */
  mark: (id: number, value: Manual) => void;
  /** Lo que el usuario cuenta de una casilla que falla. */
  setNote: (id: number, text: string) => void;
  /** P99: la frase de prueba, igual en todas las casillas (se escribe sola en el chat o se dice en las de voz), y las favoritas. */
  phrase: string;
  favorites: string[];
  setPhrase: (text: string) => void;
  toggleFavorite: (text: string) => void;
}

export const useSelfTest = create<SelfTestState>()(
  persist(
    (set) => ({
      run: null,
      path: null,
      current: null,
      setCurrent: (current) => set({ current }),
      start: (run, path) => set({ run, path }),
      // Las marcas puestas mientras corre no se pisan.
      update: (run) => set((s) => ({ run: { ...run, manual: s.run?.manual ?? run.manual, manualApp: s.run?.manualApp ?? run.manualApp, notes: s.run?.notes ?? run.notes } })),
      phrase: '',
      favorites: [],
      setPhrase: (phrase) => set({ phrase }),
      toggleFavorite: (text) =>
        set((s) => {
          const t = text.trim();
          if (!t) return s;
          return { favorites: s.favorites.includes(t) ? s.favorites.filter((f) => f !== t) : [...s.favorites, t].slice(-12) };
        }),
      setNote: (id, text) => set((s) => (s.run ? { run: { ...s.run, notes: { ...(s.run.notes ?? {}), [id]: text } } } : s)),
      mark: (id, value) =>
        set((s) => {
          if (!s.run) return s;
          const { [id]: previous, ...manual } = s.run.manual;
          const { [id]: _was, ...apps } = s.run.manualApp ?? {};
          // Tocar otra vez la misma marca la quita, salvo si es de otra compilación: entonces se renueva (casilla pedida de nuevo).
          const stale = (s.run.manualApp?.[id] ?? '') !== APP_BUILD;
          const removing = previous === value && !stale;
          return { run: { ...s.run, manual: removing ? manual : { ...manual, [id]: value }, manualApp: removing ? apps : { ...apps, [id]: APP_BUILD } } };
        }),
    }),
    { name: 'pyrohorns-selftest', storage: persistStorage, version: 1, partialize: ({ run, path, phrase, favorites }) => ({ run, path, phrase, favorites }) },
  ),
);
