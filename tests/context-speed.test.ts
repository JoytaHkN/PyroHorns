// Velocidad en conversaciones largas: el principio del historial debe quedarse quieto para que el motor reutilice lo leído.
import { buildContext, estimateTokens } from '@/lib/context';
import type { Message } from '@/types/chat';
import { check, done } from './helpers';

const msg = (i: number, role: 'user' | 'assistant', chars: number): Message => ({ id: `${i}`, role, content: `${i} ${'x'.repeat(chars)}`, createdAt: i, status: 'done' });
const history: Message[] = [];
let previous: string[] = [];
let turns = 0;
let moved = 0;
let reread = 0;
for (let i = 0; i < 80; i++) {
  history.push(msg(i * 2, 'user', 200));
  const out = buildContext(history, { contextTokens: 8192 });
  const kept = out.map((m) => m.content);
  // Releído: todo lo que va desde la primera diferencia con lo que el motor ya tenía.
  let same = 0;
  while (same < previous.length && previous[same] === kept[same]) same++;
  if (previous.length && same === 0) moved++;
  reread += kept.slice(same).reduce((n, t) => n + estimateTokens(t), 0);
  turns++;
  check(out[0]!.role === 'user' && out.at(-1)!.content === history.at(-1)!.content && out.reduce((n, m) => n + estimateTokens(m.content), 0) <= 6144, `turno ${i}: cabe, empieza por una pregunta y termina en la última`);
  history.push(msg(i * 2 + 1, 'assistant', 900));
  previous = [...kept, history.at(-1)!.content];
}
console.log(`80 turnos: el principio se movió ${moved} veces; releído ${Math.round(reread / turns)} tokens por turno`);
check(moved <= 12 && reread / turns < 800, 'se relee solo de vez en cuando');
done();
