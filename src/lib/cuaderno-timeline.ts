/**
 * Parser del artefacto «tiempo» (líneas tipo "1950: texto" o "Paso 3: texto", una por hecho; ver el `ask` de 'tiempo'
 * en lib/estudio.ts). Antes se mostraba como Markdown plano; aquí se separa fecha/paso y descripción para dibujar
 * una línea de tiempo real (ver components/cuaderno/timeline.tsx). Puro.
 */

export interface TimelineEvent {
  /** Lo que va destacado arriba de la tarjeta: un año, una fecha o «Paso N». */
  when: string;
  text: string;
}

const clean = (s: string) => s.replace(/\*\*|__|`/g, '').trim();

export function parseTimeline(text: string): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (const raw of text.split('\n')) {
    const line = clean(raw.replace(/^[\s\-*]+/, ''));
    if (!line) continue;
    // Fecha o año al principio («1950:», «12/1950 —», «Paso 3:», «Año 3:») y el resto como descripción.
    const m = line.match(/^(\d{3,4}|\d{1,4}(?:[./-]\d{1,4}){1,2}|(?:paso|año|etapa|fase)\s*\d+)\s*[:\-–—.)]\s*(.+)$/i);
    if (m) {
      events.push({ when: m[1]!.trim(), text: m[2]!.trim() });
      continue;
    }
    // Numerado simple («1. texto») sin fecha: se usa el número como paso.
    const n = line.match(/^(\d+)[.)]\s*(.+)$/);
    if (n) {
      events.push({ when: `Paso ${n[1]}`, text: n[2]!.trim() });
      continue;
    }
    if (events.length) events[events.length - 1]!.text += ` ${line}`;
  }
  return events;
}
