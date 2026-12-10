/**
 * Salud: lo que el reloj Huawei deja en la base que exporta Gadgetbridge (app libre aparte; aquí solo se leen los datos del
 * usuario, no se usa su código). Tablas `HUAWEI_*`: los pasos y el pulso van en segundos; el sueño, en milisegundos.
 */
import type { SqlDb } from '@/db/sql';

export interface Sleep {
  /** Minutos. */
  deep: number;
  light: number;
  rem: number;
  awake: number;
  score: number | null;
}

export interface HealthDay {
  /** `2026-12-10`, hora local. */
  date: string;
  steps: number;
  meters: number;
  heart: { avg: number; min: number; max: number } | null;
  resting: number | null;
  spo: number | null;
  sleep: Sleep | null;
}

interface ActivityRow { day: string; steps: number; meters: number; hr: number | null; lo: number | null; hi: number | null; rest: number | null; spo: number | null }
interface StageRow { day: string; stage: number; minutes: number }

const PULSE = 'CASE WHEN HEART_RATE BETWEEN 30 AND 230 THEN HEART_RATE END';
/** Lo dormido desde las 18:00 cuenta para el día en que se despierta. */
const NIGHT = (seconds: string) => `date(${seconds} + 21600, 'unixepoch', 'localtime')`;

const emptyDay = (date: string): HealthDay => ({ date, steps: 0, meters: 0, heart: null, resting: null, spo: null, sleep: null });
const emptySleep = (): Sleep => ({ deep: 0, light: 0, rem: 0, awake: 0, score: null });

/** Los días desde `since` (segundos), del más reciente al más antiguo. */
export async function readHealth(db: Pick<SqlDb, 'all'>, since: number): Promise<HealthDay[]> {
  const tables = new Set((await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((t) => t.name));
  if (!tables.has('HUAWEI_ACTIVITY_SAMPLE')) throw new Error('Ese archivo no trae datos de un reloj Huawei.');
  const days = new Map<string, HealthDay>();
  const day = (date: string) => days.get(date) ?? days.set(date, emptyDay(date)).get(date)!;

  const activity = await db.all<ActivityRow>(
    `SELECT date(TIMESTAMP, 'unixepoch', 'localtime') AS day, SUM(MAX(STEPS, 0)) AS steps, SUM(MAX(DISTANCE, 0)) AS meters,
      AVG(${PULSE}) AS hr, MIN(${PULSE}) AS lo, MAX(${PULSE}) AS hi,
      MIN(CASE WHEN RESTING_HEART_RATE BETWEEN 30 AND 230 THEN RESTING_HEART_RATE END) AS rest,
      AVG(CASE WHEN SPO BETWEEN 50 AND 100 THEN SPO END) AS spo
     FROM HUAWEI_ACTIVITY_SAMPLE WHERE TIMESTAMP >= ? GROUP BY day`,
    [since],
  );
  for (const r of activity) {
    Object.assign(day(r.day), {
      steps: r.steps,
      meters: r.meters,
      heart: r.hr == null ? null : { avg: Math.round(r.hr), min: r.lo!, max: r.hi! },
      resting: r.rest,
      spo: r.spo == null ? null : Math.round(r.spo),
    });
  }

  // Una fila por minuto de sueño: 1 ligero, 2 REM, 3 profundo, 4 despierto, 5 siesta.
  const stages = tables.has('HUAWEI_SLEEP_STAGE_SAMPLE')
    ? await db.all<StageRow>(`SELECT ${NIGHT('TIMESTAMP / 1000')} AS day, STAGE AS stage, COUNT(*) AS minutes FROM HUAWEI_SLEEP_STAGE_SAMPLE WHERE TIMESTAMP >= ? GROUP BY day, stage`, [since * 1000])
    : [];
  for (const r of stages) {
    const phase = ({ 1: 'light', 2: 'rem', 3: 'deep', 4: 'awake', 5: 'light' } as const)[r.stage as 1];
    if (phase) (day(r.day).sleep ??= emptySleep())[phase] += r.minutes;
  }
  // Los relojes sin TruSleep solo anotan tramos de sueño ligero (6) y profundo (7) en la actividad.
  const detailed = new Set(stages.map((r) => r.day));
  const basic = await db.all<StageRow>(
    `SELECT ${NIGHT('TIMESTAMP')} AS day, RAW_KIND AS stage, SUM(OTHER_TIMESTAMP - TIMESTAMP) / 60 AS minutes
     FROM HUAWEI_ACTIVITY_SAMPLE WHERE RAW_KIND IN (6, 7) AND OTHER_TIMESTAMP > TIMESTAMP AND TIMESTAMP >= ? GROUP BY day, stage`,
    [since],
  );
  for (const r of basic) if (!detailed.has(r.day)) (day(r.day).sleep ??= emptySleep())[r.stage === 7 ? 'deep' : 'light'] += r.minutes;

  if (tables.has('HUAWEI_SLEEP_STATS_SAMPLE')) {
    const scores = await db.all<{ day: string; score: number }>(
      "SELECT date(WAKEUP_TIME / 1000, 'unixepoch', 'localtime') AS day, MAX(SLEEP_SCORE) AS score FROM HUAWEI_SLEEP_STATS_SAMPLE WHERE TIMESTAMP >= ? AND SLEEP_SCORE > 0 GROUP BY day",
      [since * 1000],
    );
    for (const r of scores) {
      const sleep = days.get(r.day)?.sleep;
      if (sleep) sleep.score = r.score;
    }
  }
  // Un día con solo filas vacías (-1) no se muestra.
  return [...days.values()].filter((d) => d.steps || d.heart || d.sleep).sort((a, b) => b.date.localeCompare(a.date));
}

export const asleep = (s: Sleep): number => s.deep + s.light + s.rem;
export const hours = (minutes: number): string => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

/** El export entre los archivos de la carpeta: el más nuevo que se llame como Gadgetbridge o, si no, una base `.db`. */
export function pickExport<T extends { name: string; modified: number }>(files: T[]): T | null {
  const named = files.filter((f) => /gadgetbridge/i.test(f.name) && !/\.(zip|-journal|-wal|-shm)$|-(journal|wal|shm)$/i.test(f.name));
  const candidates = named.length ? named : files.filter((f) => /\.(db|sqlite)$/i.test(f.name));
  return candidates.sort((a, b) => b.modified - a.modified)[0] ?? null;
}
