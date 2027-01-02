import { check, done } from './helpers';
import { cuando } from '@/lib/fecha-amigable';

const ahora = new Date(2027, 0, 2, 12, 0);
check(cuando(new Date(2027, 0, 2, 18, 5).getTime(), ahora) === 'hoy, 18:05', 'hoy');
check(cuando(new Date(2027, 0, 3, 10, 0).getTime(), ahora) === 'mañana, 10:00', 'mañana');
check(cuando(new Date(2027, 0, 9, 9, 30).getTime(), ahora) === 'sáb 9 ene, 09:30', 'otro día del año');
check(cuando(new Date(2028, 2, 1, 8, 0).getTime(), ahora) === 'mié 1 mar 2028, 08:00', 'otro año');
done();
