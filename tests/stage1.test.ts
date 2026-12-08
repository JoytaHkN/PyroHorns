// Etapa 1 de la v1: instrucciones por modo y resumen de chats largos. Datos inventados.
import { MODES } from '@/data/agents';
import { MODE_PROMPTS, modePrompt } from '@/data/mode-prompts';
import { buildContext, estimateTokens, summaryDue } from '@/lib/context';
import { systemPrompt } from '@/lib/system-prompt';
import type { Message, Summary } from '@/types/chat';
import { check, done } from './helpers';

check(MODES.every((m) => m.id in MODE_PROMPTS) && MODE_PROMPTS.general === '', 'cada modo tiene su instrucción; General no añade nada');
check(MODES.every((m) => estimateTokens(MODE_PROMPTS[m.id]) <= 80), 'instrucciones cortas (velocidad)');
check(systemPrompt('qwen3-1.7b', 'Hoy es lunes.', modePrompt('debug')).includes('busca la causa'), 'la instrucción del modo llega al modelo');
check(modePrompt('code', { code: 'Solo Python.' }) === 'Solo Python.' && modePrompt('code', { code: '' }) === '' && modePrompt('code') === MODE_PROMPTS.code, 'la del usuario manda');

const msg = (i: number, role: 'user' | 'assistant'): Message => ({ id: `${i}`, role, content: `${i} ${'x'.repeat(role === 'user' ? 200 : 900)}`, createdAt: i, status: 'done' });
const history: Message[] = [];
let summaries: Summary[] = [];
let made = 0;
let cutsWithout = 0;
let rereads = 0;
let previous: string[] = [];
for (let i = 0; i < 60; i++) {
  history.push(msg(i * 2, 'user'));
  const out = buildContext(history, { contextTokens: 8192, summaries }).map((m) => m.content);
  if (previous.length && previous[0] !== out[0]) {
    rereads++;
    if (!out[0]!.startsWith('Resumen de lo hablado antes:')) cutsWithout++;
  }
  history.push(msg(i * 2 + 1, 'assistant'));
  previous = out;
  const due = summaryDue(history, { contextTokens: 8192, summaries });
  if (due) {
    made++;
    summaries = [...summaries, { upTo: due.upTo, text: `resumen ${made}` }].slice(-2);
    check(due.prompt.length < 6600, 'lo que se resume está acotado');
  }
}
console.log(`60 turnos: ${made} resúmenes, ${rereads} cambios de principio, ${cutsWithout} sin resumen`);
check(made >= 3 && made <= rereads + 1, 'un resumen por recorte, no uno por turno');
check(cutsWithout === 0 && rereads <= 10, 'al recortar ya hay resumen y el principio cambia una sola vez');
check(summaryDue([msg(0, 'user')], { contextTokens: 8192 }) === null, 'un chat corto no se resume');
done();
