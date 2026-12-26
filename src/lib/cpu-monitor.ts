/**
 * Consumo de CPU para Diagnóstico. El módulo nativo da contadores acumulados (ms de CPU) de la app, de cada hilo suyo y de sus
 * procesos aparte (el Linux de la terminal, la VPN); restando dos muestras sale cuánto se gastó entre ellas, también en segundo
 * plano. Las cifras van en núcleos ocupados de media: 1 = un núcleo entero todo el intervalo.
 */
import { thermalLabel } from './bench';

type Row = [id: number, name: string, ms: number];

export interface CpuRaw {
  /** Reloj desde el arranque del teléfono (ms, cuenta también el tiempo dormido). */
  at: number;
  cores: number;
  /** CPU del proceso de la app (ms). */
  app: number;
  /** CPU de los procesos aparte, vivos y ya terminados (ms). */
  others: number;
  threads: Row[];
  procs: Row[];
}

export function parseCpu(raw: string | null): CpuRaw | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    const rows = (v: unknown): Row[] =>
      Array.isArray(v) ? v.filter((r): r is Row => Array.isArray(r) && typeof r[0] === 'number' && typeof r[1] === 'string' && typeof r[2] === 'number') : [];
    if (typeof d.at !== 'number' || typeof d.app !== 'number' || d.app < 0) return null;
    return { at: d.at, cores: Number(d.cores) || 1, app: d.app, others: Number(d.others) || 0, threads: rows(d.threads), procs: rows(d.procs) };
  } catch {
    return null;
  }
}

/** Un intervalo entre dos muestras. */
export interface CpuEntry {
  /** Hora (Date.now) al terminar el intervalo. */
  end: number;
  ms: number;
  /** La app estuvo en segundo plano todo el intervalo. */
  bg: boolean;
  /** Núcleos del teléfono. */
  cores: number;
  /** Núcleos de media: la app y sus procesos aparte. */
  app: number;
  others: number;
  /** Los que más gastaron (núcleos de media), sumados por nombre. */
  threads: [string, number][];
  procs: [string, number][];
  /** Estado térmico de Android al terminar (0 normal … 6) y temperatura de la batería (°C); -1 si no se sabe. */
  thermal: number;
  tempC: number;
}

/** Los que más gastaron en el intervalo, sumados por nombre (los hilos de un mismo grupo se llaman igual). Uno nuevo cuenta entero. */
function top(prev: Row[], cur: Row[], ms: number, n = 3): [string, number][] {
  const before = new Map(prev.map(([id, , t]) => [id, t]));
  const byName = new Map<string, number>();
  for (const [id, name, t] of cur) {
    const spent = t - (before.get(id) ?? 0);
    if (spent > 0) byName.set(name, (byName.get(name) ?? 0) + spent);
  }
  return [...byName]
    .map(([name, spent]): [string, number] => [name, spent / ms])
    .filter(([, c]) => c >= 0.01)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

/** El intervalo entre dos muestras; null si es demasiado corto para que la media diga algo. */
export function cpuEntry(prev: CpuRaw, cur: CpuRaw, info: { end: number; bg: boolean; thermal: number; tempC: number }): CpuEntry | null {
  const ms = cur.at - prev.at;
  if (ms < 1000) return null;
  return {
    end: info.end,
    ms,
    bg: info.bg,
    cores: cur.cores,
    app: Math.max(0, cur.app - prev.app) / ms,
    // Un proceso que termina antes de que su padre lo recoja puede restar un momento: nunca por debajo de 0.
    others: Math.max(0, cur.others - prev.others) / ms,
    threads: top(prev.threads, cur.threads, ms),
    procs: top(prev.procs, cur.procs, ms),
    thermal: info.thermal,
    tempC: info.tempC,
  };
}

const num = (x: number) => x.toFixed(2).replace('.', ',');
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const span = (ms: number): string =>
  ms < 90_000 ? `${Math.round(ms / 1000)} s` : ms < 90 * 60_000 ? `${Math.round(ms / 60_000)} min` : `${(ms / 3_600_000).toFixed(1).replace('.', ',')} h`;
const names = (xs: [string, number][]) => xs.map(([name, c]) => `${name} ${num(c)}`).join(' · ');
const list = (xs: [string, number][]) => (xs.length ? ` (${names(xs)})` : '');

/** «14:05 · 1 min en uso · app 0,40 (mqt_js 0,20) · aparte 1,10 (python3.11 1,05) · térmico ligero · batería 38,5 °C». */
export function cpuLine(e: CpuEntry): string {
  return [
    `${clock(e.end)} · ${span(e.ms)} ${e.bg ? 'en segundo plano' : 'en uso'}`,
    `app ${num(e.app)}${list(e.threads)}`,
    e.others >= 0.01 || e.procs.length ? `aparte ${num(e.others)}${list(e.procs)}` : '',
    `térmico ${thermalLabel(e.thermal)}`,
    e.tempC >= 0 ? `batería ${e.tempC.toFixed(1).replace('.', ',')} °C` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Media ponderada por la duración de cada intervalo. */
function mean(xs: CpuEntry[], pick: (e: CpuEntry) => number): number {
  const ms = xs.reduce((s, e) => s + e.ms, 0);
  return ms ? xs.reduce((s, e) => s + pick(e) * e.ms, 0) / ms : 0;
}

/** Lo que más gastó en todos los intervalos (núcleos de media sobre el tiempo total). */
function heaviest(xs: CpuEntry[], pick: (e: CpuEntry) => [string, number][]): [string, number][] {
  const ms = xs.reduce((s, e) => s + e.ms, 0);
  const by = new Map<string, number>();
  for (const e of xs) for (const [name, c] of pick(e)) by.set(name, (by.get(name) ?? 0) + c * e.ms);
  return [...by].map(([name, t]): [string, number] => [name, t / ms]).sort((a, b) => b[1] - a[1]).slice(0, 3);
}

/** En segundo plano y sin trabajos, la app debería quedar cerca de 0; desde aquí se avisa. */
export const BG_BUSY = 0.2;

/** Resumen de los intervalos guardados: en uso y en segundo plano, lo que más gastó y el momento más caliente. */
export function cpuSummary(entries: CpuEntry[]): string[] {
  if (!entries.length) return ['Aún sin medidas: la primera llega al minuto de abrir la app.'];
  const lines: string[] = [`Núcleos ocupados de media (1 = un núcleo entero; este teléfono tiene ${entries[entries.length - 1]!.cores}).`];
  for (const [label, xs] of [
    ['En uso', entries.filter((e) => !e.bg)],
    ['En segundo plano', entries.filter((e) => e.bg)],
  ] as const) {
    if (!xs.length) continue;
    const ms = xs.reduce((s, e) => s + e.ms, 0);
    lines.push(`${label} (${span(ms)}): app ${num(mean(xs, (e) => e.app))} de media, máximo ${num(Math.max(...xs.map((e) => e.app)))} · aparte ${num(mean(xs, (e) => e.others))}`);
  }
  const threads = heaviest(entries, (e) => e.threads);
  const procs = heaviest(entries, (e) => e.procs);
  if (threads.length) lines.push(`Hilos de la app que más gastaron: ${names(threads)}`);
  if (procs.length) lines.push(`Procesos aparte que más gastaron: ${names(procs)}`);
  const hot = entries.reduce((a, b) => (b.thermal > a.thermal || (b.thermal === a.thermal && b.tempC > a.tempC) ? b : a));
  lines.push(`Más caliente a las ${clock(hot.end)}: térmico ${thermalLabel(hot.thermal)}${hot.tempC >= 0 ? `, batería ${hot.tempC.toFixed(1).replace('.', ',')} °C` : ''}.`);
  const bg = entries.filter((e) => e.bg);
  if (bg.length && mean(bg, (e) => e.app) >= BG_BUSY) lines.push(`Aviso: en segundo plano la app gastó ${num(mean(bg, (e) => e.app))} núcleos de media; sin trabajos en marcha debería estar cerca de 0.`);
  return lines;
}
