// Plan «presupuesto OpenCode Go» (docs/planes/smo-presupuesto-go.md): modos por la ventana más apretada, peso de cada modelo en la
// bolsa, y que el reparto automático respete el modo (manual se respeta siempre, y un pesado nunca entra en ahorro fuerte).
import type { AgentModelEntry } from '@/lib/local-agents';
import { avisoPresupuesto, modoPresupuesto, type UsoVentana } from '@/lib/opencode-uso';
import { bolsaDeModelo, modeloDeActividad, permiteBolsa, repartir } from '@/lib/smo/reparto';
import { check, done } from './helpers';

const AHORA = 1_000_000;
const v = (nombre: string, percent: number, extra: Partial<UsoVentana> = {}): UsoVentana => ({ ventana: 'weekly', nombre, percent, limitada: false, reinicio: AHORA + 3 * 3_600_000, ...extra }) as UsoVentana;

// Modo según la ventana más apretada.
check(modoPresupuesto(null, AHORA) === 'normal', 'sin lectura no se adivina: normal');
check(modoPresupuesto([v('5 h', 10), v('Semanal', 49)], AHORA) === 'normal', 'menos de 50 %: normal');
check(modoPresupuesto([v('5 h', 10), v('Semanal', 50)], AHORA) === 'ahorro', '50 %: ahorro');
check(modoPresupuesto([v('5 h', 79)], AHORA) === 'ahorro', '79 %: ahorro');
check(modoPresupuesto([v('5 h', 5), v('Mensual', 80)], AHORA) === 'ahorro-fuerte', '80 % en cualquier ventana: ahorro fuerte');
check(modoPresupuesto([v('5 h', 99)], AHORA) === 'ahorro-fuerte', '99 %: ahorro fuerte');
check(modoPresupuesto([v('5 h', 100)], AHORA) === 'solo-gratis', '100 %: solo gratis');
check(modoPresupuesto([v('5 h', 20, { limitada: true })], AHORA) === 'solo-gratis', 'limitada: solo gratis');
check(modoPresupuesto([v('5 h', 95, { reinicio: AHORA - 1 })], AHORA) === 'normal', 'una ventana ya reiniciada no cuenta');

// Avisos para Reparto y Uso.
check(avisoPresupuesto([v('5 h', 10)], AHORA) === null, 'normal: sin aviso');
check(/Semanal en 60 %.*Ahorro: el automático evita modelos pesados/.test(avisoPresupuesto([v('Semanal', 60)], AHORA) ?? ''), 'aviso de ahorro con la ventana y el porcentaje');
check(/Ahorro fuerte.*pesado solo si lo eliges a mano/.test(avisoPresupuesto([v('Semanal', 85)], AHORA) ?? ''), 'aviso de ahorro fuerte');
check(/solo modelos gratis hasta que reinicie/.test(avisoPresupuesto([v('5 h', 100)], AHORA) ?? ''), 'aviso de solo gratis con el reinicio');
check(/se reinicia en 3 h/.test(avisoPresupuesto([v('5 h', 100)], AHORA) ?? ''), 'dice cuándo reinicia');

// Peso de cada modelo en la bolsa.
const m = (modelId: string, pago = true, salida = 3): AgentModelEntry => ({
  id: `opencode-local:${pago ? 'opencode-go' : 'opencode'}/${modelId}`,
  name: modelId,
  providerId: pago ? 'opencode-go' : 'opencode',
  modelId,
  technical: `${pago ? 'opencode-go' : 'opencode'}/${modelId}`,
  costIn: pago ? 1 : 0,
  costOut: pago ? salida : 0,
});
// P105: «pesado» = salida desde US$ 4 por millón (precios del catálogo público de Go).
check(bolsaDeModelo(m('gemini-4-argon', true, 20)) === 'pesado' && bolsaDeModelo(m('kimi-k3.1-pro', true, 10)) === 'pesado' && bolsaDeModelo(m('glm-5.3', true, 4.4)) === 'pesado', 'los caros son pesados');
check(bolsaDeModelo(m('gpt-6-luna', true, 0.5)) === 'muy-amplio' || bolsaDeModelo(m('gpt-6-luna', true, 0.5)) === 'amplio', 'gpt-6-luna cuesta poco: ya no es pesado');
check(bolsaDeModelo(m('gpt-6-luna', true, 0.5)) !== 'pesado' && bolsaDeModelo(m('qwen4-max', true, 3.9)) === 'amplio' && bolsaDeModelo(m('qwen4-max', true, 4)) === 'pesado', 'el corte es exactamente 4');
check(bolsaDeModelo(m('deepseek-v4.1-flash')) === 'muy-amplio' && bolsaDeModelo(m('hy4-flash')) === 'muy-amplio' && bolsaDeModelo(m('muse-ember-1.1')) === 'muy-amplio', 'los flash');
check(bolsaDeModelo(m('gemini-4-pro')) === 'amplio', '«gemini» no se toma por «mini»');
check(bolsaDeModelo(m('glm-5.4')) === 'amplio' && bolsaDeModelo(m('big-pickle', false)) === 'gratis', 'amplio y gratis');
check(permiteBolsa('pesado', 'normal') && !permiteBolsa('pesado', 'ahorro') && permiteBolsa('amplio', 'ahorro'), 'ahorro quita solo los pesados');
check(!permiteBolsa('amplio', 'ahorro-fuerte') && permiteBolsa('muy-amplio', 'ahorro-fuerte') && permiteBolsa('gratis', 'ahorro-fuerte'), 'ahorro fuerte deja flash y gratis');
check(!permiteBolsa('muy-amplio', 'solo-gratis') && permiteBolsa('gratis', 'solo-gratis'), 'solo gratis deja solo lo gratis');

// El reparto automático por modo.
const catalogo = [m('kimi-k3', true, 15), m('glm-5.4', true, 3), m('deepseek-v4.1-flash'), m('big-pickle', false), m('crux-alpha-free', false)];
const soloPesados = [m('kimi-k3', true, 15), m('grok-4.7', true, 6), m('big-pickle', false)];
const pagosEn = (modelos: AgentModelEntry[], modo: 'normal' | 'ahorro' | 'ahorro-fuerte' | 'solo-gratis') => repartir(modelos, 'equilibrado', modo).map((a) => a.pago?.modelId).filter(Boolean) as string[];
check(pagosEn(catalogo, 'ahorro').every((id) => id !== 'kimi-k3'), 'en ahorro ninguna actividad usa el pesado');
check(pagosEn(catalogo, 'ahorro-fuerte').every((id) => id === 'deepseek-v4.1-flash'), 'en ahorro fuerte solo el flash de pago');
check(pagosEn(catalogo, 'solo-gratis').length === 0, 'sin bolsa no hay modelos de pago');
check(pagosEn(soloPesados, 'ahorro-fuerte').length === 0 && pagosEn(soloPesados, 'ahorro').length === 0, 'si solo hay pesados, el ahorro no los usa (cae al gratis)');
check(pagosEn(soloPesados, 'normal').length > 0, 'en normal sí se usan');
const id = (modelos: AgentModelEntry[], modo: 'normal' | 'ahorro' | 'ahorro-fuerte' | 'solo-gratis') => modeloDeActividad(modelos, 'arquitectura', 'equilibrado', {}, false, modo);
check(id(soloPesados, 'ahorro-fuerte')?.endsWith('big-pickle') === true, 'arquitectura en ahorro fuerte con solo pesados: el gratis');
check(id(catalogo, 'solo-gratis')?.includes('opencode/') === true && !id(catalogo, 'solo-gratis')?.includes('opencode-go'), 'solo gratis: un gratis');
// Elegido a mano: se respeta aunque sea pesado.
check(modeloDeActividad(catalogo, 'arquitectura', 'manual', { arquitectura: catalogo[0]!.id }, false, 'ahorro-fuerte') === catalogo[0]!.id, 'el manual manda sobre el ahorro');
done();
