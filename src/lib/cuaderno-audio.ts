/**
 * Guión del audio del cuaderno en capítulos. Puro (la orden para Debian se arma en cuaderno-audio-export.ts, que se
 * ejecuta con `runJob`; separado de este archivo para que las pruebas no tengan que cargar react-native).
 */
export interface Chapter {
  title: string;
  body: string;
}

/** Pide al modelo un guión de audio por capítulos, pensado para leerse en voz alta (sin listas ni símbolos). */
export function chapterScriptPrompt(context: string, subject: string, minutes: number): string {
  const words = Math.max(150, Math.round(minutes * 130));
  return (
    `Material de estudio sobre «${subject}»:\n"""\n${context}\n"""\n\n` +
    `Escribe el guión de un audio explicativo de unos ${minutes} minutos (cerca de ${words} palabras en total) para leer en voz alta. ` +
    `Estructura exacta, con estos títulos tal cual:\n` +
    `## Introducción\n(2 a 3 frases que presentan el tema, sin listas)\n` +
    `## Capítulo 1: título corto\n(texto a leer, frases naturales, sin listas ni símbolos)\n` +
    `## Capítulo 2: título corto\n(igual)\n` +
    `(entre 3 y 5 capítulos en total, numerados en orden)\n` +
    `## Cierre\n(1 a 2 frases que cierran la idea)\n\n` +
    `Usa solo el material de arriba; si algo no está, no lo inventes. Responde en español, sin introducción fuera del guión.`
  );
}

/** Separa el guión en capítulos por sus títulos «## »; cada cuerpo es una sola frase continua lista para leer. */
export function parseChapters(text: string): Chapter[] {
  const chapters: Chapter[] = [];
  let cur: Chapter | null = null;
  for (const raw of text.replace(/<think>[\s\S]*?<\/think>/g, '').split('\n')) {
    const line = raw.replace(/\*\*/g, '').trim();
    const head = line.match(/^#{1,3}\s*(.+)$/);
    if (head) {
      cur = { title: head[1]!.trim(), body: '' };
      chapters.push(cur);
    } else if (cur && line) {
      cur.body = cur.body ? `${cur.body} ${line}` : line;
    }
  }
  return chapters.filter((c) => c.body.trim().length > 0);
}

export const sanitizeAudioName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'audio';
/** Metadata FFMETADATA1 no admite salto de línea, «;» ni «=» en el valor sin escapar; para un título de capítulo basta con quitarlos. */
export const sanitizeChapterTitle = (s: string) => s.replace(/[\r\n;=\\]/g, ' ').trim() || 'Capítulo';
