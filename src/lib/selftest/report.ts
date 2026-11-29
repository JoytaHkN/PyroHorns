/** Informe de la Autoprueba (P38). Sin nombres ni números de contactos (S9). */
import { stamp } from '@/lib/full-report';
import type { Outcome } from './simulate';
import type { Step } from './script';

export interface Check {
  name: string;
  /** null: informativo o no se pudo comprobar. */
  ok: boolean | null;
  detail: string;
}

export interface StepResult {
  step: Step;
  outcome: Outcome;
  ok: boolean | null;
}

export const mark = (ok: boolean | null) => (ok === null ? '–' : ok ? '✓' : '✗');

export function summary(checks: Check[], steps: StepResult[]): string {
  const all = [...checks.map((c) => c.ok), ...steps.map((s) => s.ok)];
  const failed = all.filter((ok) => ok === false).length;
  const passed = all.filter((ok) => ok === true).length;
  return failed ? `${passed} bien · ${failed} fallan` : `${passed} bien · sin fallos`;
}

export function formatSelfTest(app: string, at: Date, checks: Check[], steps: StepResult[], source: string): string {
  return [
    `PyroHorns · autoprueba · ${stamp(at)}`,
    app,
    summary(checks, steps),
    '',
    '== Revisiones ==',
    ...checks.map((c) => `${mark(c.ok)} ${c.name}: ${c.detail}`),
    '',
    `== Frases en simulación (${source}) ==`,
    'No se llamó, creó ni abrió nada.',
    ...steps.map(
      (s) => `${mark(s.ok)} ${s.step.line}${s.step.expect ? ` [esperado: ${s.step.expect}]` : ''}\n    → ${s.outcome.kind}: ${s.outcome.detail}`,
    ),
    '',
    'A mano quedan: dictar, el modo de voz y cómo se ven las pantallas (docs/guion-prueba.md, bloques B a E).',
  ].join('\n');
}
