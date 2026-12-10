import { asleep, hours, pickExport, readHealth } from '@/lib/health';
import { check, done, nodeDb } from './helpers';

const db = nodeDb();
const at = (text: string) => Math.floor(new Date(text).getTime() / 1000);
let failed = '';
await readHealth(db, 0).catch((e: Error) => (failed = e.message));
check(failed.includes('Huawei'), 'un archivo sin tablas del reloj se rechaza');

await db.exec(`CREATE TABLE HUAWEI_ACTIVITY_SAMPLE (TIMESTAMP INTEGER, OTHER_TIMESTAMP INTEGER, RAW_KIND INTEGER, STEPS INTEGER, DISTANCE INTEGER, SPO INTEGER, HEART_RATE INTEGER, RESTING_HEART_RATE INTEGER);
CREATE TABLE HUAWEI_SLEEP_STAGE_SAMPLE (TIMESTAMP INTEGER, STAGE INTEGER);
CREATE TABLE HUAWEI_SLEEP_STATS_SAMPLE (TIMESTAMP INTEGER, WAKEUP_TIME INTEGER, SLEEP_SCORE INTEGER);`);
const row = (t: number, o: number, kind: number, steps: number, meters: number, spo: number, hr: number, rest: number) =>
  db.run('INSERT INTO HUAWEI_ACTIVITY_SAMPLE VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [t, o, kind, steps, meters, spo, hr, rest]);
const noon = at('2026-12-10T12:00:00');
// Como lo guarda Gadgetbridge: una fila con los datos y otra de cierre con -1.
await row(noon, noon + 60, -1, 100, 70, 97, 80, 60);
await row(noon + 60, noon, -1, -1, -1, -1, -1, -1);
await row(noon + 120, noon + 180, -1, 50, 30, -1, 100, -1);
// Sueño sin TruSleep, otra noche: de 23:00 a 23:30 (profundo).
await row(at('2026-12-08T23:00:00'), at('2026-12-08T23:30:00'), 7, -1, -1, -1, -1, -1);
// TruSleep: dos minutos antes de medianoche cuentan para el 10.
const night = at('2026-12-09T23:58:00') * 1000;
for (const [i, stage] of [1, 3, 3, 2, 4].entries()) await db.run('INSERT INTO HUAWEI_SLEEP_STAGE_SAMPLE VALUES (?, ?)', [night + i * 60000, stage]);
await db.run('INSERT INTO HUAWEI_SLEEP_STATS_SAMPLE VALUES (?, ?, ?)', [night, at('2026-12-10T07:00:00') * 1000, 82]);

const days = await readHealth(db, 0);
const [today, other] = days;
check(days.length === 2 && today?.date === '2026-12-10' && other?.date === '2026-12-09', 'un registro por día, el más nuevo primero');
check(today?.steps === 150 && today.meters === 100 && today.heart?.avg === 90 && today.heart.min === 80 && today.heart.max === 100 && today.resting === 60 && today.spo === 97, 'pasos, distancia y pulso sin los -1');
check(today?.sleep?.deep === 2 && today.sleep.light === 1 && today.sleep.rem === 1 && today.sleep.awake === 1 && asleep(today.sleep) === 4 && today.sleep.score === 82, 'fases y puntuación del sueño');
check(other?.sleep?.deep === 30 && other.sleep.score === null, 'sueño de relojes sin TruSleep');
check(hours(45) === '45 min' && hours(432) === '7 h 12 min', 'duración');

const f = (name: string, modified: number) => ({ name, modified });
check(pickExport([f('otra.db', 9), f('Gadgetbridge', 5), f('Gadgetbridge.zip', 8)])?.name === 'Gadgetbridge', 'prefiere el export de Gadgetbridge, no el zip');
check(pickExport([f('a.db', 1), f('b.sqlite', 2), f('foto.jpg', 3)])?.name === 'b.sqlite' && pickExport([f('foto.jpg', 1)]) === null, 'si no, la base más nueva');
done();
