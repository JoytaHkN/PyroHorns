import { isNearBottom } from '@/lib/scroll-follow';
import { check, done } from './helpers';

check(isNearBottom(920, 600, 1520) && isNearBottom(860, 600, 1520), 'abajo (o casi): se sigue el texto');
check(!isNearBottom(400, 600, 1520) && !isNearBottom(0, 600, 1520), 'subiste a leer: no se mueve');
check(isNearBottom(0, 600, 300), 'conversación corta: siempre abajo');
done();
