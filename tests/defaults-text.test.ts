// P28-F5: textos de «Apps predeterminadas».
import { replaceWarning, roleStatus } from '@/lib/defaults-text';
import { parseIncoming } from '@/lib/incoming-parse';
import { check, done } from './helpers';

check(replaceWarning('unavailable').includes('anterior al 14') && replaceWarning('unavailable').includes('Compartir'), 'en Android 12 explica la limitación y la salida');
check(replaceWarning('available').includes('Android te pedirá') && replaceWarning('held').includes('ya es la app'), 'avisa según el estado del rol');
check([replaceWarning('held'), replaceWarning('available'), replaceWarning('unavailable')].every((t) => t.includes('No toca las notas que ya tengas')), 'siempre dice qué no se toca');
check(roleStatus('held') !== roleStatus('available') && roleStatus('available') !== roleStatus('unavailable'), 'tres estados distintos');
check(parseIncoming('')?.kind === undefined && parseIncoming('no es json') === null, 'sin nada o con basura: nada');
check(parseIncoming('{"kind":"share","text":"hola"}')?.text === 'hola' && parseIncoming('{"kind":"create","text":""}')?.kind === 'create', 'compartir y crear nota');
check(parseIncoming('{"kind":"otra","text":"x"}') === null && parseIncoming('{"kind":"share"}') === null, 'lo mal formado se ignora');
done();
