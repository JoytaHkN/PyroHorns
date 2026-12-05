// P96 (A2): la app aprende formas de decir. Frases inventadas.
import { likeness, orderLog, pairToLearn, recall, suggestions, weeklyReport } from '@/lib/learning';
import type { Conversation, LearnedPhrase, Message } from '@/types/chat';
import { check, done } from './helpers';

const t0 = 1_000_000;
const user = (content: string, at: number): Message => ({ id: `u${at}`, role: 'user', content, createdAt: at });
const ai = (at: number, status?: 'done' | 'undone' | 'error'): Message => ({
  id: `a${at}`,
  role: 'assistant',
  content: '',
  createdAt: at + 1,
  status: 'done',
  ...(status ? { toolCalls: [{ id: 'c', name: 'call', args: '{}', status }] } : {}),
});

const msgs = [user('Jama, Pao', t0), ai(t0), user('llama a Pao', t0 + 10_000), ai(t0 + 10_000, 'done')];
const pair = pairToLearn(msgs, 2);
check(pair?.heard === 'Jama, Pao' && pair.meant === 'llama a Pao', 'falló y enseguida se dijo de otra forma que funcionó: se aprende');
check(pairToLearn([user('Jama, Pao', t0), ai(t0), user('llama a Pao', t0 + 90_000), ai(t0 + 90_000, 'done')], 2) === null, 'mucho después: no');
check(pairToLearn([user('qué hora es en Tokio', t0), ai(t0), user('llama a Pao', t0 + 5000), ai(t0 + 5000, 'done')], 2) === null, 'una pregunta sin relación: no');
check(pairToLearn([user('Jama, Pao', t0), ai(t0), user('llama a Pao', t0 + 5000), ai(t0 + 5000, 'undone')], 2) === null, 'si la buena se deshizo: no');

const learned: LearnedPhrase[] = [{ id: '1', heard: 'Jama, Pao', meant: 'llama a Pao', confirmed: false, uses: 0, createdAt: t0 }];
check(recall('jama pao', learned)?.id === '1' && recall('jama, Pao.', learned)?.id === '1', 'lo mismo otra vez: se recuerda');
check(recall('llama a mamá', learned) === null, 'algo distinto: no');
check(likeness('pon una alarma a las siete', 'pon una alarma a las siete') === 1 && likeness('', 'x') === 0, 'parecido');

const conv = { id: 'c', title: '', createdAt: t0, updatedAt: t0, agent: { mode: 'general', deep: false, modelId: 'x' }, messages: msgs } as unknown as Conversation;
const log = orderLog([conv]);
check(log.map((e) => e.outcome).join() === 'fallo,ok', 'diario: la orden no entendida y repetida cuenta como fallo; la buena, como acierto');
const rep = weeklyReport([conv], t0 + 20_000);
check(rep.now.orders === 2 && rep.now.okPct === 50 && rep.now.failed === 1 && rep.before.orders === 0, 'informe semanal: órdenes y aciertos a la primera');
const slow = { now: { ...rep.now, tokPerSec: 4, ttftS: 14 }, before: rep.before };
const sug = suggestions(slow, { deep: true, manualModel: true, unconfirmed: 1 }).map((x) => x.id).join();
check(sug === 'autoModel,deepOff,review', 'sugerencias: modelo lento, Profundo con espera larga y formas sin confirmar');
done();
