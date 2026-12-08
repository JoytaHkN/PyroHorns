import { mathToText } from '@/components/math-text';
import { check, done } from './helpers';

const is = (a: string, b: string) => check(mathToText(a) === b, `${a} → ${mathToText(a)}`);
is('La energía es $E=mc^2$.', 'La energía es E=mc².');
is('$$\\frac{a+b}{2}$$', '(a+b)/2');
is('Área: \\(\\pi r^{2}\\)', 'Área: π r²');
is('$\\sqrt{x} \\leq 10$ y H$_2$O', '√x ≤ 10 y H₂O');
is('Cuesta entre $5.000 y $10.000', 'Cuesta entre $5.000 y $10.000');
is('Usa `echo $HOME_x$` en la consola', 'Usa `echo $HOME_x$` en la consola');
done();
