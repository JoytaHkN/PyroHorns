/** Escenas de inglés: calificar la respuesta, puntos, nivel, racha, meta semanal y qué escena sugerir. Puro (sin modelo ni pantalla). */
import { SCENES, type Scene, type Step, type Topic } from '@/data/escenas';
import { scoreSpeech, type Scored } from '@/lib/pronounce';

/** El texto tal como se muestra: sin los corchetes de las palabras libres. */
export const shown = (text: string) => text.replace(/[[\]]/g, '');

/** Lo que se exige al calificar: sin las palabras libres (tu nombre). */
export const required = (text: string) => text.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

/** Nota mínima (de 0 a 5) para dar la respuesta por buena: al menos el 70 % de las palabras, en orden. */
export const PASS_GRADE = 4;

export interface Judged {
  ok: boolean;
  /** Cuál de las respuestas se parece más a lo dicho. */
  index: number;
  scored: Scored;
}

/** Compara lo que se entendió (voz o texto) con cada respuesta buena del paso y se queda con la más parecida. */
export function judge(heard: string, step: Step): Judged {
  const share = (x: Scored) => x.correct / Math.max(1, x.total);
  let index = 0;
  let scored = scoreSpeech(required(step.answers[0]!.text), heard, 'en');
  for (let i = 1; i < step.answers.length; i++) {
    const next = scoreSpeech(required(step.answers[i]!.text), heard, 'en');
    if (share(next) > share(scored)) {
      index = i;
      scored = next;
    }
  }
  return { ok: scored.grade >= PASS_GRADE, index, scored };
}

export interface StepResult {
  ok: boolean;
  /** Intentos que llevó. */
  tries: number;
  /** Miró las sugerencias. */
  hint: boolean;
  /** Vio el texto o la traducción antes de responder. */
  peek: boolean;
}

export const STEP_MAX = 20;

/** Puntos de un paso: 10 por lograrlo, +5 al primer intento, +3 sin sugerencias, +2 sin mirar el texto. Fallar da 2 por intentarlo. */
export function stepXp(r: StepResult): number {
  if (!r.ok) return 2;
  return 10 + (r.tries === 1 ? 5 : 0) + (r.hint ? 0 : 3) + (r.peek ? 0 : 2);
}

export const MISSION_BONUS = 20;

export interface SceneResult {
  /** Se cumplió la misión: todos los pasos bien. */
  mission: boolean;
  xp: number;
  /** 0 si la misión no se cumplió; si no, de 1 a 3. */
  stars: 0 | 1 | 2 | 3;
}

export function sceneResult(results: StepResult[]): SceneResult {
  const mission = results.length > 0 && results.every((r) => r.ok);
  const steps = results.reduce((sum, r) => sum + stepXp(r), 0);
  const percent = results.length ? (steps / (results.length * STEP_MAX)) * 100 : 0;
  const stars = !mission ? 0 : percent >= 80 ? 3 : percent >= 55 ? 2 : 1;
  return { mission, xp: steps + (mission ? MISSION_BONUS : 0), stars };
}

/** Nivel según los puntos: el 2 a los 50, el 3 a los 200, el 4 a los 450… (50 × (nivel − 1)²). */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  const from = 50 * (level - 1) ** 2;
  return { level, into: xp - from, need: 50 * level ** 2 - from };
}

export interface Activity {
  xp: number;
  scenes: number;
}

const dayBefore = (day: string) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/** Días seguidos con práctica. Si hoy aún no practicas, la racha de ayer sigue viva. */
export function streak(activity: Record<string, Activity>, today: string): number {
  let day = (activity[today]?.xp ?? 0) > 0 ? today : dayBefore(today);
  let count = 0;
  while ((activity[day]?.xp ?? 0) > 0) {
    count++;
    day = dayBefore(day);
  }
  return count;
}

export const WEEK_GOAL = 3;

/** Escenas completadas en los últimos 7 días (hoy incluido). */
export function weekScenes(activity: Record<string, Activity>, today: string): number {
  let day = today;
  let total = 0;
  for (let i = 0; i < 7; i++) {
    total += activity[day]?.scenes ?? 0;
    day = dayBefore(day);
  }
  return total;
}

export interface SceneRecord {
  best: number;
  stars: number;
  plays: number;
}

/** Escenas en el orden que conviene: primero las de tus intereses que no has cumplido, luego las otras sin cumplir, y al final las cumplidas. */
export function recommended(interests: Topic[], done: Record<string, SceneRecord>, scenes: Scene[] = SCENES): Scene[] {
  const score = (s: Scene) => (done[s.id]?.stars ? 100 : 0) + (s.topics.some((t) => interests.includes(t)) ? 0 : 10) + s.level;
  return [...scenes].sort((a, b) => score(a) - score(b));
}

/** Frase de ánimo según el resultado, siempre concordada y sin signos de más. */
export function verdict(result: SceneResult, record: SceneRecord | undefined): string {
  if (!result.mission) return 'Misión sin cumplir: repite la escena, cada intento te deja un poco más cerca.';
  const beat = record && record.plays > 0 && result.xp > record.best;
  if (beat) return `¡Nuevo récord! Superaste tu marca anterior (${record.best} puntos).`;
  return result.stars === 3 ? 'Misión cumplida con tres estrellas.' : 'Misión cumplida. Repítela para conseguir las tres estrellas.';
}
