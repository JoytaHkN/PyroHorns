import * as lib from '@/lib/taller-conversaciones';
import { saveInto } from '@/lib/taller-conversaciones';
import { check, done } from './helpers';

// Una sola conversación en vivo por proyecto (decidido el 2026-12-21): ya no existe nada de «en paralelo».
check(!('PARALLEL' in lib) && !('slotKey' in lib) && !('grantAccess' in lib) && !('MAX_SLOTS' in lib), 'el código de conversaciones en paralelo ya no existe');
const user = (id: string, text: string) => ({ kind: 'user' as const, id, text });
let n = 0;
const mk = () => `id${++n}`;
const a = saveInto([], {}, '/p', 'claude', [user('1', 'uno')], {}, 1, mk);
check(a.list.length === 1 && a.active['/p'] === 'id1', 'guarda la conversación del proyecto');
const b = saveInto(a.list, a.active, '/p', 'claude', [user('1', 'uno'), user('2', 'dos')], {}, 2, mk);
check(b.list.length === 1 && b.list[0]!.items.length === 2, 'guardar otra vez actualiza la misma, no crea otra');
done();
