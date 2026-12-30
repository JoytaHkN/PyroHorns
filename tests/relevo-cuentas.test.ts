// Spec 002, corrección D (P026, aprobada el 2026-12-30): cuando un agente del Taller se agota con una cuenta, primero sigue con su otra
// cuenta (si tiene sesión y cupo); solo si las dos se agotan pasa al siguiente agente del orden de relevo.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentQuotaKey, probeOtherAccount } from '@/lib/agent-relief-probe';
import { accountReliefNote, accountResumeMessage, ACCOUNT_RELIEF_AGENTS, AGENT_RELIEF_DEFAULTS, migrateAgentRelief, pendingRequest, SHARED_HISTORY_AGENTS, wantsOtherAccount } from '@/lib/smo/agent-relief';
import { quotaManager } from '@/lib/smo/quota';
import { migrateSmoConfig } from '@/store/smo-config';
import { cambiarCuentaAgente } from '@/store/cuentas-estado';
import { useAgentCupo } from '@/store/agent-cupo';
import { useClaude } from '@/store/claude';
import { useSettings } from '@/store/settings';
import { check, done } from './helpers';

// === Configuración ===
check(AGENT_RELIEF_DEFAULTS.cuentas && migrateAgentRelief({ enabled: true }).cuentas && !migrateAgentRelief({ cuentas: false }).cuentas, 'activado por defecto y se puede apagar');
check(migrateSmoConfig({ agentRelief: { enabled: true, order: ['codex'], early: true, earlyAt: 95 } }, 4).agentRelief.cuentas, 'quien venía de la versión 4 lo recibe activado');
check(ACCOUNT_RELIEF_AGENTS.join() === 'claude,codex,agy' && SHARED_HISTORY_AGENTS.join() === 'claude,codex', 'Claude Code, Codex y Antigravity (los dos primeros, en la misma conversación)');
check(wantsOtherAccount({ cuentas: true }, 'claude', []) && !wantsOtherAccount({ cuentas: true }, 'claude', ['claude']) && !wantsOtherAccount({ cuentas: false }, 'codex', []) && !wantsOtherAccount({ cuentas: true }, 'opencode', []), 'una vez por pedido y por agente, solo con la opción y los agentes que la tienen');

// === Avisos ===
const nota = accountReliefNote({ agent: 'Claude Code', from: 'Cuenta 1', to: 'Cuenta 2', when: '', hit: { kind: 'plan', weekly: false } });
check(nota.startsWith('Cuenta 1 de Claude Code sin cupo: sigo con la Cuenta 2.'), `el aviso en el chat: «${nota.slice(0, 60)}…»`);
check(/va en el 96 % de su cupo: sigo con la Cuenta 1/.test(accountReliefNote({ agent: 'Codex', from: 'Cuenta 2', to: 'Cuenta 1', when: '', ahead: { reason: 'umbral', percent: 96, hit: { kind: 'plan', category: 'quota_exhausted', resetsAt: null, weekly: false } } })), 'antes de agotarse, también');
const seguir = accountResumeMessage({ agent: 'Claude Code', from: 'Cuenta 1', to: 'Cuenta 2' });
check(pendingRequest([{ kind: 'user', id: 'u1', text: 'Arregla el login' }, { kind: 'user', id: 'u2', text: seguir }]) === 'Arregla el login', '«continúa» con la otra cuenta no se toma por el pedido (si después sigue otro agente, recibe el de verdad)');

// === Cupo por cuenta ===
useSettings.getState().setCuentaAgente('claude', 'app');
check(agentQuotaKey('claude') === 'anthropic' && agentQuotaKey('claude', 'terminal') === 'anthropic:cuenta2' && agentQuotaKey('codex', 'terminal') === 'codex:cuenta2', 'cada cuenta tiene su clave de cupo; la 1, la de siempre');
quotaManager.markExhausted('anthropic', Date.now() + 3_600_000);
check(!quotaManager.isAvailable(agentQuotaKey('claude')!) && quotaManager.isAvailable(agentQuotaKey('claude', 'terminal')!), 'agotar la Cuenta 1 no deja sin cupo a la 2');

// === ¿Está lista la otra cuenta? ===
let loggedIn = true;
let agyTerminal = false;
const scripts: string[] = [];
(globalThis as { __agentShim?: unknown }).__agentShim = {
  installed: () => true,
  agyToken: () => true,
  run: (script?: string) => {
    scripts.push(script ?? '');
    if ((script ?? '').includes('antigravity-oauth-token')) return Promise.resolve(`0\n${agyTerminal ? 'SI' : 'NO'}\n`);
    const tag = (script ?? '').includes('codex') ? 'CODEX' : 'CLAUDE';
    return Promise.resolve(`0\n${tag} terminal ${loggedIn ? 'ok' : 'no'}\n`);
  },
};
await (async () => {
  let p = await probeOtherAccount('claude', 'terminal', false);
  check(p.ready && scripts.some((s) => s.includes('CLAUDE_CONFIG_DIR=') && s.includes('claude auth status')), 'Claude: pregunta a su CLI si la Cuenta 2 tiene sesión');
  loggedIn = false;
  p = await probeOtherAccount('codex', 'terminal', false);
  check(!p.ready && /sin sesión/.test(p.why ?? ''), 'Codex sin sesión en la otra cuenta: no se cambia y se dice por qué');
  p = await probeOtherAccount('claude', 'app', false);
  check(!p.ready && /sin cupo/.test(p.why ?? ''), 'la otra cuenta también agotada: sigue el relevo de siempre');
  p = await probeOtherAccount('agy', 'terminal', false);
  check(!p.ready && /Google/.test(p.why ?? ''), 'Antigravity: solo con sesión de Google en esa cuenta');
  agyTerminal = true;
  p = await probeOtherAccount('agy', 'terminal', false);
  check(p.ready, 'y con ella, sí');
  check(!(await probeOtherAccount('opencode', 'terminal', false)).ready, 'OpenCode no cambia de cuenta (modelos gratis)');
})();

// === Al cambiar de cuenta, el uso publicado era de la otra ===
useClaude.setState({ limits: { fiveHour: { percent: 97, resetsAt: Math.floor(Date.now() / 1000) + 3600 } } as never });
useAgentCupo.getState().setCodex({ primary: null, secondary: null, at: 1 });
cambiarCuentaAgente('claude', 'terminal');
cambiarCuentaAgente('codex', 'terminal');
check(useSettings.getState().cuentaAgente.claude === 'terminal' && useClaude.getState().limits === null && useAgentCupo.getState().codex === null, 'se olvida el uso de la cuenta anterior (si no, «cambiar antes de agotarse» saltaría enseguida)');

// === En el Taller ===
{
  const store = readFileSync(join(process.cwd(), 'src/store/agent.ts'), 'utf8');
  const hop = store.slice(store.indexOf('const hop = async'), store.indexOf('const hop = async') + 600);
  check(hop.indexOf('otherAccount(path, st, token)') >= 0 && hop.indexOf('otherAccount(path, st, token)') < hop.indexOf('chooseRelief('), 'el relevo prueba primero la otra cuenta y después los demás agentes');
  check(store.includes('cambiarCuentaAgente(service, other)') && store.includes('accountReliefNote(') && store.includes('probeOtherAccount(from, other, st.share)'), 'cambia la cuenta, lo avisa en el chat y antes mira que tenga sesión');
  check(store.includes("reliefs.get(id)?.inFlight === 'claude') return afterTurn(id, hit)"), 'Claude Code siguiendo con la otra cuenta cierra el relevo al terminar (o sigue con otro si también se agota)');
  check(store.includes('!st.tried.length && !st.switched'), 'si las dos cuentas se agotan y nadie más puede, no se reintenta con la que ya se agotó');
  check(store.includes('for (const [path, thread] of codex.threads) codexResume.set(path, thread)'), 'Codex retoma el mismo hilo con la otra cuenta');
  check(store.includes("cupoKey(AGENT_QUOTA_PROVIDER.codex ?? 'codex', codexSlot)") && readFileSync(join(process.cwd(), 'src/store/claude.ts'), 'utf8').includes("cupoKey('anthropic', cuentaDe("), 'lo agotado se anota en la cuenta que se agotó');
  const opciones = readFileSync(join(process.cwd(), 'src/components/agent-options.tsx'), 'utf8');
  check(opciones.includes('Antes, seguir con la ${SLOT_LABEL[otraCuenta(cuenta)]} de ${name}') && opciones.includes('set({ cuentas })'), 'en las opciones del agente se puede apagar');
}

done();
