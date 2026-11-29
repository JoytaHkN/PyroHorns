// P41: el servicio en primer plano vive mientras quede algún trabajo.
import { keepWorking, setWorkService } from '@/lib/background';
import { check, done } from './helpers';

const log: string[] = [];
setWorkService({ start: (label) => log.push(`start:${label}`), stop: () => log.push('stop') });
const a = keepWorking('a');
const b = keepWorking('b');
b();
check(log.join() === 'start:a,start:b,start:a', 'al terminar uno vuelve al aviso del que sigue');
b();
check(log.length === 3, 'terminar dos veces no cuenta');
a();
check(log.at(-1) === 'stop', 'sin trabajos, se detiene');
setWorkService({ start: () => { throw new Error('en segundo plano'); }, stop: () => {} });
keepWorking('c')();
check(true, 'un fallo del servicio no rompe el trabajo');
done();
