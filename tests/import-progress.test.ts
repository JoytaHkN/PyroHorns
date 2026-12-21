import { convertWeight, overall, percent } from '@/lib/import-progress';
import { check, done } from './helpers';

check(overall('convert', 0, true) === 0 && overall('convert', 1, true) === convertWeight(true), 'la primera etapa llega hasta su peso');
check(overall('index', 0, true) === convertWeight(true) && overall('index', 1, true) === 1, 'la segunda etapa termina en 100 %');
check(overall('index', 0, false) === convertWeight(false) && convertWeight(false) < convertWeight(true), 'con solo documentos casi todo es indexar');
check(overall('index', 2, true) === 1 && overall('convert', -1, true) === 0, 'se queda entre 0 y 1');
let last = -1;
let grows = true;
for (let i = 0; i <= 10; i++) { const v = overall('convert', i / 10, true); if (v < last) grows = false; last = v; }
for (let i = 0; i <= 10; i++) { const v = overall('index', i / 10, true); if (v < last) grows = false; last = v; }
check(grows, 'la barra nunca retrocede de una etapa a la otra');
check(percent(0.456) === '46 %' && percent(null) === '' && percent(2) === '100 %', 'porcentaje legible');
done();
