/**
 * Bitácora de proceso: pasos breves de lo que hizo la app para responder. Son hechos reales del motor (modelo cargado,
 * documentos consultados, búsqueda web, herramientas, contexto resumido), no texto inventado por un modelo; del razonamiento
 * solo se toma la primera frase útil.
 */
export type StepKind = 'model' | 'docs' | 'web' | 'tool' | 'context' | 'thought' | 'note';

export interface ProcessStep {
  at: number;
  kind: StepKind;
  text: string;
}

export const STEP_ICON: Record<StepKind, string> = { model: '🧠', docs: '📄', web: '🌐', tool: '🛠️', context: '🗂️', thought: '💭', note: '✦' };

/** Cuántos pasos se enseñan en vivo. */
export const LIVE_STEPS = 3;
const MAX_STEPS = 40;
const MAX_TEXT = 160;

const clip = (t: string) => {
  const one = t.replace(/\s+/g, ' ').trim();
  return one.length > MAX_TEXT ? `${one.slice(0, MAX_TEXT - 1).trimEnd()}…` : one;
};

/** Añade un paso (sin repetir el último igual y con tope). */
export function addStep(steps: ProcessStep[] | undefined, kind: StepKind, text: string, at = Date.now()): ProcessStep[] {
  const clean = clip(text);
  const list = steps ?? [];
  if (!clean) return list;
  const last = list[list.length - 1];
  if (last && last.kind === kind && last.text === clean) return list;
  return [...list, { at, kind, text: clean }].slice(-MAX_STEPS);
}

/** Primera frase útil de un razonamiento: salta saludos vacíos y líneas de pura forma. */
export function firstThought(thinking: string | undefined): string | null {
  if (!thinking) return null;
  const lines = thinking
    .replace(/<\/?think>/gi, '')
    .split(/\n+/)
    .map((l) => l.replace(/^[\s*#>\-•\d.)]+/, '').trim())
    .filter((l) => l.length >= 12);
  for (const line of lines) {
    const sentence = line.match(/^[^.!?¿¡]*[^.!?]*[.!?]?/)?.[0]?.trim() ?? line;
    const s = sentence.length >= 12 ? sentence : line;
    if (/^(ok|okay|vale|bien|hmm+|let me|a ver)\b[,.!\s]*$/i.test(s)) continue;
    return clip(s);
  }
  return null;
}

/** Los últimos pasos, para verlos en vivo. */
export const liveSteps = (steps: ProcessStep[] | undefined): ProcessStep[] => (steps ?? []).slice(-LIVE_STEPS);

export const stepsTitle = (steps: ProcessStep[] | undefined): string => {
  const n = steps?.length ?? 0;
  return `Proceso · ${n} ${n === 1 ? 'paso' : 'pasos'}`;
};

/** Texto para copiar y citar luego: «Se hizo así para evitar X y lograr Y». */
export function processText(steps: ProcessStep[], question: string, goal?: string): string {
  const head = `Pregunta: ${clip(question) || '(sin texto)'}`;
  const body = steps.map((s, i) => `${i + 1}. ${STEP_ICON[s.kind]} ${s.text}`).join('\n');
  const why = goal ? `\nSe hizo así para ${goal}.` : '\nSe hizo así para basar la respuesta en lo anterior y no inventar datos.';
  return `${head}\n${body}${why}`;
}

export const stepsOn = (setting: boolean | undefined): boolean => setting !== false;
