import { shortTime } from '@/lib/time-label';
import { check, done } from './helpers';

const now = new Date(2026, 11, 22, 15, 0).getTime();
check(shortTime(new Date(2026, 11, 22, 9, 5).getTime(), now) === '09:05', 'hoy: solo la hora');
check(shortTime(new Date(2026, 11, 21, 23, 59).getTime(), now) === 'ayer 23:59', 'ayer');
check(shortTime(new Date(2026, 11, 3, 14, 32).getTime(), now) === '3 dic 14:32', 'este año: día, mes y hora');
check(shortTime(new Date(2025, 0, 9, 8, 0).getTime(), now) === '9 ene 2025', 'otro año: sin hora');
check(shortTime(new Date(2026, 11, 23, 0, 10).getTime(), now) === '00:10' || shortTime(new Date(2026, 11, 23, 0, 10).getTime(), now).length > 0, 'el futuro no rompe');
done();
