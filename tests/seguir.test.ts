// P097 (piloto Inicio): «Seguir donde te quedaste».
import { haceCuanto, retomar } from '@/lib/seguir';
import { check, done } from './helpers';

const ahora = 1_000_000_000_000;
const conv = (id: string, updatedAt: number, title = 'Tema', messages = [{ role: 'user', content: 'Hola' }, { role: 'assistant', content: 'Respuesta **larga**' }]) => ({ id, title, updatedAt, messages });

check(haceCuanto(ahora - 30_000, ahora) === 'ahora mismo', 'menos de un minuto');
check(haceCuanto(ahora - 5 * 60_000, ahora) === 'hace 5 min', 'minutos');
check(haceCuanto(ahora - 2 * 3_600_000, ahora) === 'hace 2 h', 'horas');
check(haceCuanto(ahora - 30 * 3_600_000, ahora) === 'ayer', 'ayer');
check(haceCuanto(ahora - 72 * 3_600_000, ahora) === 'hace 3 días', 'días');
check(retomar([conv('a', 1), conv('b', 5), conv('c', 9, 'Vacía', [{ role: 'user', content: 'x' }])], [], ahora)?.id === 'b', 'la más reciente que ya tiene respuesta');
check(retomar([conv('a', 1)], ['a'], ahora) === null, 'una archivada no se ofrece');
check(retomar([], [], ahora) === null, 'sin conversaciones no hay tarjeta');
const r = retomar([conv('a', ahora - 7_200_000, 'Nueva conversación')], [], ahora);
check(r?.titulo === 'Hola' && r.extracto === 'Respuesta larga' && r.hace === 'hace 2 h', 'título de respaldo y extracto sin marcas');
done();
