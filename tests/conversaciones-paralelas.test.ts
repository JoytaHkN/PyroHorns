import { MAX_SLOTS, PARALLEL, freeSlot, grantAccess, projectOf, saveInto, slotKey, slotOf, slotsOf } from '@/lib/taller-conversaciones';
import type { AgentItem } from '@/lib/agent-chat';
import { check, done } from './helpers';

const user = (id: string, text: string): AgentItem => ({ kind: 'user', id, text });
let n = 0;
const mk = () => `c${++n}`;

// Claves: la conversación 1 conserva la ruta (nada de lo ya guardado cambia).
check(slotKey('/p', 1) === '/p' && slotKey('/p', 2) === '/p::c2' && slotKey('/p', 3) === '/p::c3', 'claves por conversación');
check(projectOf('/p::c3') === '/p' && projectOf('/p') === '/p' && slotOf('/p::c2') === 2 && slotOf('/p') === 1, 'proyecto y número desde la clave');
check(slotKey('/p', 9) === '/p::c3', 'nunca pasa de MAX_SLOTS');

// Huecos: siempre está la 1; máximo 3.
check(slotsOf([], '/p').join() === '1', 'sin chats abiertos solo está la 1');
check(slotsOf(['/p::c3', '/q::c2', '/p'], '/p').join() === '1,3', 'solo cuenta las del proyecto');
check(freeSlot([1]) === 2 && freeSlot([1, 2]) === 3 && freeSlot([1, 2, 3]) === 0 && MAX_SLOTS === 3, 'el tope es 3');
check(freeSlot([1, 3]) === 2, 'reutiliza el hueco que dejó una cerrada');

// Solo una conversación edita a la vez (decisión 1.c).
check(grantAccess([], '/p', 'edits') === 'edits', 'sola, edita');
check(grantAccess([['/p', 'edits']], '/p::c2', 'edits') === 'plan', 'si otra del proyecto edita, queda en Solo plan');
check(grantAccess([['/p', 'full']], '/p::c2', 'ask') === 'plan', 'también con «Preguntar» o «Acceso total»');
check(grantAccess([['/p', 'plan']], '/p::c2', 'edits') === 'edits', 'las que solo planean no bloquean');
check(grantAccess([['/q', 'edits']], '/p', 'edits') === 'edits', 'otro proyecto no cuenta');
check(grantAccess([['/p', 'edits']], '/p::c2', 'plan') === 'plan', 'pedir Solo plan siempre se respeta');
check(grantAccess([['/p', 'edits']], '/p', 'full') === 'full', 'una conversación no se bloquea a sí misma');

// Cada conversación en vivo guarda en la suya, aunque compartan proyecto.
const a = saveInto([], {}, '/p', 'claude', [user('1', 'uno')], {}, 1, mk, '/p');
const b = saveInto(a.list, a.active, '/p', 'claude', [user('1', 'dos')], {}, 2, mk, '/p::c2');
check(b.list.length === 2 && b.list.every((c) => c.path === '/p'), 'dos conversaciones del mismo proyecto');
check(b.active['/p'] !== b.active['/p::c2'], 'cada clave tiene la suya activa');
const c = saveInto(b.list, b.active, '/p', 'claude', [user('1', 'dos'), user('2', 'más')], {}, 3, mk, '/p::c2');
check(c.list.length === 2 && c.list.find((x) => x.id === b.active['/p::c2'])!.items.length === 2, 'guardar la 2 no toca la 1');
check(PARALLEL === false, 'las conversaciones en paralelo están apagadas');
done();
