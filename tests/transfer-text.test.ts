import { percent, progressText } from '@/lib/transfer-text';
import { check, done } from './helpers';

check(percent(50, 200) === 25 && percent(5, 0) === null && percent(300, 200) === 100, 'porcentaje acotado');
check(progressText(95e6, 190e6) === '50 % · 95 de 190 MB' && progressText(1.2e6, 0) === '1.2 MB', 'texto con megas');
check(progressText(2.3e6, 2.294433e6).startsWith('100 %'), 'nunca pasa de 100');
done();
