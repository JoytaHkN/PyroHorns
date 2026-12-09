import { applyFeed, feedUrl, hash, occurrences, parseIcs, parseIcsDate, toAgenda, toIcs } from '@/lib/ics';
import { check, done } from './helpers';

const ics = [
  'BEGIN:VCALENDAR', 'VERSION:2.0',
  'BEGIN:VEVENT', 'UID:abc-1', 'DTSTART:20261209T140000Z', 'DTEND:20261209T153000Z', 'SUMMARY:Examen de Redes\\, bimestre 5', 'LOCATION:Sala 3', 'DESCRIPTION:Llevar\\ncédula', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:abc-2', 'DTSTART;VALUE=DATE:20261224', 'SUMMARY:Navidad', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:abc-3', 'DTSTART;TZID=America/Santiago:20261210T090000', 'DURATION:PT45M', 'SUMMARY:Clase con', ' tinuación', 'RRULE:FREQ=WEEKLY;COUNT=3', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:Sin fecha', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');
const events = parseIcs(ics);
check(events.length === 3 && events[0]!.title === 'Examen de Redes, bimestre 5' && events[0]!.start === Date.UTC(2026, 11, 9, 14) && events[0]!.end - events[0]!.start === 5_400_000, 'lee título, fechas UTC y duración');
check(events[0]!.notes === 'Lugar: Sala 3\nLlevar\ncédula', 'lugar y descripción pasan a las notas');
check(events[1]!.allDay && events[1]!.end - events[1]!.start === 86_400_000, 'día completo: dura un día');
check(events[2]!.title === 'Clase continuación' && events[2]!.end - events[2]!.start === 45 * 60_000, 'une líneas partidas y lee DURATION');
const now = new Date(2026, 11, 1).getTime();
const agenda = toAgenda(events, 'feed1', now);
check(agenda.length === 5 && new Set(agenda.map((a) => a.id)).size === 5 && agenda.filter((a) => a.title.startsWith('Clase')).length === 3, 'repite 3 veces la clase semanal con identificadores distintos');
check(JSON.stringify(toAgenda(events, 'feed1', now).map((a) => a.id)) === JSON.stringify(agenda.map((a) => a.id)) && toAgenda(events, 'feed2', now)[0]!.id !== agenda[0]!.id, 'importar dos veces da los mismos ids; otro calendario, otros');
const back = parseIcs(toIcs(agenda.slice(0, 2), now));
check(back.length === 2 && back[0]!.title === agenda[0]!.title && back[0]!.start === agenda[0]!.start && back[1]!.allDay === true, 'lo que exporta se vuelve a leer igual');
check(occurrences(new Date(2026, 0, 31).getTime(), { freq: 'DAILY', interval: 2, count: 3 }, 0, Infinity).length === 3 && occurrences(now, { freq: 'YEARLY', interval: 1 }, now, now + 3 * 365 * 86_400_000).length >= 3, 'repeticiones diarias y anuales');
check(parseIcsDate('20261209', {})!.allDay && parseIcsDate('xx') === null && hash('a') === hash('a') && hash('a') !== hash('b'), 'fechas y hash');
check(feedUrl('webcal://calendar.google.com/x.ics') === 'https://calendar.google.com/x.ics' && feedUrl('http://x') === null && feedUrl('hola') === null, 'solo enlaces https');
const url = 'https://x.test/a.ics';
const first = toAgenda(events, url, now);
const next = toAgenda(events.slice(0, 2).map((e, i) => (i === 0 ? { ...e, title: 'Examen movido' } : e)), url, now);
const diff = applyFeed(first, next, url);
check(diff.save.length === 1 && diff.save[0]!.title === 'Examen movido' && diff.drop.length === 3, 'al actualizar: guarda lo cambiado y quita lo que ya no está');
check(applyFeed(first, first, url).save.length === 0 && applyFeed([{ ...first[0]!, id: 'otro' }], [], url).drop.length === 0, 'sin cambios no toca nada; no borra eventos de otro origen');
done();
