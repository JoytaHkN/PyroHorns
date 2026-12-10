import { BIG_DOWNLOAD, meteredDecision } from '@/lib/metered';
import { castRoute, chatRoute, parseRoute, tallerRoute } from '@/lib/notice-route';
import { check, done } from './helpers';

check(meteredDecision('ask', false, 2e9) === 'go' && meteredDecision('wifi', true, BIG_DOWNLOAD - 1) === 'go', 'con wifi o poco peso, sin preguntar');
check(meteredDecision('ask', true, 2e9) === 'ask' && meteredDecision('wifi', true, 2e9) === 'wait' && meteredDecision('always', true, 2e9) === 'go', 'según lo elegido');
check(parseRoute(chatRoute('c1'))?.screen === 'chat' && parseRoute(tallerRoute('/w/p'))?.screen === 'taller', 'ida y vuelta');
check(parseRoute(castRoute)?.screen === 'transmitir', 'el aviso de transmitir vuelve a su pantalla');
check(parseRoute('') === null && parseRoute('{"screen":"otra"}') === null && parseRoute('{"screen":"chat","id":3}') === null, 'lo demás no abre nada');
done();
