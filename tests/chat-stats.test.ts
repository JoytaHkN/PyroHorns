import { asMarkdown, chatStats, turnsLeft } from '@/lib/chat-stats';
import { settleStatus } from '@/db/repo';
import type { Conversation, Message } from '@/types/chat';
import { check, done } from './helpers';

const msg = (over: Partial<Message>): Message => ({ id: 'x', role: 'assistant', content: 'hola', createdAt: 10, ...over });
const conv = { title: 'Prueba', messages: [msg({ role: 'user', content: 'qué tal' }), msg({ modelId: 'a', usage: { promptTokens: 1, completionTokens: 2, ttftMs: 1, tokPerSec: 10 } }), msg({ modelId: 'a' }), msg({ modelId: 'b', content: '', createdAt: 1 })] } as unknown as Conversation;
const s = chatStats([conv]);
check(s.answers === 3 && s.speed === 10 && s.byModel[0]![0] === 'a' && s.byModel[0]![1] === 2, 'respuestas, velocidad y modelos');
check(chatStats([conv], 5).answers === 2, 'desde una fecha');
check(asMarkdown(conv) === '# Prueba\n\n**Yo:**\nqué tal\n\n**PyroHorns:**\nhola\n\n**PyroHorns:**\nhola', 'como texto, sin vacíos');
check(turnsLeft(1000, 4096, 4) === 4 && turnsLeft(0, 4096, 4) === null && turnsLeft(5000, 4096, 6) === 0, 'cuánto queda');
check(settleStatus(msg({ status: 'streaming' })).status === 'interrupted' && settleStatus(msg({ status: 'done' })).status === 'done', 'una respuesta a medias se marca interrumpida');
done();
