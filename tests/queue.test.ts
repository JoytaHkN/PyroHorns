import { docsInScope, type Doc } from '@/lib/documents';
import { dueNext, useQueue } from '@/store/queue';
import { check, done } from './helpers';

const q = useQueue.getState();
const a = q.add('c1', { text: 'uno' });
q.add('c1', { text: 'dos' });
q.add('c1', { text: 'tres', web: true });
check(useQueue.getState().update('c1', a, 'uno editado') && !useQueue.getState().update('c1', 'no-existe', 'x'), 'editar una en espera, y no una que ya salió');
const armed = { current: false };
check(dueNext('c1', true, armed) === null, 'con el chat ocupado no sale nada');
const first = dueNext('c1', false, armed);
check(first?.text === 'uno editado' && dueNext('c1', false, armed) === null, 'sale una sola hasta que el chat se ponga a trabajar');
check(dueNext('c1', true, armed) === null && dueNext('c1', false, armed)?.text === 'dos', 'al volver a quedar libre sale la siguiente, en orden');
useQueue.getState().pause('c1', true);
check(dueNext('c1', true, armed) === null && dueNext('c1', false, armed) === null, 'en pausa (tras Detener) no sale hasta reanudar');
useQueue.getState().pause('c1', false);
check(dueNext('c1', false, armed)?.web === true && dueNext('c2', false, { current: false }) === null, 'conserva sus opciones y cada chat tiene su lista');

const docs = [
  { id: '1', name: 'a', active: true, chunks: 1, createdAt: 0, library: 'Redes' },
  { id: '2', name: 'b', active: true, chunks: 1, createdAt: 0, library: 'Leyes' },
  { id: '3', name: 'c', active: false, chunks: 1, createdAt: 0, library: 'Redes' },
  { id: '4', name: 'd', active: true, chunks: 1, createdAt: 0 },
] as Doc[];
check(docsInScope(docs, null).length === 3 && docsInScope(docs, ['Redes']).map((d) => d.id).join() === '1' && docsInScope(docs, ['Redes', '']).length === 2 && docsInScope(docs, []).length === 0, 'delimitar la búsqueda a bibliotecas (individual, varias o todas)');
// P093: no hay tope de instrucciones en espera (el problema era el espacio en pantalla, no la cantidad).
for (let i = 0; i < 60; i++) useQueue.getState().add('prueba-sin-tope', { text: `idea ${i}` });
check((useQueue.getState().items['prueba-sin-tope'] ?? []).length === 60, 'caben 60 instrucciones en espera, sin tope');
check(useQueue.getState().next('prueba-sin-tope')?.text === 'idea 0', 'salen en el orden en que se escribieron');
done();
