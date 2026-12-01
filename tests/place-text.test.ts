// P55-E: localidad más cercana. Datos inventados.
import { placeSentence } from '@/lib/place-text';
import { check, done } from './helpers';

const near = [
  { name: 'Coyhaique', cc: 'CL', km: 12.4, dir: 'sur' },
  { name: 'Puerto Aysén', cc: 'CL', km: 65.2, dir: 'norte' },
];
const s = placeSentence(near, 3);
check(s.includes('a 12 km de la localidad de Coyhaique (Chile)') && s.includes('Puerto Aysén, 65 km al norte'), 'localidad, distancia y la siguiente');
check(placeSentence([{ name: 'Coyhaique', cc: 'CL', km: 0.4, dir: 'norte' }], 1).includes('Estás en la localidad de Coyhaique'), 'dentro de la localidad');
check(placeSentence([], 1).includes('No encuentro'), 'sin localidades: lo dice');
done();
