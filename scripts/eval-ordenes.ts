/**
 * Mide cuántas órdenes reales del usuario entiende la app sin el modelo (P95, opción a del 2026-12-05).
 * Reproduce el orden del motor (`send` en src/lib/engine.ts): comando «@», preguntas sobre la app, abrir pantallas, notas, agenda y
 * planilla. Uso (en la caché): npx tsx scripts/eval-ordenes.ts [tests/data/ordenes-reales.tsv] [--detalle]
 */
import { readFileSync } from 'node:fs';
import { appQuestion } from '@/lib/app-answers';
import { agendaQuery } from '@/lib/assistant/agenda';
import { parseRoute, rewriteCommand } from '@/lib/assistant/intents';
import { noteQuery } from '@/lib/assistant/notes-query';
import { stripHonorifics } from '@/lib/assistant/slots';
import { viewRequest } from '@/lib/assistant/views';

const NOW = new Date(2026, 11, 5, 10, 0); // sábado 5 de diciembre de 2026, 10:00
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[.,;:!?¿¡]/g, '').trim();
const hhmm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const dayOffset = (ms: number) => Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(NOW).setHours(0, 0, 0, 0)) / 86_400_000);

/** Lo que haría la app con la frase, en el mismo formato que las etiquetas. */
export function understand(phrase: string): string {
  const cmd = rewriteCommand(phrase);
  if (cmd.web) return 'web';
  if (appQuestion(cmd.text)) return 'ninguna';
  const view = viewRequest(cmd.text, NOW);
  if (view) return view.view === 'alarms' ? 'ver:alarmas' : view.last ? 'ver:ultimo' : 'ver:calendario';
  if (noteQuery(cmd.text)) return 'notas';
  if (agendaQuery(cmd.text, NOW)) return 'agenda';
  const r = parseRoute(cmd.text, NOW);
  if (!r) return 'ninguna';
  if (r.kind !== 'action') return r.kind === 'question' ? 'pregunta' : 'ninguna';
  const a = r.action as unknown as Record<string, unknown>;
  switch (a.type) {
    case 'event': return `evento:${a.title}|+${dayOffset(a.start as number)}|${hhmm(a.start as number)}`;
    case 'call': return `llamar:${a.name}`;
    case 'alarm': return `alarma:${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}`;
    case 'note': return `nota:${a.text}`;
    case 'task': return `tarea:${a.text}`;
    default: return String(a.type);
  }
}

/** ¿Lo que hizo la app cumple la etiqueta? */
export function matches(got: string, want: string): boolean {
  if (want === 'evento?') return got.startsWith('evento:') || got === 'pregunta';
  const [wk, wv = ''] = want.split(/:(.*)/s);
  const [gk, gv = ''] = got.split(/:(.*)/s);
  if (wk !== gk) return false;
  if (wk === 'evento') {
    const [wt, wd, wh] = wv.split('|');
    const [gt = '', gd, gh] = gv.split('|');
    return (wt === '*' || fold(gt).includes(fold(wt!))) && wd === gd && wh === gh;
  }
  if (wv === '*' || wv === '') return true;
  // Llamar: la app quita a propósito el rango («sargento Muñoz» → «Muñoz») y busca en toda la agenda (P37-6): vale igual.
  if (wk === 'llamar') return fold(stripHonorifics(gv)) === fold(stripHonorifics(wv));
  return fold(gv) === fold(wv);
}

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--')) ?? 'tests/data/ordenes-reales.tsv';
const rows = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t') as [string, string]);
let ok = 0;
const misses: string[] = [];
for (const [phrase, want] of rows) {
  const got = understand(phrase);
  if (matches(got, want)) ok++;
  else misses.push(`✗ «${phrase}» → ${got} (esperado ${want})`);
}
console.log(`${ok}/${rows.length} bien (${Math.round((100 * ok) / rows.length)} %) · ${rows.length - ok} errores`);
if (args.includes('--detalle')) console.log(misses.join('\n'));
