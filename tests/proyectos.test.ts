import { addCard, cardsIn, moveCard, overdue, progress, removeCard, summary, type Board } from '@/lib/proyectos';
import { check, done } from './helpers';

let b: Board = { id: 'b', name: 'Tesis', cards: [] };
check(progress(b) === 0 && summary(b, '2026-12-21') === '0 pendientes · 0 en curso · 0 hechas', 'tablero vacío');
b = addCard(b, { id: '1', title: 'Leer', createdAt: 1 });
b = addCard(b, { id: '2', title: 'Escribir', createdAt: 2, due: '2026-12-01' });
check(cardsIn(b, 'pendiente').length === 2, 'las nuevas van a Pendiente');
b = moveCard(b, '1', 1);
check(cardsIn(b, 'haciendo').map((c) => c.id).join() === '1', 'avanza a Haciendo');
b = moveCard(moveCard(b, '1', 1), '1', 1);
check(cardsIn(b, 'hecho').length === 1, 'en el último extremo no se sale');
check(moveCard(b, '2', -1).cards.find((c) => c.id === '2')?.column === 'pendiente', 'en el primero tampoco');
check(progress(b) === 0.5, 'progreso = hechas / total');
check(overdue(b, '2026-12-21').map((c) => c.id).join() === '2' && overdue(b, '2026-11-01').length === 0, 'vencidas solo si no están hechas y pasó el día');
check(summary(b, '2026-12-21').endsWith('1 vencidas'), 'el resumen cuenta vencidas');
check(removeCard(b, '1').cards.length === 1, 'borra una tarjeta');
done();
