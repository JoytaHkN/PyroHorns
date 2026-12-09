/**
 * El gesto «atrás» de Android: cambiar de conversación no crea una pantalla, así que sin esta lista no había «anterior» y la
 * app se cerraba. Puro: el chat decide qué hacer con cada paso.
 */
export type Visit = string | null; // id de la conversación, o null para una nueva

const MAX = 30;

export function remember(history: Visit[], from: Visit, to: Visit): Visit[] {
  return from === to ? history : [...history, from].slice(-MAX);
}

/** El destino anterior que todavía existe y no es donde ya se está. */
export function previous(history: Visit[], current: Visit, exists: (id: string) => boolean): { to: Visit; rest: Visit[] } | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const to = history[i]!;
    if (to !== current && (to === null || exists(to))) return { to, rest: history.slice(0, i) };
  }
  return null;
}
