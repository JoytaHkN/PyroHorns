/**
 * Repaso espaciado (variante de SM-2): cada tarjeta vuelve justo antes de olvidarse. Puro.
 * «Otra vez» la devuelve en 10 minutos; «Difícil», «Bien» y «Fácil» alargan el intervalo cada vez más.
 */
export interface CardState {
  /** Facilidad: cuánto crece el intervalo en cada acierto (mínimo 1,3). */
  ease: number;
  /** Días hasta el siguiente repaso (0 = hoy, tras un fallo). */
  interval: number;
  /** Cuándo toca (milisegundos). */
  due: number;
  reps: number;
  lapses: number;
}

/** 0 Otra vez · 1 Difícil · 2 Bien · 3 Fácil */
export type Grade = 0 | 1 | 2 | 3;

export const DAY = 86_400_000;
const RETRY = 10 * 60_000;
const clampEase = (e: number) => Math.max(1.3, Math.round(e * 100) / 100);

export const fresh = (now: number): CardState => ({ ease: 2.5, interval: 0, due: now, reps: 0, lapses: 0 });

export function review(state: CardState | undefined, grade: Grade, now: number): CardState {
  const s = state ?? fresh(now);
  if (grade === 0) return { ease: clampEase(s.ease - 0.2), interval: 0, due: now + RETRY, reps: 0, lapses: s.lapses + 1 };
  let interval: number;
  let ease = s.ease;
  if (grade === 1) {
    interval = s.reps === 0 ? 1 : Math.max(1, Math.round(s.interval * 1.2));
    ease = clampEase(ease - 0.15);
  } else if (grade === 2) {
    interval = s.reps === 0 ? 1 : s.reps === 1 ? 3 : Math.round(s.interval * ease);
  } else {
    interval = s.reps === 0 ? 3 : Math.round(s.interval * ease * 1.3);
    ease = clampEase(ease + 0.15);
  }
  return { ease, interval: Math.max(1, interval), due: now + Math.max(1, interval) * DAY, reps: s.reps + 1, lapses: s.lapses };
}

export const isDue = (state: CardState | undefined, now: number) => !state || state.due <= now;

/** Lo que dirá cada botón: «10 min», «1 d», «3 d»… */
export function nextLabels(state: CardState | undefined, now: number): [string, string, string, string] {
  const label = (g: Grade) => {
    const next = review(state, g, now);
    return g === 0 ? '10 min' : `${next.interval} d`;
  };
  return [label(0), label(1), label(2), label(3)];
}

/**
 * Qué estudiar hoy: primero lo que ya toca repasar (lo más atrasado antes) y después algunas tarjetas nuevas (`newLimit` al día, para
 * no abrumar). `seenToday` descuenta las nuevas que ya se vieron.
 */
export function studyQueue(ids: string[], cards: Record<string, CardState>, now: number, newLimit = 8, newSeenToday = 0): string[] {
  const due = ids.filter((id) => cards[id] && cards[id]!.due <= now).sort((a, b) => cards[a]!.due - cards[b]!.due);
  const fresh = ids.filter((id) => !cards[id]).slice(0, Math.max(0, newLimit - newSeenToday));
  return [...due, ...fresh];
}
