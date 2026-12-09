import { previous, remember, type Visit } from '@/lib/back-history';
import { check, done } from './helpers';

let h: Visit[] = remember([], null, 'a');
h = remember(h, 'a', 'b');
check(h.length === 2 && remember(h, 'b', 'b') === h, 'se anota de dónde se viene');
const first = previous(h, 'b', () => true)!;
check(first.to === 'a' && previous(first.rest, 'a', () => true)!.to === null, 'vuelve paso a paso');
check(previous(h, 'b', (id) => id !== 'a')!.to === null, 'salta las borradas');
check(previous([], 'b', () => true) === null && previous(['b'], 'b', () => true) === null, 'sin anterior no hay adónde ir');
done();
