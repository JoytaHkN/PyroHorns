import { DEFAULT_SLIDE_COLORS, slideDuration } from '@/lib/cuaderno-video';
import { check, done } from './helpers';

check(slideDuration({ title: 't', points: [], notes: '' }) === 4, 'sin viñetas, el mínimo son 4 segundos');
check(slideDuration({ title: 't', points: ['a', 'b'], notes: '' }) === 4 + 2 * 1.6, 'suma 1,6 s por viñeta');
check(slideDuration({ title: 't', points: Array(10).fill('x'), notes: '' }) === 12, 'con muchas viñetas no pasa de 12 segundos');

check(DEFAULT_SLIDE_COLORS.length === 4 && DEFAULT_SLIDE_COLORS.every((c) => /^[0-9A-F]{6}$/.test(c)), 'los colores por defecto son hex de 6 dígitos sin «#» (formato que espera ffmpeg)');

done();
