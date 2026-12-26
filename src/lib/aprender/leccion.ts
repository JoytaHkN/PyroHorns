/** Cálculos de la pantalla de una lección, separados para poder probarlos sin React. */
import type { VLesson } from './tipos';

/** Lo que muestra cada elemento en un paso: los textos chicos se acumulan de un paso al siguiente. */
export function stepState(lesson: VLesson, step: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of lesson.nodes) if (n.sub) out[n.id] = n.sub;
  for (let i = 0; i <= step && i < lesson.steps.length; i++) Object.assign(out, lesson.steps[i]!.state ?? {});
  return out;
}

/** Cuánto se queda cada paso en modo automático: lo que tarda en viajar todo dos veces, o lo que toma leer el texto. */
export function autoDelay(lesson: VLesson, step: number): number {
  const s = lesson.steps[step];
  if (!s) return 5000;
  return Math.max(5000, (s.flow?.length ?? 0) * 2300, s.text.length * 55);
}

/** La práctica como Markdown: el bloque bash trae el botón «Enviar a la terminal». */
export const practiceText = (p: NonNullable<VLesson['practice']>) => `${p.goal}\n\n\`\`\`bash\n${p.script}\n\`\`\`\n\n**Para pensar:** ${p.question}`;
