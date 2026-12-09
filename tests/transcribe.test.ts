import { duration, joinChunks } from '@/lib/transcribe';
import { check, done } from './helpers';

check(joinChunks(['  Hola  mundo ', '', '[Música]', 'Sigue [ruido] aquí']) === 'Hola mundo\nSigue aquí', 'tramos unidos, sin vacíos ni marcas');
check(duration(42.4) === '42 s' && duration(125) === '2 min 5 s', 'duración legible');
done();
