// El selector automático manda en el orquestador (P014) y el orquestador sube por niveles (P036 B): propios, OpenRouter gratis,
// OpenCode Zen gratis, otros gratis y, solo con permiso, de pago.
import { check, done } from './helpers';
import { modeloGratis, nivelDe, NIVELES } from '@/lib/smo/niveles';
import { modelCatalog } from '@/lib/smo/catalog';
import { smartRouter } from '@/lib/smo/router';
import { useSmoConfig } from '@/store/smo-config';
import { ESTRATEGIA_DEL_MODO, smoDesdeSelector } from '@/lib/auto-model-selector';

check(modeloGratis('openrouter', 'vendor/modelo:free'), 'OpenRouter «:free» es gratis');
check(!modeloGratis('openrouter', 'vendor/modelo'), 'OpenRouter sin «:free» no se da por gratis');
check(modeloGratis('opencode', 'modelo-free'), 'OpenCode Zen «-free» es gratis');
check(!modeloGratis('google', 'modelo-free'), 'otros proveedores no se adivinan por el nombre');
check(NIVELES.map((n) => n.nivel).join() === '1,2,3,4,5', 'cinco niveles en orden');

const todos = modelCatalog.all();
const orFree = todos.find((m) => m.provider === 'openrouter' && m.apiModel.endsWith(':free'));
const orPago = todos.find((m) => m.provider === 'openrouter' && !m.apiModel.endsWith(':free'));
const zenFree = todos.find((m) => m.provider === 'opencode' && m.apiModel.endsWith('-free'));
const local = todos.find((m) => m.local);
check(!!orFree && orFree.cost.tier === 'free_limited' && nivelDe(orFree) === 2, 'OpenRouter gratis: nivel 2 y sin permiso');
check(!orPago || nivelDe(orPago) === 5, 'OpenRouter de pago: nivel 5');
check(!!zenFree && nivelDe(zenFree) === 3, 'OpenCode Zen gratis: nivel 3');
check(!!local && nivelDe(local) === 1, 'GGUF propio: nivel 1');
check(nivelDe({ provider: 'pollinations', local: undefined, cost: { tier: 'free_limited', perMillionTokens: null, conditions: null, verified: null } }) === 4, 'Pollinations: nivel 4');

// El selector → el orquestador.
check(ESTRATEGIA_DEL_MODO.auto === 'local_first' && ESTRATEGIA_DEL_MODO.hybrid === 'capability_first' && ESTRATEGIA_DEL_MODO.manual === 'manual', 'cada modo con su estrategia');
const r = smoDesdeSelector({ mode: 'hybrid', providers: ['openrouter', 'google'] }, ['groq', 'opencode']);
check(r.strategy === 'capability_first', 'híbrido → el más capaz');
check(r.disabledProviders.includes('groq'), 'un proveedor fuera del selector conserva lo suyo');
check(r.disabledProviders.includes('opencode') && r.disabledProviders.includes('nvidia'), 'los desmarcados quedan apagados');
check(!r.disabledProviders.includes('openrouter') && !r.disabledProviders.includes('google'), 'los marcados quedan encendidos');
const r2 = smoDesdeSelector({ mode: 'auto', providers: ['openrouter', 'opencode', 'ollama', 'nvidia', 'google'] }, ['opencode']);
check(r2.disabledProviders.length === 0, 'volver a marcar un proveedor lo enciende');

// El enrutador sigue los niveles: con todo apagado menos OpenRouter y sin GGUF, elige un OpenRouter gratis y no uno de pago.
const proveedores = [...new Set(todos.map((m) => m.provider))];
useSmoConfig.getState().update({ strategy: 'local_first', disabledProviders: proveedores.filter((p) => p !== 'openrouter'), preferredProvider: null });
const sinLocales = smartRouter.suggest('hola, ¿qué tal?', 'cloud');
// Sin llave en las pruebas puede no haber candidato; si lo hay, es un OpenRouter «:free».
check(!sinLocales || (sinLocales.providerId === 'openrouter' && /:free$/.test(sinLocales.apiModel)), 'solo OpenRouter: si elige, es uno «:free»');
check(!sinLocales || !sinLocales.paid, 'el nivel gratis no pide permiso');
useSmoConfig.getState().update({ strategy: 'manual', disabledProviders: [] });
check(smartRouter.suggest('hola', 'cloud') === null, 'manual sin proveedor preferido: no elige por su cuenta');
done();
