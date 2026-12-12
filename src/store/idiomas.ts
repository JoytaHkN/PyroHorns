/** Progreso de «Idiomas»: el estado de repaso de cada tarjeta y el idioma elegido. Se guarda sin cifrar (no hay datos personales). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { review, type CardState, type Grade } from '@/lib/srs';
import { persistStorage } from './storage';
import { dayTitle } from '@/lib/note-tools';
import type { Topic } from '@/data/escenas';
import type { Activity, SceneRecord, SceneResult } from '@/lib/escenas';

interface State {
  cards: Record<string, CardState>;
  /** Cuántas tarjetas se repasaron cada día (clave AAAA-MM-DD), para ver la constancia. */
  days: Record<string, number>;
  grade: (id: string, grade: Grade) => void;
  /** Rutina de inglés: las palabras anotadas de las canciones con su oración, y qué pasos se hicieron cada día. */
  words: RoutineWord[];
  steps: Record<string, number[]>;
  addWord: (word: string) => void;
  setSentence: (word: string, patch: Partial<RoutineWord>) => void;
  removeWord: (word: string) => void;
  toggleStep: (day: string, step: number) => void;
  /** Clases terminadas: la mejor nota media de cada una (0–5). */
  classes: Record<string, number>;
  finishClass: (id: string, score: number) => void;
  /** Escenas de inglés: puntos, actividad por día (racha y meta semanal), récord de cada escena y temas elegidos. */
  xp: number;
  activity: Record<string, Activity>;
  scenes: Record<string, SceneRecord>;
  interests: Topic[];
  finishScene: (id: string, result: SceneResult) => void;
  toggleInterest: (topic: Topic) => void;
}

export interface RoutineWord {
  word: string;
  sentence: string;
  /** La oración corregida; null = el modelo no vio errores; sin valor = sin revisar. */
  fixed?: string | null;
}

const dayKey = (now: number) => dayTitle(new Date(now));

export const useIdiomas = create<State>()(
  persist(
    (set) => ({
      cards: {},
      days: {},
      words: [],
      steps: {},
      classes: {},
      xp: 0,
      activity: {},
      scenes: {},
      interests: [],
      finishScene: (id, result) =>
        set((s) => {
          const day = dayKey(Date.now());
          const before = s.activity[day] ?? { xp: 0, scenes: 0 };
          const record = s.scenes[id] ?? { best: 0, stars: 0, plays: 0 };
          return {
            xp: s.xp + result.xp,
            activity: { ...s.activity, [day]: { xp: before.xp + result.xp, scenes: before.scenes + (result.mission ? 1 : 0) } },
            scenes: { ...s.scenes, [id]: { best: Math.max(record.best, result.xp), stars: Math.max(record.stars, result.stars), plays: record.plays + 1 } },
          };
        }),
      toggleInterest: (topic) => set((s) => ({ interests: s.interests.includes(topic) ? s.interests.filter((t) => t !== topic) : [...s.interests, topic] })),
      finishClass: (id, score) => set((s) => ({ classes: { ...s.classes, [id]: Math.max(score, s.classes[id] ?? 0) } })),
      addWord: (word) =>
        set((s) => (!word || s.words.some((w) => w.word.toLowerCase() === word.toLowerCase()) ? s : { words: [{ word, sentence: '' }, ...s.words] })),
      setSentence: (word, patch) => set((s) => ({ words: s.words.map((w) => (w.word === word ? { ...w, ...patch } : w)) })),
      removeWord: (word) => set((s) => ({ words: s.words.filter((w) => w.word !== word) })),
      toggleStep: (day, step) =>
        set((s) => {
          const now = s.steps[day] ?? [];
          return { steps: { ...s.steps, [day]: now.includes(step) ? now.filter((n) => n !== step) : [...now, step] } };
        }),
      grade: (id, grade) =>
        set((s) => {
          const now = Date.now();
          const key = dayKey(now);
          return { cards: { ...s.cards, [id]: review(s.cards[id], grade, now) }, days: { ...s.days, [key]: (s.days[key] ?? 0) + 1 } };
        }),
    }),
    { name: 'pyrohorns-idiomas', storage: persistStorage, version: 1 },
  ),
);
