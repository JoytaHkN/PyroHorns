// P105 (regla 4 de smo-presupuesto-go): el historial que el Taller envía se corta a un máximo de tokens por turno.
import { readFileSync } from 'node:fs';
import type { WireMsg } from '@/lib/cloud-agent';
import { presupuestoConTope, trimWireHistory, TALLER_TOKENS_POR_DEFECTO } from '@/lib/agent-history';
import { check, done } from './helpers';

check(presupuestoConTope(1_000_000, 0) === 1_000_000 && presupuestoConTope(1_000_000, undefined) === 1_000_000, 'sin tope se queda el presupuesto del proveedor');
check(presupuestoConTope(1_000_000, 1000) === 3200, '1000 tokens ≈ 3200 letras');
check(presupuestoConTope(2000, 32_000) === 2000, 'el tope nunca sube el presupuesto');
check(TALLER_TOKENS_POR_DEFECTO === 32_000, 'por defecto 32 000 tokens');

const turno = (i: number): WireMsg[] => [
  { role: 'user', content: `pregunta ${i} ${'x'.repeat(2000)}` },
  { role: 'assistant', content: `respuesta ${i} ${'y'.repeat(2000)}` },
];
const msgs: WireMsg[] = [];
for (let i = 0; i < 20; i++) msgs.push(...turno(i));
trimWireHistory(msgs, presupuestoConTope(1_000_000, 3000));
const letras = msgs.reduce((n, m) => n + (m.content?.length ?? 0), 0);
check(letras <= 9600, `el historial cabe en el tope (${letras} letras)`);
check(msgs.length >= 2 && msgs[msgs.length - 2]!.content!.startsWith('pregunta 19') && msgs[0]!.role === 'user', 'queda el último turno y empieza por el usuario');

const agente = readFileSync('src/store/agent.ts', 'utf8');
check(agente.includes('maxContextTokens: useSettings.getState().tallerMaxTokens'), 'el Taller pasa su tope al agente de nube');
done();
