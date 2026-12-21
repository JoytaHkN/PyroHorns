import { searchTotal, totalQuery } from '@/lib/assistant/busqueda-total';
import { check, done } from './helpers';

check(totalQuery('busca en todo la reunión de Ana') === 'reunion de ana', 'busca en todo X');
check(totalQuery('busca presupuesto en todo') === 'presupuesto', 'busca X en todo');
check(totalQuery('dónde anoté sobre el viaje') === 'viaje', 'dónde anoté sobre X');
check(totalQuery('busca en mis notas el viaje') === null, 'en mis notas sigue siendo de notas');
const at = (t: number) => ({ createdAt: t });
const out = searchTotal('viaje', {
  items: [{ id: '1', kind: 'note', text: 'Plan del viaje a Chile', ...at(1) }, { id: '2', kind: 'task', text: 'pagar el viaje', done: true, ...at(2) }],
  events: [{ id: 'e', title: 'Viaje a Santiago', start: Date.UTC(2026, 11, 25), end: Date.UTC(2026, 11, 26), createdAt: 3 }],
  conversations: [{ id: 'c', title: 'Vacaciones', messages: [{ role: 'user', content: 'Quiero organizar un viaje en enero' }] }],
});
check(out.includes('Notas (1)') && out.includes('Tareas (1)') && out.includes('Agenda (1)') && out.includes('Conversaciones (1)'), 'agrupa por origen');
check(searchTotal('zzz', { items: [], events: [], conversations: [] }).startsWith('No encontré'), 'sin resultados lo dice');
done();
