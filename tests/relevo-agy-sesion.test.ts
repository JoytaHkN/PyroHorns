// El relevo solo elige a Antigravity si la cuenta elegida tiene sesión de Google (antes bastaba con que estuviera instalado y el pedido
// fallaba al empezar). La de la app se mira en el token del teléfono; la de la terminal, en su carpeta dentro de Debian (spec 002).
import { probeRelief } from '@/lib/agent-relief-probe';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings } from '@/store/settings';
import { check, done } from './helpers';

let appToken = false;
let terminalToken = false;
const scripts: string[] = [];
(globalThis as { __agentShim?: unknown }).__agentShim = {
  installed: (name?: string) => name === 'agy',
  agyToken: () => appToken,
  run: (script?: string) => {
    scripts.push(script ?? '');
    return Promise.resolve(`0\n${terminalToken ? 'SI' : 'NO'}\n`);
  },
};
useLocalAgents.setState({ agy: [{ id: 'agy:modelo-de-ejemplo', name: 'Modelo de ejemplo' }] as never });

// Cuenta de la app.
useSettings.getState().setCuentaAgente('antigravity', 'app');
let p = await probeRelief('agy', false);
check(!p.ready && /sin sesión/.test(p.why ?? ''), 'cuenta de la app sin sesión: no lo elige el relevo y dice por qué');
appToken = true;
p = await probeRelief('agy', false);
check(p.ready && p.model === 'agy:modelo-de-ejemplo', 'cuenta de la app con sesión: listo');
check(scripts.length === 0, 'la cuenta de la app no arranca Debian para saberlo');

// Cuenta de la terminal: su sesión es otra, aunque la de la app la tenga.
useSettings.getState().setCuentaAgente('antigravity', 'terminal');
p = await probeRelief('agy', false);
check(!p.ready && /sin sesión de Google en la Cuenta 2/.test(p.why ?? ''), 'Cuenta 2 (la de la terminal) sin sesión: no lo elige, aunque la Cuenta 1 sí tenga');
check(scripts.some((s) => s.includes('cuentas-terminal/antigravity') && s.includes('antigravity-oauth-token')), 'mira el token en la carpeta de la cuenta de la terminal');
terminalToken = true;
appToken = false;
p = await probeRelief('agy', false);
check(p.ready, 'cuenta de la terminal con sesión: listo, aunque la de la app no tenga');

done();
