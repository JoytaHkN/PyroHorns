import { relocks, useAppLock } from '@/store/app-lock';
import { check, done } from './helpers';

const hour = 3_600_000;
check(useAppLock.getState().after === 'inicio' && !relocks('inicio', 1, hour), 'por defecto, mirar otra app no bloquea');
check(!relocks(5, 1000, 1000 + 4 * 60_000) && relocks(5, 1000, 1000 + 6 * 60_000), 'respeta el plazo elegido');
check(!relocks(1, 0, hour), 'sin haber salido no bloquea');
done();
