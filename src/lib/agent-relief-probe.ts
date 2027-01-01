/**
 * Relevo entre agentes del Taller (P104): ¿está listo cada agente para seguir con el pedido, con qué modelo y cuánto cuesta? Mira lo
 * que la app ya sabe (instalado, sesión, modelos, clave, cupo) y, para Codex, pregunta su sesión a la CLI. La decisión está en
 * `smo/agent-relief`.
 */
import { agyHasToken, cliInstalled, linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { agentCloudKey } from './cloud';
import { agyTerminalTokenScript, cuentaDe, cupoKey, dualCheckScript, dualOfAgent, parseDualStatus, SLOT_LABEL, withSlot, type Slot } from './cuentas-dobles';
import { codexConCuenta } from './inicio-sesion';
import { refreshOpenCodeModels } from './opencode-local';
import { nearLimit, type ReliefProbe } from './smo/agent-relief';
import { availabilityMonitor } from './smo/availability';
import { quotaManager } from './smo/quota';
import { AGENT_QUOTA_PROVIDER } from './smo/transfer';
import type { WorkshopAgent } from '@/store/agent';
import { useAgentCupo } from '@/store/agent-cupo';
import { useLocalAgents } from '@/store/local-agents';
import { useSettings, workshopOf } from '@/store/settings';
import { useSmoConfig } from '@/store/smo-config';

/** Modelos gratis de OpenCode Zen (los mismos que usa el apunte maestro). */
const FREE_OPENCODE = /(^|-)free$|^big-pickle$/i;
/** Modelos gratis de la nube por su nombre (OpenRouter «:free», OpenCode «-free»). */
const FREE_CLOUD = /(:|-)free$/i;

const notReady = (agent: WorkshopAgent, why: string): ReliefProbe => ({ agent, ready: false, why, cost: 'unknown', quotaOk: true, modelLabel: '' });
const quotaOk = (provider: string | undefined): boolean => !provider || quotaManager.isAvailable(provider);
/** La clave de cupo de un agente con una cuenta (spec 002, corrección D): cada cuenta se agota por su lado. */
export function agentQuotaKey(agent: WorkshopAgent, slot?: Slot): string | undefined {
  const base = AGENT_QUOTA_PROVIDER[agent];
  const dual = dualOfAgent(agent);
  if (!base || !dual) return base;
  return cupoKey(base, slot ?? cuentaDe(useSettings.getState().cuentaAgente, dual));
}
/** La salida de `linuxRun` empieza por el código de salida en su propia línea. */
const outputOf = (raw: string): string => raw.slice(raw.indexOf('\n') + 1);

async function codex(share: boolean): Promise<ReliefProbe> {
  if (!cliInstalled('codex')) return notReady('codex', 'no está instalado');
  // Spec 002: la cuenta elegida para Codex (la de la app, salvo que se haya elegido la de la terminal).
  const raw = String(await linuxRun(`${withSlot('codex', cuentaDe(useSettings.getState().cuentaAgente, 'codex'), 'codex login status')} 2>&1 | head -n 3`, share, 20).catch(() => ''));
  const out = outputOf(raw);
  if (!codexConCuenta(out)) return notReady('codex', 'sin sesión iniciada');
  // Con la cuenta de ChatGPT va en la suscripción; con una clave de API cobra por uso. Si ya pasó del umbral de «cambiar antes de
  // agotarse», tampoco releva: se cortaría a la mitad.
  const relief = useSmoConfig.getState().agentRelief;
  const usage = useAgentCupo.getState().codex;
  const near = relief.early && !!nearLimit([usage?.primary, usage?.secondary], relief.earlyAt, Date.now());
  return { agent: 'codex', ready: true, cost: /api key/i.test(out) ? 'paid' : 'subscription', quotaOk: quotaOk(agentQuotaKey('codex')) && !near, modelLabel: 'su modelo por defecto' };
}

async function openCode(): Promise<ReliefProbe> {
  if (!cliInstalled('opencode')) return notReady('opencode', 'no está instalado');
  let models = useLocalAgents.getState().openCode;
  if (!models.length) models = await refreshOpenCodeModels().catch(() => []);
  const free = models.find((m) => m.providerId === 'opencode' && !!m.modelId && FREE_OPENCODE.test(m.modelId));
  const pick = free ?? models[0];
  if (!pick) return notReady('opencode', 'no ofreció modelos');
  return { agent: 'opencode', ready: true, cost: free ? 'free' : 'paid', quotaOk: quotaOk(agentQuotaKey('opencode')), model: pick.id, modelLabel: free ? `${pick.name} (gratis)` : pick.name };
}

async function cloud(path?: string): Promise<ReliefProbe> {
  const provider = CLOUD_COMPANIES.find((c) => c.id === workshopOf(useSettings.getState(), path).cloudProvider);
  if (!provider) return notReady('cloud', 'sin proveedor elegido en Nube (API)');
  if (useSmoConfig.getState().disabledProviders.includes(provider.id)) return notReady('cloud', 'proveedor desactivado');
  if (!linuxState('debian').installed) return notReady('cloud', 'falta Debian');
  const key = await agentCloudKey(provider.id as Parameters<typeof agentCloudKey>[0]).catch(() => null);
  if (!key && !provider.keyless) return notReady('cloud', `falta la clave de ${provider.name}`);
  const free = provider.models.find((m) => FREE_CLOUD.test(m.apiModel));
  const model = free ?? provider.models[0];
  if (!model) return notReady('cloud', 'el proveedor no tiene modelos');
  return {
    agent: 'cloud',
    ready: true,
    cost: provider.keyless || free ? 'free' : 'unknown',
    // Su envío pasa por CostGuard: si no es gratis, solo sigue con una autorización vigente.
    guarded: true,
    quotaOk: quotaManager.isAvailable(provider.id) && availabilityMonitor.isAvailable(provider.id),
    model: model.apiModel,
    modelLabel: `${provider.name} · ${model.name}`,
    provider: provider.id,
  };
}

async function agy(share: boolean): Promise<ReliefProbe> {
  if (!cliInstalled('agy')) return notReady('agy', 'no está instalado');
  // Con sesión en la cuenta elegida (spec 002): sin esto, el relevo le pasaba el pedido a un Antigravity sin sesión y fallaba al empezar.
  const slot = cuentaDe(useSettings.getState().cuentaAgente, 'antigravity');
  const session = slot === 'app' ? !!agyHasToken() : outputOf(String(await linuxRun(agyTerminalTokenScript(), share, 10).catch(() => ''))).includes('SI');
  if (!session) return notReady('agy', `sin sesión de Google en la ${SLOT_LABEL[slot]} (Perfil → Inicio de sesión)`);
  const first = useLocalAgents.getState().agy[0];
  if (!first) return notReady('agy', 'sin modelos (actualízalos en Perfil → Inicio de sesión)');
  return { agent: 'agy', ready: true, cost: 'subscription', quotaOk: quotaOk(agentQuotaKey('agy')), model: first.id, modelLabel: first.name };
}

async function dsh(share: boolean): Promise<ReliefProbe> {
  const installed = String(await linuxRun('command -v dsh >/dev/null 2>&1 && echo si || echo no', share, 20).catch(() => 'no'));
  if (!outputOf(installed).includes('si')) return notReady('dsh', 'no está instalado');
  const zen = CLOUD_COMPANIES.find((c) => c.id === 'opencode');
  const free = zen?.models.find((m) => FREE_OPENCODE.test(m.apiModel));
  if (!free) return notReady('dsh', 'sin un modelo gratis de OpenCode Zen');
  return { agent: 'dsh', ready: true, cost: 'free', quotaOk: quotaOk('opencode'), model: `cloud:opencode:${free.apiModel}`, modelLabel: `OpenCode Zen · ${free.name} (gratis)` };
}

/**
 * Spec 002, corrección D: ¿puede seguir el mismo agente con su otra cuenta? Debe tener sesión (Claude y Codex lo preguntan a su CLI;
 * Antigravity mira su token) y no constar sin cupo. Claude Code con el proxy de la Metodología no usa la cuenta: ahí no se cambia.
 */
export async function probeOtherAccount(agent: WorkshopAgent, slot: Slot, share: boolean): Promise<{ ready: boolean; why?: string }> {
  const dual = dualOfAgent(agent);
  if (!dual || (agent !== 'claude' && agent !== 'codex' && agent !== 'agy')) return { ready: false, why: 'no tiene dos cuentas' };
  if (agent === 'claude' && useSettings.getState().methodology.proxyUrl) return { ready: false, why: 'usa el proxy de la Metodología, no tu cuenta' };
  if (!quotaOk(agentQuotaKey(agent, slot))) return { ready: false, why: 'también consta sin cupo' };
  if (agent === 'agy') {
    const session = slot === 'app' ? !!agyHasToken() : outputOf(String(await linuxRun(agyTerminalTokenScript(), share, 10).catch(() => ''))).includes('SI');
    return session ? { ready: true } : { ready: false, why: 'sin sesión de Google' };
  }
  const raw = outputOf(String(await linuxRun(dualCheckScript(dual, slot), share, 30).catch(() => '')));
  const state = parseDualStatus(raw)[dual][slot];
  return state === 'ok' ? { ready: true } : { ready: false, why: state === 'falta' ? 'no está instalado' : 'sin sesión iniciada' };
}

/** ¿Puede este agente seguir ahora con el pedido? */
export function probeRelief(agent: WorkshopAgent, share: boolean, path?: string): Promise<ReliefProbe> {
  switch (agent) {
    case 'codex':
      return codex(share);
    case 'opencode':
      // Apagado en el selector automático (OpenCode Zen): no releva.
      if (useSmoConfig.getState().disabledProviders.includes('opencode')) return Promise.resolve(notReady('opencode', 'OpenCode Zen apagado en el selector'));
      return openCode();
    case 'cloud':
      return cloud(path);
    case 'agy':
      return agy(share);
    case 'dsh':
      return dsh(share);
    default:
      return Promise.resolve(notReady(agent, 'no puede relevar'));
  }
}
