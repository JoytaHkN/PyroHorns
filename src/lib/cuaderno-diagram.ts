/**
 * Parser del artefacto «diagrama» (DIAGRAM_ASK en lib/estudio.ts): el modelo escribe líneas con un prefijo fijo
 * («PASO:», «VS:» + «A:»/«B:», «NIVEL:», «CICLO:») y aquí se detecta cuál usó y se arma la estructura para dibujarlo
 * con SVG real (nunca como texto). Puro.
 */

export type DiagramData =
  | { kind: 'flujo'; steps: string[] }
  | { kind: 'comparacion'; a: string; b: string; pointsA: string[]; pointsB: string[] }
  | { kind: 'piramide'; levels: string[] }
  | { kind: 'ciclo'; stages: string[] }
  | { kind: 'vacio' };

const clean = (s: string) => s.replace(/\*\*|__|`/g, '').trim();

export function parseDiagram(text: string): DiagramData {
  const lines = text
    .split('\n')
    .map((l) => clean(l.replace(/^[\s\-*\d.)]+/, '')))
    .filter(Boolean);

  const vsLine = lines.find((l) => /^VS\s*:/i.test(l));
  if (vsLine) {
    const [, names] = vsLine.split(/:/, 2);
    const [a, b] = (names ?? '').split('|').map((s) => s.trim());
    const pointsA: string[] = [];
    const pointsB: string[] = [];
    for (const l of lines) {
      const ma = l.match(/^A\s*:\s*(.+)$/i);
      const mb = l.match(/^B\s*:\s*(.+)$/i);
      if (ma) pointsA.push(ma[1]!.trim());
      else if (mb) pointsB.push(mb[1]!.trim());
    }
    if (pointsA.length || pointsB.length) return { kind: 'comparacion', a: a || 'A', b: b || 'B', pointsA, pointsB };
  }

  const steps = lines.filter((l) => /^PASO\s*:/i.test(l)).map((l) => l.replace(/^PASO\s*:\s*/i, '').trim());
  if (steps.length >= 2) return { kind: 'flujo', steps };

  const levels = lines.filter((l) => /^NIVEL\s*:/i.test(l)).map((l) => l.replace(/^NIVEL\s*:\s*/i, '').trim());
  if (levels.length >= 2) return { kind: 'piramide', levels };

  const stages = lines.filter((l) => /^CICLO\s*:/i.test(l)).map((l) => l.replace(/^CICLO\s*:\s*/i, '').trim());
  if (stages.length >= 3) return { kind: 'ciclo', stages };

  return { kind: 'vacio' };
}

/** P056: el ancho del diagrama del cuaderno según el espacio: llena la tarjeta sin bajar de 240 ni pasar de 480 puntos. */
export function anchoCuaderno(disponible: number): number {
  return Math.round(Math.min(480, Math.max(240, disponible)));
}
