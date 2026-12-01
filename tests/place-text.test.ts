// P55-E: localidad más cercana. Datos inventados.
import { placeAnswer, placeSentence } from '@/lib/place-text';
import { asksWhereAmI } from '@/lib/place-ask';
import { check, done } from './helpers';

const near = [
  { name: 'Coyhaique', cc: 'CL', km: 12.4, dir: 'sur' },
  { name: 'Puerto Aysén', cc: 'CL', km: 65.2, dir: 'norte' },
];
const s = placeSentence(near, 3);
check(s.includes('a 12 km de la localidad de Coyhaique (Chile)') && s.includes('Puerto Aysén, 65 km al norte'), 'localidad, distancia y la siguiente');
check(placeSentence([{ name: 'Coyhaique', cc: 'CL', km: 0.4, dir: 'norte' }], 1).includes('Estás en la localidad de Coyhaique'), 'dentro de la localidad');
check(placeSentence([], 1).includes('no se conoce ninguna localidad'), 'sin localidades: lo dice');
const answer = placeAnswer(near, 3);
check(answer.startsWith('Estás a 12 km') && !/No inventes|Solo para esta respuesta|dilo/.test(answer), 'la respuesta no lleva instrucciones para el modelo');
check(placeAnswer(near, 45).includes('hace 45 minutos'), 'avisa si la posición es antigua');
check(['¿Dónde estoy?', 'oye, dime dónde me encuentro ahora', '¿En qué ciudad estoy?'].every(asksWhereAmI), 'preguntas directas');
check(!['¿qué hay cerca de donde estoy?', 'dónde queda Linux', 'no sé dónde estoy fallando en este código'].some(asksWhereAmI), 'otras preguntas van al modelo');
done();
