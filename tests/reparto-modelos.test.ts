// P071: reparto de los modelos de OpenCode (plan de pago «Go» y los gratis) por actividad; manual; bajada al gratis sin saldo.
import { readFileSync } from 'node:fs';
import type { AgentModelEntry } from '@/lib/local-agents';
import {
  ACTIVIDADES,
  esGratis,
  esPago,
  FASE_A_ACTIVIDAD,
  MODO_A_ACTIVIDAD,
  modeloDeActividad,
  modeloPagoDeActividad,
  repartir,
} from '@/lib/smo/reparto';
import { limiteUsoGratisOpenCode, refGoTrasLimiteGratis, refPagoGoParaFase, sinSaldoOpenCode } from '@/lib/reparto-run';
import { useLocalAgents } from '@/store/local-agents';
import { check, done } from './helpers';

// Catálogo de ejemplo con modelos de pago (plan Go) y gratis, con los ids que usa la tabla curada aprobada.
const pago = (modelId: string, name: string): AgentModelEntry => ({
  id: `opencode-local:opencode-go/${modelId}`,
  name,
  providerId: 'opencode-go',
  modelId,
  technical: `opencode-go/${modelId}`,
  costIn: 1,
  costOut: 3,
});
const gratis = (modelId: string, name: string): AgentModelEntry => ({
  id: `opencode-local:opencode/${modelId}`,
  name,
  providerId: 'opencode',
  modelId,
  technical: `opencode/${modelId}`,
  costIn: 0,
  costOut: 0,
});

const models: AgentModelEntry[] = [
  pago('deepseek-v4-pro', 'DeepSeek V4 Pro'),
  pago('glm-5.4', 'GLM-5.4'),
  pago('minimax-m4', 'MiniMax M4'),
  pago('kimi-k3.1-pro', 'Kimi K3.1 Pro'),
  pago('deepseek-v4.1-flash', 'DeepSeek V4.1 Flash'),
  pago('gpt-6-luna', 'GPT-6 Luna'),
  pago('subq-savant-1.5', 'SubQ Savant 1.5'),
  pago('hy4-flash', 'Hy4 Flash'),
  { ...gratis('crux-alpha-free', 'Crux-Alpha Free'), thinking: true },
  { ...gratis('nemotron-3.5-super-vl-free', 'Nemotron Super VL Free'), vision: true }, // VL = ve imágenes
  gratis('big-pickle', 'Big Pickle'),
];

check(models.filter(esPago).length === 8, 'reconoce los 8 modelos de pago del plan Go');
check(models.filter(esGratis).length === 3, 'reconoce los 3 modelos gratis');

// «Equilibrado»: la tabla curada aprobada por el usuario (P071).
const eq = repartir(models, 'equilibrado');
const porId = (id: string) => eq.find((a) => a.actividad.id === id)!;
check(porId('arquitectura').pago?.modelId === 'deepseek-v4-pro', 'arquitectura → DeepSeek V4 Pro');
check(porId('desarrollo').pago?.modelId === 'glm-5.4', 'desarrollo → GLM-5.4');
check(porId('refactor').pago?.modelId === 'minimax-m4', 'refactor → MiniMax M4');
check(porId('depuracion').pago?.modelId === 'kimi-k3.1-pro', 'depuración → Kimi K3.1 Pro');
check(porId('investigacion').pago?.modelId === 'deepseek-v4.1-flash', 'investigación → DeepSeek V4.1 Flash');
check(porId('vision').pago?.modelId === 'gpt-6-luna', 'ver fotos → GPT-6 Luna');
check(porId('contexto').pago?.modelId === 'subq-savant-1.5', 'documentos enormes → SubQ Savant 1.5');
check(porId('rapido').pago?.modelId === 'hy4-flash', 'tareas rápidas → Hy4 Flash');
check(eq.every((a) => a.gratis && esGratis(a.gratis)), 'cada actividad tiene un respaldo gratis');
check(modeloPagoDeActividad(models, 'desarrollo')?.modelId === 'glm-5.4', 'el fallback de pago de desarrollo usa el Go equilibrado de la actividad');
check(modeloPagoDeActividad(models.filter(esGratis), 'desarrollo') === null, 'sin modelos Go pagados no hay fallback Go');
useLocalAgents.getState().setOpenCode(models);
check(refPagoGoParaFase('hacer')?.ref.model === 'glm-5.4', 'el Taller resuelve el Go pagado por su fase');

// Cada actividad resuelve a un id del catálogo (de pago) en equilibrado.
check(
  ACTIVIDADES.every((a) => (modeloDeActividad(models, a.id, 'equilibrado', {}, false) ?? '').startsWith('opencode-local:opencode-go/')),
  'equilibrado usa el modelo de pago de cada actividad',
);

// Decisión 3: al preferir gratis (sin saldo), baja al gratis equivalente.
const gArq = modeloDeActividad(models, 'arquitectura', 'equilibrado', {}, true);
check(!!gArq && esGratis(models.find((m) => m.id === gArq)!), 'sin saldo, arquitectura baja a un modelo gratis');

// «Barato» siempre usa el gratis.
check(
  ACTIVIDADES.every((a) => {
    const id = modeloDeActividad(models, a.id, 'barato', {}, false);
    return !!id && esGratis(models.find((m) => m.id === id)!);
  }),
  'barato usa siempre un modelo gratis',
);

// «Capaz» usa de pago.
check((modeloDeActividad(models, 'desarrollo', 'capaz', {}, false) ?? '').includes('opencode-go/'), 'capaz usa un modelo de pago');

// Manual: respeta lo elegido y, sin elección válida, no inventa.
const elegido = 'opencode-local:opencode-go/kimi-k3.1-pro';
check(modeloDeActividad(models, 'desarrollo', 'manual', { desarrollo: elegido }, false) === elegido, 'manual respeta el modelo elegido');
check(modeloDeActividad(models, 'desarrollo', 'manual', { desarrollo: 'opencode-local:no-existe' }, false) === null, 'manual ignora un id que ya no está');
check(modeloDeActividad(models, 'refactor', 'manual', {}, false) === null, 'manual sin elección no inventa modelo');

// Las fases del Método mapean a actividades (decisión 4).
check(FASE_A_ACTIVIDAD.plan === 'arquitectura' && FASE_A_ACTIVIDAD.hacer === 'desarrollo', 'Plan → arquitectura, Hacer → desarrollo');

// Los modos del chat general mapean a actividades (chat general con el mismo reparto, decidido el 2026-12-31).
check(MODO_A_ACTIVIDAD.plan === 'arquitectura' && MODO_A_ACTIVIDAD.code === 'desarrollo' && MODO_A_ACTIVIDAD.debug === 'depuracion', 'modos plan/code/debug → su actividad');
check((modeloDeActividad(models, MODO_A_ACTIVIDAD.debug ?? '', 'equilibrado', {}, false) ?? '').includes('kimi-k3.1-pro'), 'el modo «debug» del chat resuelve al modelo de depuración');

// Sin modelos de OpenCode, no hay reparto.
check(modeloDeActividad([], 'desarrollo', 'equilibrado', {}, false) === null, 'sin modelos no devuelve nada');

// Detector de «sin saldo» (para bajar al gratis sin preguntar).
check(sinSaldoOpenCode(new Error('402 Payment Required: insufficient balance')), 'detecta falta de saldo (402/insufficient)');
check(sinSaldoOpenCode('You are out of credits for this model'), 'detecta falta de créditos');
check(!sinSaldoOpenCode(new Error('connection reset')), 'un error de red no se toma por falta de saldo');
const limiteGratis = new Error('Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going.');
check(limiteUsoGratisOpenCode(limiteGratis), 'reconoce el límite gratuito de OpenCode que ofrece cambiar a Go');
check(!sinSaldoOpenCode(limiteGratis), 'no confunde el límite gratis con falta de saldo del plan Go');
check(!limiteUsoGratisOpenCode(new Error('402 Payment Required: insufficient balance')), 'el saldo agotado de Go no es el límite del catálogo gratis');
check(refGoTrasLimiteGratis(limiteGratis, 'hacer')?.ref.model === 'glm-5.4', 'ese límite cambia al mejor Go de desarrollo');
check(refGoTrasLimiteGratis(new Error('402 Payment Required: insufficient balance'), 'hacer') === null, 'el error de saldo conserva su ruta de fallback pagado → gratis');
useLocalAgents.getState().setOpenCode(models.filter(esGratis));
check(refGoTrasLimiteGratis(limiteGratis, 'hacer') === null, 'si no hay catálogo Go, no inventa un modelo de pago');

const agentStore = readFileSync('src/store/agent.ts', 'utf8');
check(/!huboActividad \? refGoTrasLimiteGratis\(e, fase\)/.test(agentStore), 'el Taller reintenta Go solo si el modelo gratis falló antes de producir contenido');
check(/o\.model && actual\.agent === 'opencode' && actual\.model === o\.model\) useSettings\.getState\(\)\.setWorkshop\(\{ model: go\.id \}, path\)/.test(agentStore), 'si el usuario tenía un gratis fijo, el Go exitoso queda seleccionado para «Continua»');

done();
