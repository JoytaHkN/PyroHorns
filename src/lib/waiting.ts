/** Qué se muestra mientras llega la respuesta (P36): etapas reales y, entre medias, frases que no afirman nada. */
export const MUSINGS = ['Atando cabos…', 'Eligiendo las palabras…', 'Dándole vueltas…', 'Ordenando las ideas…', 'Afilando la respuesta…', 'Encendiendo las chispas…'];

export interface Waiting {
  searching: boolean;
  loading: boolean;
  /** Palabras de razonamiento recibidas. */
  thinkingWords: number;
  /** Palabras generadas que todavía no se ven. */
  writingWords: number;
  /** Segundos desde que empezó la espera. */
  seconds: number;
}

export const wordCount = (s: string | undefined) => (s ? s.split(/\s+/).filter(Boolean).length : 0);

export function waitingText(w: Waiting): string {
  if (w.searching) return 'Buscando en internet…';
  if (w.loading) return 'Cargando el modelo…';
  if (w.writingWords > 0) return `Escribiendo… ${w.writingWords} palabras`;
  if (w.thinkingWords > 0) return `Pensando… ${w.thinkingWords} palabras de razonamiento`;
  // Los primeros segundos, la etapa real; después, frases que van cambiando.
  // Cada 2 s: con respuestas rápidas, cada 3 s casi nunca se veía cambiar (casilla 50).
  if (w.seconds < 2) return 'Leyendo tu pregunta…';
  return MUSINGS[Math.floor((w.seconds - 2) / 2) % MUSINGS.length]!;
}
