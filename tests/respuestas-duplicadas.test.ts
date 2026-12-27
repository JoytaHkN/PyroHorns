// Limpieza de las respuestas duplicadas que dejó el fallo de OpenCode: burbujas del Taller y mensajes del chat normal.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { check, done } from './helpers';
import type { AgentItem } from '@/lib/agent-chat';
import { cleanConversations, cleanMessages, cleanTallerList, dedupeItems, migrateConvs, undouble } from '@/lib/respuestas-duplicadas';
import type { TallerConv } from '@/lib/taller-conversaciones';
import type { Conversation, Message } from '@/types/chat';
import { useConvs } from '@/store/taller-conversaciones';

const A = 'Voy a revisar el archivo de configuración antes de tocar nada.';
const B = 'Listo: cambié el puerto y volví a ejecutar las pruebas, todas en verde.';

// === Taller: burbujas seguidas con el mismo texto ===
const bot = (id: string, text: string): AgentItem => ({ kind: 'text', id, text });
const think = (id: string, text: string): AgentItem => ({ kind: 'thinking', id, text });
const user = (id: string, text: string): AgentItem => ({ kind: 'user', id, text });
const tool = (id: string): AgentItem => ({ kind: 'tool', id, name: 'bash', detail: 'ls', status: 'done' });

const dup = [user('u1', 'Arregla el puerto'), bot('a1', A), bot('a2', A), tool('t1'), bot('a3', B), bot('a4', B)];
const clean = dedupeItems(dup);
check(clean.map((x) => x.id).join() === 'u1,a1,t1,a3', 'se queda la primera burbuja de cada par repetido');
check(dedupeItems(clean) === clean, 'sin repetidas devuelve la misma lista (y limpiar dos veces no cambia nada)');
check(dedupeItems([bot('a1', A), bot('a2', `${A}\n`)]).length === 1, 'un salto de línea al final no la hace distinta');
check(dedupeItems([bot('a1', A), tool('t'), bot('a2', A)]).length === 3, 'con una herramienta en medio no se toca');
check(dedupeItems([bot('a1', A), user('u', 'sigue'), bot('a2', A)]).length === 3, 'con un mensaje del usuario en medio no se toca');
check(dedupeItems([bot('a1', A), bot('a2', `${A} Y algo más.`)]).length === 2, 'si la segunda dice algo más, se conservan las dos');
check(dedupeItems([bot('a1', 'Hecho.'), bot('a2', 'Hecho.')]).length === 2, 'lo muy corto puede repetirse a propósito');
check(dedupeItems([think('r1', 'Pienso en cómo ordenar los pasos'), think('r2', 'Pienso en cómo ordenar los pasos')]).length === 1, 'el razonamiento repetido también');
check(dedupeItems([bot('a1', A), think('r1', A)]).length === 2, 'un texto y un razonamiento iguales no se confunden');
check(dedupeItems([]).length === 0, 'lista vacía');

// === Chat normal: la respuesta quedó como el texto dos veces seguidas ===
check(undouble(`${A}${A}`) === A, 'XX → X');
check(undouble(`${A}\n${A}\n`) === `${A}\n`, 'las dos copias con el mismo salto final: queda una, con su salto');
check(undouble(`${A}\n${A}`) === `${A}\n`, 'la segunda copia sin el salto final (el servidor lo recorta): queda la primera, con su salto');
check(undouble(`${A}\n\n${A}`) === `${A}\n\n`, 'lo mismo con una línea en blanco');
// Varias partes: el agente habló, usó una herramienta y volvió a hablar.
check(undouble(`${A}${A}${B}${B}`) === `${A}${B}`, 'P1P1P2P2 → P1P2');
check(undouble(`${A}\n${A}${B}${B}`) === `${A}\n${B}`, 'varias partes, con la primera terminada en salto de línea');
check(undouble(`${A}\n\n${A}\n\n${B}${B}`) === `${A}\n\n${B}`, 'varias partes con líneas en blanco entre ellas');
// Lo que NO se debe tocar.
check(undouble(A) === null && undouble(`${A}${B}`) === null && undouble(`${A}\n\n${B}`) === null, 'un texto normal no se toca');
check(undouble(`${A}${A}${A}`) === null, 'tres veces seguidas no es la falla');
check(undouble(`${A}${A}${B}`) === null, 'si solo una parte está repetida y la otra no, no se toca nada');
check(undouble(`${A} Y además ${A}`) === null, 'el mismo texto con algo en medio no se toca');
check(undouble('Listo.Listo.') === 'Listo.', 'una respuesta corta repetida (6 caracteres o más) se arregla');
check(undouble('Hola.Hola.') === null && undouble('Sí.Sí.') === null, 'lo muy corto no se toca');
check(undouble('='.repeat(26)) === null && undouble('1234567890'.repeat(2)) === null, 'rayas y números repetidos no son una respuesta duplicada');
check(undouble('') === null && undouble('   ') === null, 'vacío');
check(undouble('x'.repeat(150_000)) === null, 'un texto enorme no se revisa');
// Una parte que tiene dentro una frase repetida: la búsqueda no se confunde.
const inner = `Haz esto dos veces: ${B}${B} y termina.`;
check(undouble(`${inner}${inner}`) === inner, 'una frase repetida dentro de la parte no confunde la búsqueda');
// Un modelo atascado repitiendo una frase: no debe colgar el arranque.
const loop = 'Voy a revisar el arc'.repeat(4000) + 'fin';
const t0 = Date.now();
check(undouble(loop) === null && Date.now() - t0 < 2000, 'un texto muy repetitivo se descarta pronto, sin colgarse');

// === Mensajes: solo los de los modelos locales de OpenCode ===
const msg = (id: string, role: 'user' | 'assistant', content: string, extra: Partial<Message> = {}): Message => ({ id, role, content, createdAt: 1, status: 'done', ...extra });
const oc = 'opencode-local:opencode/big-pickle';
const usage = { promptTokens: 1, completionTokens: 2, ttftMs: 3, tokPerSec: 4 };
const m1 = msg('m1', 'assistant', `${A}${A}`, { modelId: oc, usage });
const m2 = msg('m2', 'assistant', `${A}${A}`, { modelId: 'gemini-2.5-flash' });
const m3 = msg('m3', 'user', `${A}${A}`);
const m4 = msg('m4', 'assistant', `${A}${A}`);
const m5 = msg('m5', 'assistant', `${A}${A}`, { modelId: oc, status: 'streaming' });
const m6 = msg('m6', 'assistant', `${A}${A}`, { modelId: oc, status: 'interrupted' });
const m7 = msg('m7', 'assistant', B, { modelId: oc });
const r = cleanMessages([m1, m2, m3, m4, m5, m6, m7]);
check(r.fixed.map((m) => m.id).join() === 'm1,m6', 'solo se arreglan las de OpenCode que ya terminaron (o quedaron interrumpidas)');
check(r.messages[0]!.content === A && r.messages[0]!.usage === usage && r.messages[0]!.createdAt === 1, 'el resto del mensaje queda igual');
check(r.messages[1] === m2 && r.messages[2] === m3 && r.messages[3] === m4 && r.messages[4] === m5 && r.messages[6] === m7, 'las demás son las mismas de antes');
const same = [m2, m7];
check(cleanMessages(same).messages === same && cleanMessages(same).fixed.length === 0, 'sin nada que arreglar devuelve la misma lista');

const conv = (id: string, messages: Message[]): Conversation => ({
  id, title: id, projectId: null, createdAt: 1, updatedAt: 5, agent: {} as Conversation['agent'], messages,
});
const c1 = conv('c1', [m1, m7]);
const c2 = conv('c2', [m2, m7]);
const all = cleanConversations([c1, c2]);
check(all.fixed.length === 1 && all.conversations[0]!.messages[0]!.content === A && all.conversations[0]!.updatedAt === 5, 'el historial: se arregla el mensaje y la fecha de la conversación no cambia');
check(all.conversations[1] === c2, 'la conversación sin repetidas es la misma');
const none = [c2];
check(cleanConversations(none).conversations === none, 'sin cambios devuelve la misma lista de conversaciones');

// === Conversaciones guardadas del Taller (migración de la versión 1 a la 2) ===
const tc = (id: string, items: AgentItem[]): TallerConv => ({ id, path: '/p', title: id, agent: 'opencode', createdAt: 1, updatedAt: 2, items, sessionIds: {}, archived: false });
const list = [tc('x', dup), tc('y', clean)];
const cleaned = cleanTallerList(list);
check(cleaned[0]!.items.length === 4 && cleaned[1] === list[1] && cleaned[0]!.updatedAt === 2, 'la lista guardada se limpia sin tocar fechas ni otras conversaciones');
check(cleanTallerList(cleaned) === cleaned, 'limpiar de nuevo no cambia nada');
const mig = migrateConvs({ list, active: { '/p': 'x' } }, 1) as { list: TallerConv[]; active: Record<string, string> };
check(mig.list[0]!.items.length === 4 && mig.active['/p'] === 'x', 'migrar desde la versión 1 conserva lo demás (la conversación activa)');
check((migrateConvs({ list }, 2) as { list: TallerConv[] }).list[0]!.items.length === dup.length, 'la versión 2 ya viene limpia: no se toca');
check(migrateConvs(null, 1) === null && migrateConvs({ list: 'x' }, 1) !== undefined, 'lo que no tiene la forma esperada vuelve igual, sin fallar');
const odd = { list: [null, { id: 'z', items: 'no es lista' }, tc('x', dup)] };
const oddOut = (migrateConvs(odd, 1) as { list: unknown[] }).list;
check(oddOut.length === 3 && oddOut[0] === null && (oddOut[2] as TallerConv).items.length === 4, 'entradas raras no hacen fallar la migración ni se pierden');
const broken = { list: [tc('q', [bot('a1', A), null as unknown as AgentItem])] };
check(migrateConvs(broken, 1) === broken, 'un elemento roto no tira la migración: se devuelve lo guardado');

// El almacén de verdad: una copia guardada con la versión 1 sale limpia al abrirla, y la conversación abierta sigue activa.
await AsyncStorage.setItem('pyrohorns-taller-conversaciones', JSON.stringify({ state: { list, active: { '/p': 'x' } }, version: 1 }));
await useConvs.persist.rehydrate();
const s = useConvs.getState();
check(s.list.length === 2 && s.list[0]!.items.length === 4 && s.list[1]!.items.length === 4 && s.active['/p'] === 'x', 'el almacén abre limpia una copia de la versión 1');

done();
