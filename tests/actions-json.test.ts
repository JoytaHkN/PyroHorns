// P93: LFM3 escribió la alarma como JSON en un bloque ```json y la app no la puso (y el modelo dijo que sí).
import { extractActions } from '@/lib/assistant/actions';
import { check, done } from './helpers';

const r = extractActions('```json\n[ { "tipo": "alarma", "hora": "09:00", "etiqueta": "Despierta" } ]\n```\nTu alarma está configurada.');
check(r.actions.length === 1 && r.actions[0]!.type === 'alarm' && r.text === 'Tu alarma está configurada.', 'una lista JSON en ```json es una acción');
const two = extractActions('```json\n[{"tipo":"nota","texto":"pan"},{"tipo":"temporizador","minutos":"5"}]\n```');
check(two.actions.map((a) => a.type).join() === 'note,timer', 'varias acciones en una lista');
const code = extractActions('```json\n[1, 2, 3]\n```');
check(code.actions.length === 0 && code.text.includes('[1, 2, 3]'), 'un JSON que no es una acción se queda como código');
done();
