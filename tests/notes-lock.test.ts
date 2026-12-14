// Bloqueo de notas: lo puro (formato del PIN, esperas y cuándo volver a pedirlo). El almacén seguro y la huella solo existen en el teléfono.
import { relock, remaining, validPin, waitMs } from '@/lib/notes-lock-rules';
import { check, done } from './helpers';

check(validPin('1234') && validPin('123456') && !validPin('123') && !validPin('1234567') && !validPin('12a4') && !validPin(''), 'PIN de 4 a 6 dígitos');
check(waitMs(0) === 0 && waitMs(2) === 0 && waitMs(3) === 30_000 && waitMs(4) === 60_000 && waitMs(20) === 15 * 60_000, 'esperas crecientes con tope de 15 minutos');
check(remaining(3, 1000, 1000 + 10_000) === 20_000 && remaining(3, 1000, 1000 + 40_000) === 0 && remaining(1, 1000, 1001) === 0, 'tiempo que falta');
check(!relock(0, 100_000) && !relock(90_000, 100_000) && relock(10_000, 100_000), 'se vuelve a pedir si saliste más de 30 s');
done();
