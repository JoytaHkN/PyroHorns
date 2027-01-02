import { check, done } from './helpers';
import { esDeNoche, msHastaCambio } from '@/lib/tema-horario';

const a = (h: number, m = 0) => new Date(2027, 0, 2, h, m, 0, 0);
check(esDeNoche(a(19)) && esDeNoche(a(23, 59)) && esDeNoche(a(0)) && esDeNoche(a(6, 59)), 'de 19:00 a 06:59 es de noche');
check(!esDeNoche(a(7)) && !esDeNoche(a(12)) && !esDeNoche(a(18, 59)), 'de 07:00 a 18:59 es de día');
check(msHastaCambio(a(18, 0)) === 60 * 60 * 1000, 'a las 18:00 faltan 1 h para el anochecer');
check(msHastaCambio(a(22, 0)) === 9 * 60 * 60 * 1000, 'a las 22:00 faltan 9 h para el amanecer');
check(msHastaCambio(a(7, 0)) === 12 * 60 * 60 * 1000, 'a las 07:00 faltan 12 h para el anochecer');
done();
