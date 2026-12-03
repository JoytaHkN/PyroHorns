/** Informe de la Autoprueba (P38, P39): casilla por casilla. Sin nombres ni números de contactos (S9). */
import { stamp } from '@/lib/full-report';
import { GROUPS, itemById, ITEMS, type Item } from './checklist';

/** Lo que la app comprobó de una casilla. */
export interface ItemResult {
  /** null: informativo o no se pudo comprobar. */
  ok: boolean | null;
  lines: string[];
}

export type Manual = 'ok' | 'fail';

export interface SelfTestRun {
  app: string;
  /** Cuándo empezó, en milisegundos. */
  at: number;
  /** Modelo de voz con el que se dicta. */
  voice: string;
  auto: Record<number, ItemResult>;
  manual: Record<number, Manual>;
  /** En qué compilación se puso cada marca (se conservan entre compilaciones: antes se borraban al instalar una nueva). */
  manualApp?: Record<number, string>;
  /** Lo que el usuario cuenta de una casilla que marcó ✗ («¿Qué pasó?»); va en el informe para que el agente lo lea. */
  notes?: Record<number, string>;
  /** Frases de `APK IA/pruebas/guion.txt`, si existe. */
  custom: ItemResult[];
}

/** « (compilación N)» si la marca se puso en otra compilación: puede haber cambiado desde entonces. */
function staleNote(run: Pick<SelfTestRun, 'app' | 'manualApp'>, id: number): string {
  const was = run.manualApp?.[id];
  if (!was || was === run.app) return '';
  return ` (marcada en ${was.match(/compilación \d+/)?.[0] ?? 'otra compilación'})`;
}

/** En qué compilación se puso la marca a mano (0 si no se sabe: marcas antiguas). */
const markedIn = (run: Pick<SelfTestRun, 'manualApp'>, id: number) => Number(run.manualApp?.[id]?.match(/compilación (\d+)/)?.[1] ?? 0);

/**
 * ¿Va en «Pendientes prioritarios»? Toda casilla a mano sin marcar (pedido del usuario, 2026-12-02: «las que no te haya marcado
 * con el tiempo, también»), o con una marca anterior a la compilación desde la que se pide de nuevo.
 */
export function isPriorityPending(item: Item, run: Pick<SelfTestRun, 'manual' | 'manualApp'>): boolean {
  if (!item.manual) return false;
  if (!run.manual[item.id]) return true;
  // Pedido del usuario (2026-12-03): lo que marcó como fallo sigue arriba hasta que lo vuelva a marcar bien.
  if (run.manual[item.id] === 'fail') return true;
  return !!item.priority && markedIn(run, item.id) < item.priority;
}

/** Lo que falta marcar: primero lo pedido o cambiado más recientemente, después el resto en el orden de la lista. */
export const priorityItems = (run: Pick<SelfTestRun, 'manual' | 'manualApp'>): Item[] =>
  ITEMS.filter((item) => isPriorityPending(item, run)).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

export const mark = (ok: boolean | null) => (ok === null ? '–' : ok ? '✓' : '✗');

/** ✓ pasa · ✗ falla · · falta marcarla a mano · – sin comprobar. */
export function itemMark(item: Item, run: Pick<SelfTestRun, 'auto' | 'manual'>): '✓' | '✗' | '·' | '–' {
  const auto = run.auto[item.id]?.ok ?? null;
  const manual = run.manual[item.id];
  if (auto === false || manual === 'fail') return '✗';
  if (item.manual && !manual) return '·';
  return auto === true || manual === 'ok' ? '✓' : '–';
}

export function summary(run: SelfTestRun): string {
  const marks = ITEMS.map((item) => itemMark(item, run));
  const count = (m: string) => marks.filter((x) => x === m).length;
  const extra = run.custom.filter((c) => c.ok === false).length;
  return [
    `${count('✓')} bien`,
    `${count('✗')} fallan`,
    `${count('·')} por probar a mano`,
    `${count('–')} sin comprobar`,
    ...(extra ? [`${extra} fallan en tu guion`] : []),
  ].join(' · ');
}

function itemLines(item: Item, run: SelfTestRun): string[] {
  const auto = run.auto[item.id];
  const manual = run.manual[item.id];
  return [
    `${itemMark(item, run)} ${item.id}. ${item.title}`,
    ...(auto ? auto.lines.map((line, i) => `    ${i === 0 ? `app ${mark(auto.ok)} ` : '      '}${line}`) : item.auto ? ['    app: no llegó a ejecutarse'] : []),
    ...(item.manual ? [`    a mano: ${manual ? (manual === 'ok' ? '✓' : '✗') : 'sin probar'}${manual ? staleNote(run, item.id) : ''}`] : []),
    ...(manual === 'fail' && run.notes?.[item.id]?.trim() ? [`    qué pasó: ${run.notes[item.id]!.replace(/\s+/g, ' ').trim()}`] : []),
  ];
}

export function formatSelfTest(run: SelfTestRun): string {
  const pending = priorityItems(run);
  return [
    `PyroHorns · autoprueba · ${stamp(new Date(run.at))}`,
    run.app,
    `Dictado con: ${run.voice}`,
    summary(run),
    'No llamó a nadie (el marcador solo se abrió con 000). Lo de prueba (chat, nota y un evento del calendario) se borró. ✓ pasa · ✗ falla · · falta a mano · – sin comprobar',
    ...(pending.length ? ['', '== ★ Pendientes prioritarios (márcalos a mano) ==', ...pending.flatMap((item) => itemLines(item, run))] : []),
    ...GROUPS.flatMap((g) => {
      const ids = g.ids.filter((id) => !pending.some((item) => item.id === id));
      return ids.length ? ['', `== ${g.title} ==`, ...ids.flatMap((id) => itemLines(itemById(id), run))] : [];
    }),
    ...(run.custom.length
      ? ['', '== Tu guion (APK IA/pruebas/guion.txt) ==', ...run.custom.flatMap((c) => c.lines.map((line, i) => (i === 0 ? `${mark(c.ok)} ${line}` : `    ${line}`)))]
      : []),
  ].join('\n');
}
