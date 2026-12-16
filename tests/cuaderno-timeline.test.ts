import { parseTimeline } from '@/lib/cuaderno-timeline';
import { check, done } from './helpers';

const withDates = parseTimeline('1950: Se funda la organización\n1965: Primer gran cambio\n1998: Llega a su forma actual');
check(withDates.length === 3, 'tres hechos con fecha');
check(withDates[0]!.when === '1950' && withDates[0]!.text === 'Se funda la organización', 'separa la fecha del texto');

const withSteps = parseTimeline('Paso 1: Mezclar los ingredientes\nPaso 2: Hornear 20 minutos');
check(withSteps.length === 2 && withSteps[1]!.when.toLowerCase().includes('paso 2'), 'reconoce «Paso N:»');

const numbered = parseTimeline('1. Primero se calienta\n2. Después se enfría');
check(numbered.length === 2 && numbered[0]!.when === 'Paso 1', 'numerado simple se vuelve «Paso N»');

const continued = parseTimeline('1920: Empieza todo\neso se nota mucho después');
check(continued.length === 1 && continued[0]!.text.includes('Empieza todo') && continued[0]!.text.includes('nota mucho'), 'texto sin fecha se pega al hecho anterior');

check(parseTimeline('solo una frase cualquiera').length === 0, 'sin ningún formato reconocible, no inventa hechos');

done();
