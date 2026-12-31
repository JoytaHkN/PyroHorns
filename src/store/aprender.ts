/** Progreso de «Aprender informática» (P103): por dónde vas en cada lección y lo último que viste de cada web para practicar. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

export interface LessonProgress {
  /** Último paso visto (desde 0). */
  step: number;
  done: boolean;
  /** Preguntas acertadas en el último intento. */
  quiz: number;
  at: number;
}

export interface WebVisit {
  lastUrl?: string;
  lastTitle?: string;
  notes?: string;
  at: number;
}

interface State {
  lessons: Record<string, LessonProgress>;
  webs: Record<string, WebVisit>;
  /** La última lección abierta, para «Seguir». */
  last?: string;
  /** P068: el simulador 3D de cada lección (ruta en Debian de su página), para no fabricarlo otra vez. */
  simuladores: Record<string, string>;
  setSimulador: (key: string, ruta: string | null) => void;
  setStep: (key: string, step: number) => void;
  finish: (key: string, quiz: number) => void;
  reset: (key: string) => void;
  visit: (web: string, url: string, title?: string) => void;
  setNotes: (web: string, notes: string) => void;
}

export const useAprender = create<State>()(
  persist(
    (set) => ({
      lessons: {},
      webs: {},
      simuladores: {},
      setSimulador: (key, ruta) =>
        set((s) => {
          const simuladores = { ...s.simuladores };
          if (ruta) simuladores[key] = ruta;
          else delete simuladores[key];
          return { simuladores };
        }),
      setStep: (key, step) =>
        set((s) => {
          const prev = s.lessons[key];
          if (prev && prev.step === step && s.last === key) return s;
          return { last: key, lessons: { ...s.lessons, [key]: { step, done: prev?.done ?? false, quiz: prev?.quiz ?? 0, at: Date.now() } } };
        }),
      finish: (key, quiz) =>
        set((s) => {
          const prev = s.lessons[key];
          return { lessons: { ...s.lessons, [key]: { step: prev?.step ?? 0, done: true, quiz: Math.max(quiz, prev?.quiz ?? 0), at: Date.now() } } };
        }),
      reset: (key) =>
        set((s) => {
          const lessons = { ...s.lessons };
          delete lessons[key];
          return { lessons };
        }),
      visit: (web, url, title) =>
        set((s) => {
          const prev = s.webs[web];
          if (prev?.lastUrl === url && prev.lastTitle === title) return s;
          return { webs: { ...s.webs, [web]: { ...prev, lastUrl: url, lastTitle: title, at: Date.now() } } };
        }),
      setNotes: (web, notes) => set((s) => ({ webs: { ...s.webs, [web]: { ...s.webs[web], notes, at: Date.now() } } })),
    }),
    { name: 'pyrohorns-aprender', storage: persistStorage, version: 1 },
  ),
);

/** Lecciones terminadas de una lista de claves. */
export const doneCount = (lessons: Record<string, LessonProgress>, keys: string[]) => keys.filter((k) => lessons[k]?.done).length;
