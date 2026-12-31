// P071 (parte 2): el catastro de la modalidad (qué modelo usa cada función, y el resumen que ve «Uso»).
import type { AgentModelEntry } from '@/lib/local-agents';
import { FUNCION_A_ACTIVIDAD, modeloGoDeFuncion } from '@/lib/smo/reparto';
import { resumenCatastro, NOMBRE_FUNCION } from '@/lib/catastro-vista';
import type { ClaseModelo, UsoCatastro } from '@/store/catastro';
import { check, done } from './helpers';

const pago = (modelId: string, name: string): AgentModelEntry => ({ id: `opencode-local:opencode-go/${modelId}`, name, providerId: 'opencode-go', modelId, technical: `opencode-go/${modelId}`, costIn: 1, costOut: 3 });
const gratis = (modelId: string, name: string, extra: Partial<AgentModelEntry> = {}): AgentModelEntry => ({ id: `opencode-local:opencode/${modelId}`, name, providerId: 'opencode', modelId, technical: `opencode/${modelId}`, costIn: 0, costOut: 0, ...extra });

const models: AgentModelEntry[] = [
  pago('subq-savant-1.5', 'SubQ Savant 1.5'),
  pago('gpt-6-luna', 'GPT-6 Luna'),
  pago('deepseek-v4-pro', 'DeepSeek V4 Pro'),
  pago('hy4-flash', 'Hy4 Flash'),
  pago('kimi-k3.1-pro', 'Kimi K3.1 Pro'),
  gratis('nemotron-3.5-super-vl-free', 'Nemotron Super VL Free', { vision: true }),
  gratis('crux-alpha-free', 'Crux-Alpha Free', { thinking: true }),
];

// Cada función mapea a una actividad y resuelve a un modelo de pago de Go.
check(FUNCION_A_ACTIVIDAD.estudio === 'arquitectura' && FUNCION_A_ACTIVIDAD['ubicar-foto'] === 'vision', 'estudio→arquitectura, ubicar-foto→visión');
check((modeloGoDeFuncion(models, 'estudio') ?? '') === 'opencode-local:opencode-go/deepseek-v4-pro', 'estudio usa el modelo de pago de arquitectura');
check((modeloGoDeFuncion(models, 'ubicar-foto') ?? '') === 'opencode-local:opencode-go/gpt-6-luna', 'ubicar-foto usa el modelo de pago de visión');
check((modeloGoDeFuncion(models, 'resumen-doc') ?? '') === 'opencode-local:opencode-go/subq-savant-1.5', 'resumen-doc usa el de contexto enorme');
check((modeloGoDeFuncion(models, 'titulo') ?? '') === 'opencode-local:opencode-go/hy4-flash', 'titulo usa el barato y rápido');
check(modeloGoDeFuncion([], 'estudio') === null, 'sin modelos no devuelve nada (quien llama usa el suyo)');

// Sin modelos de pago, cae al gratis equivalente (la función sigue funcionando).
const soloGratis = models.filter((m) => m.providerId === 'opencode');
check((modeloGoDeFuncion(soloGratis, 'ubicar-foto') ?? '').startsWith('opencode-local:opencode/'), 'sin plan, ubicar-foto cae al gratis con visión');

// Resumen del catastro para «Uso».
const E = (clase: ClaseModelo, modelId: string, u: Partial<UsoCatastro>): UsoCatastro & { clase: ClaseModelo; modelId: string } => ({ usos: 0, letrasIn: 0, letrasOut: 0, usd: 0, reintentos: 0, ...u, clase, modelId });
const registro = {
  estudio: {
    'go|opencode-local:opencode-go/deepseek-v4-pro': E('go', 'opencode-local:opencode-go/deepseek-v4-pro', { usos: 3, usd: 0.12 }),
    'claude|claude-code:plan': E('claude', 'claude-code:plan', { usos: 1, usd: 0.4 }),
  },
  'ubicar-foto': {
    'go|opencode-local:opencode-go/gpt-6-luna': E('go', 'opencode-local:opencode-go/gpt-6-luna', { usos: 2, usd: 0 }),
  },
};
const r = resumenCatastro(registro);
check(r.totalUsos === 6, 'suma todos los usos');
check(Math.abs(r.totalUsd - 0.52) < 1e-9, 'suma los US$ informados');
check(r.filas[0]!.funcion === 'estudio' && r.filas[0]!.usos === 4, 'la función más usada va primero, con sus usos sumados');
check(r.filas[0]!.modelos.length === 2, 'estudio lista sus dos modelos');
check(r.porClase.find((c) => c.clase === 'go')!.usos === 5 && r.porClase.find((c) => c.clase === 'claude')!.usos === 1, 'desglose por clase (Go 5, Claude 1)');
check(NOMBRE_FUNCION.estudio === 'Cuadernos y Estudio', 'nombre bonito de la función');
check(resumenCatastro({}).filas.length === 0, 'catastro vacío: sin filas');

done();
