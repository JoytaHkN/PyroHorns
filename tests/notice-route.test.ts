// Adónde lleva tocar un aviso: solo rutas que la app conoce (un aviso podría venir manipulado por otra app).
import { chatRoute, parseRoute } from '@/lib/notice-route';
import { check, done } from './helpers';

check(parseRoute(chatRoute('abc'))?.screen === 'chat' && parseRoute('{"screen":"transmitir"}')?.screen === 'transmitir', 'las rutas de siempre siguen');
check(parseRoute('/finanzas')?.screen === 'finanzas', 'aviso de Finanzas');
const n = parseRoute('/note?id=1734-ab_c');
check(n?.screen === 'nota' && n.id === '1734-ab_c', 'aviso de una nota con recordatorio');
const m = parseRoute('/materia-drive?auto=1');
check(m?.screen === 'materia' && m.auto && parseRoute('/materia-drive')?.screen === 'materia', 'aviso de la materia de Drive');
check(parseRoute('/note')?.screen === 'nota-nueva' && parseRoute('/note?lista=1')?.screen === 'nota-nueva' && parseRoute('/agenda')?.screen === 'notas', 'widget de notas: nota nueva, lista nueva y la lista de notas');
check(parseRoute('/ajustes') === null && parseRoute('/note?id=../../x') === null && parseRoute('/note?id=') === null && parseRoute('/finanzas?x=1') === null && parseRoute('javascript:alert(1)') === null && parseRoute('') === null, 'lo desconocido o raro se ignora');
done();
