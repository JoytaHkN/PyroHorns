import type { AgentItem } from '@/lib/agent-chat';
import { withAttachments } from '@/lib/attachments';
import { MAX_ITEMS, MAX_OUTPUT, canResume, conversationText, detach, filterConvs, lastLine, ofProject, openVerdict, readOnlyVerdict, removeConv, saveInto, titleOf, trimItems, type TallerConv } from '@/lib/taller-conversaciones';
import { useConvs } from '@/store/taller-conversaciones';
import { check, done } from './helpers';

const user = (id: string, text: string): AgentItem => ({ kind: 'user', id, text });
const bot = (id: string, text: string): AgentItem => ({ kind: 'text', id, text });
let n = 0;
const mk = () => `c${++n}`;

// Sin mensajes del usuario no se crea nada.
const empty = saveInto([], {}, '/p', 'claude', [], {}, 1, mk);
check(empty.list.length === 0, 'sin mensajes no se crea conversación');

// Primera vez: se crea y queda activa; el título es el primer mensaje.
const a = saveInto([], {}, '/p', 'claude', [user('1', '  Arregla\n el login  '), bot('2', 'Listo')], { claude: 's1' }, 10, mk);
check(a.list.length === 1 && a.active['/p'] === a.list[0]!.id, 'se crea y queda activa');
check(a.list[0]!.title === 'Arregla el login', 'título del primer mensaje en una línea');

// Guardar de nuevo actualiza la misma, conserva el agente de origen y fusiona ids.
const b = saveInto(a.list, a.active, '/p', 'codex', [user('1', 'x'), bot('2', 'y'), bot('3', 'z')], { codex: 't9' }, 20, mk);
check(b.list.length === 1 && b.list[0]!.items.length === 3 && b.list[0]!.updatedAt === 20, 'actualiza la misma conversación');
check(b.list[0]!.agent === 'claude' && b.list[0]!.sessionIds.claude === 's1' && b.list[0]!.sessionIds.codex === 't9', 'recuerda su agente y fusiona ids');

// Nueva conversación: la anterior sigue en la lista; la siguiente guarda otra.
const active2 = detach(b.active, '/p');
check(!('/p' in active2) && b.list.length === 1, 'detach no borra nada');
const c = saveInto(b.list, active2, '/p', 'opencode', [user('1', 'otra cosa')], {}, 30, mk);
check(c.list.length === 2 && c.list.some((x) => x.title === 'Arregla el login'), 'la anterior se conserva');
check(ofProject(c.list, '/p', false)[0]!.title === 'otra cosa', 'la más reciente primero');
check(ofProject(c.list, '/q', false).length === 0, 'separadas por proyecto');

// Recorte de salidas largas, pendientes y tamaño.
const big: AgentItem = { kind: 'tool', id: 't', name: 'Bash', detail: 'ls', status: 'running', output: 'x'.repeat(MAX_OUTPUT + 500), requestId: 'r', input: { a: 1 } };
const [t] = trimItems([big]) as Extract<AgentItem, { kind: 'tool' }>[];
check(t!.output!.length < MAX_OUTPUT + 40 && t!.output!.endsWith('(recortado)'), 'recorta salidas largas');
check(t!.status === 'done' && !('input' in t!) && !('requestId' in t!), 'lo pendiente se cierra y no guarda entradas');
check((trimItems([{ ...big, status: 'ask' }])[0] as { status: string }).status === 'denied', 'un permiso pendiente queda denegado');
const many = Array.from({ length: MAX_ITEMS + 50 }, (_, i) => bot(String(i), 'a'));
check(trimItems(many).length === MAX_ITEMS, 'limita el número de elementos');

// Búsqueda, última línea, título largo.
check(filterConvs(c.list, 'LOGÍN').length === 1 && filterConvs(c.list, 'login').length === 1 && filterConvs(c.list, 'inexistente').length === 0, 'busca sin importar mayúsculas ni tildes');
check(filterConvs(c.list, 'z').length === 2, 'con menos de 2 letras devuelve todo');
check(lastLine([user('1', 'hola'), bot('2', 'adiós ')]) === 'adiós', 'última línea');
check(titleOf([user('1', 'a'.repeat(200))]).length === 60, 'título recortado');

// Retomar: según el agente.
const conv = (over: Partial<TallerConv>): TallerConv => ({ ...a.list[0]!, ...over });
check(canResume(conv({ agent: 'cloud', sessionIds: {} })), 'Nube siempre se puede retomar');
check(canResume(conv({ agent: 'local', sessionIds: {} })), 'el Agente local siempre se puede retomar');
check(canResume(conv({ agent: 'claude', sessionIds: { claude: 's' } })), 'con id se retoma');
check(!canResume(conv({ agent: 'opencode', sessionIds: { claude: 's' } })), 'sin el id de su agente, solo lectura');

// Eliminar solo lo elegido.
const r = removeConv(c.list, c.list[0]!.id);
check(r.length === 1 && r[0]!.id !== c.list[0]!.id, 'elimina solo la elegida');

// Almacén: guardar antes de limpiar, archivar a mano, eliminar solo con remove.
const store = useConvs.getState();
check(store.save('/p', 'claude', [user('1', 'hola')], { claude: 's1' }), 'save devuelve verdadero si guardó');
const id1 = useConvs.getState().active['/p']!;
store.detach('/p');
check(useConvs.getState().list.length === 1 && !('/p' in useConvs.getState().active), 'nueva conversación: se conserva y queda sin activa');
check(useConvs.getState().list[0]!.archived === false, 'detach no la marca archivada ni la borra');
useConvs.getState().archive(id1, true);
check(ofProject(useConvs.getState().list, '/p', true).length === 1 && ofProject(useConvs.getState().list, '/p', false).length === 0, 'archivar la mueve de filtro');
useConvs.getState().rename(id1, '  Nuevo   nombre ');
check(useConvs.getState().list[0]!.title === 'Nuevo nombre', 'renombrar limpia espacios');
useConvs.getState().rename(id1, '   ');
check(useConvs.getState().list[0]!.title === 'Nuevo nombre', 'un título vacío no se aplica');
check(store.save('/p', 'claude', [], {}), 'sin mensajes no es un fallo');
useConvs.getState().remove(id1);
check(useConvs.getState().list.length === 0, 'remove elimina solo la elegida');
// Tocar la conversación que ya está abierta no cambia nada: se vuelve al chat aunque el agente esté trabajando (captura del 2026-12-27: «El agente está trabajando: detenlo primero»).
check(openVerdict({ id: 'a', activeId: 'a', busy: true, openInOtherChat: false }) === 'already-open', 'la conversación ya abierta se abre aunque el agente trabaje');
check(openVerdict({ id: 'a', activeId: 'a', busy: false, openInOtherChat: false }) === 'already-open', 'la ya abierta, con el agente quieto');
check(openVerdict({ id: 'b', activeId: 'a', busy: true, openInOtherChat: false }) === 'busy', 'cambiar a otra con el agente trabajando: detenlo primero');
check(openVerdict({ id: 'b', activeId: undefined, busy: true, openInOtherChat: false }) === 'busy', 'sin conversación activa y el agente trabajando: tampoco');
check(openVerdict({ id: 'b', activeId: 'a', busy: false, openInOtherChat: true }) === 'open-elsewhere', 'abierta en otro chat: no se duplica');
check(openVerdict({ id: 'b', activeId: 'a', busy: false, openInOtherChat: false }) === 'open', 'cambiar a otra con el agente quieto');

// Leer sin abrirla (pedido del 2026-12-27: «ver y copiar texto desde las demás conversaciones aun cuando se esté trabajando en otra sesión»).
check(readOnlyVerdict('busy') && readOnlyVerdict('open-elsewhere'), 'con el agente trabajando o abierta en otro chat se ofrece leerla');
check(!readOnlyVerdict('open') && !readOnlyVerdict('already-open'), 'abrible o ya abierta: no es solo lectura');

// El texto que se copia: lo dicho por el usuario y las respuestas, en orden; sin razonamiento ni herramientas; adjuntos por nombre.
const who = { user: 'Tú', agent: 'Codex' };
const sent = withAttachments('Mira esto', ['17-captura.png'], [{ name: '17-captura.png', text: 'Error 404 al cargar' }]);
const copied = conversationText(
  [
    user('1', 'Hola'),
    { kind: 'thinking', id: 't', text: 'razonamiento interno' },
    { kind: 'tool', id: 'x', name: 'Bash', detail: 'ls -la', status: 'done', output: 'salida larga' },
    bot('2', '  Respuesta uno \n'),
    { kind: 'note', id: 'n', text: 'Sigue Codex' },
    user('3', sent),
    bot('4', 'Veo el error'),
  ],
  who,
);
check(copied === 'Tú:\nHola\n\nCodex:\nRespuesta uno\n\n(Sigue Codex)\n\nTú:\nMira esto\nAdjuntos: captura.png\n\nCodex:\nVeo el error', 'texto copiable: orden, adjuntos por nombre y nada más');
check(!/Error 404|razonamiento|ls -la|salida larga/.test(copied), 'no arrastra el texto leído de la imagen, el razonamiento ni las herramientas');
check(conversationText([], who) === '' && conversationText([bot('1', '   ')], who) === '', 'sin nada que copiar devuelve vacío');
check(conversationText([user('1', withAttachments('', ['5-a.png']))], who) === 'Tú:\nMira lo que adjunto.\nAdjuntos: a.png', 'solo adjuntos: conserva el texto por defecto y el nombre');
done();
