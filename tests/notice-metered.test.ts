import { castRoute, chatRoute, parseRoute, tallerRoute } from '@/lib/notice-route';
import { check, done } from './helpers';

check(parseRoute(chatRoute('c1'))?.screen === 'chat' && parseRoute(tallerRoute('/w/p'))?.screen === 'taller', 'ida y vuelta');
check(parseRoute(castRoute)?.screen === 'transmitir', 'el aviso de transmitir vuelve a su pantalla');
check(parseRoute('') === null && parseRoute('{"screen":"otra"}') === null && parseRoute('{"screen":"chat","id":3}') === null, 'lo demás no abre nada');
done();
