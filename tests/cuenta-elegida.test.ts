// Spec 002, T009: al elegir el agente en el Taller o el chat general se elige su cuenta (por defecto, la de la app) y cada agente
// guarda la suya. Con el almacén de ajustes de verdad.
import { cuentaDe, dualOfAgent, slotPrefix, SLOTS } from '@/lib/cuentas-dobles';
import { useSettings } from '@/store/settings';
import { check, done } from './helpers';

const elegida = (agent: string, provider?: string) => {
  const service = dualOfAgent(agent, provider);
  return service ? cuentaDe(useSettings.getState().cuentaAgente, service) : null;
};

check(['claude', 'codex', 'opencode', 'agy'].every((a) => elegida(a) === 'app') && elegida('cloud', 'openrouter') === 'app', 'sin elegir nada, todos usan la cuenta de la app');
useSettings.getState().setCuentaAgente('codex', 'terminal');
check(elegida('codex') === 'terminal' && elegida('claude') === 'app', 'elegir la de la terminal para Codex no cambia la de Claude');
useSettings.getState().setCuentaAgente('antigravity', 'terminal');
useSettings.getState().setCuentaAgente('openrouter', 'terminal');
check(elegida('agy') === 'terminal' && elegida('cloud', 'openrouter') === 'terminal' && elegida('cloud', 'gemini') === null, 'Antigravity y OpenRouter, cada uno con la suya; otras nubes no tienen doble cuenta');
check(SLOTS.length === 2, 'se puede elegir cualquiera de las dos, conectada o no');
// Lo que se arranca después usa la elegida.
const service = dualOfAgent('codex')!;
check(slotPrefix(service, cuentaDe(useSettings.getState().cuentaAgente, service)).includes('CODEX_HOME='), 'Codex arranca con la cuenta de la terminal elegida');
useSettings.getState().setCuentaAgente('codex', 'app');
check(slotPrefix(service, cuentaDe(useSettings.getState().cuentaAgente, service)) === '', 'y vuelve a la de la app al elegirla');
done();
