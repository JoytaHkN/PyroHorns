/**
 * Spec 002 (corrección A): qué cuenta de cada agente tiene sesión, para mostrarlo al escoger el agente (Taller y chat general) sin
 * abrir Perfil. Lo llena «Inicio de sesión» al mirar las cuentas y, si hace rato que no se mira, el selector de cuenta (en segundo
 * plano, sin aviso de trabajo). No se guarda al cerrar la app: es una foto del momento.
 */
import { create } from 'zustand';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { dualStatusScript, installTerminalShellScript, parseDualStatus, type DualService, type DualStatus, type Slot } from '@/lib/cuentas-dobles';
import { getCloudKey } from '@/lib/cloud';
import { useAgentCupo } from './agent-cupo';
import { useClaude } from './claude';
import { useSettings } from './settings';

/** Cada cuánto, como mucho, el selector vuelve a mirar las cuentas por su cuenta. */
export const CUENTAS_FRESCAS_MS = 5 * 60_000;

interface State {
  status: DualStatus | null;
  at: number;
  looking: boolean;
  set: (status: DualStatus) => void;
}

export const useCuentasEstado = create<State>()((set) => ({
  status: null,
  at: 0,
  looking: false,
  set: (status) => set({ status, at: Date.now() }),
}));

/** Mira las dos cuentas de todos los agentes (una sola orden en Debian). Con `force`, aunque se haya mirado hace poco. */
export async function refreshCuentas(force = false): Promise<DualStatus | null> {
  const st = useCuentasEstado.getState();
  if (st.looking || (!force && st.status && Date.now() - st.at < CUENTAS_FRESCAS_MS)) return st.status;
  if (!linuxState('debian')?.installed) return st.status;
  useCuentasEstado.setState({ looking: true });
  try {
    const raw = String(await linuxRun(dualStatusScript(), false, 40).catch(() => ''));
    const openrouterApp = !!(await getCloudKey('openrouter').catch(() => null));
    const status = parseDualStatus(raw.slice(raw.indexOf('\n') + 1), openrouterApp);
    useCuentasEstado.getState().set(status);
    return status;
  } finally {
    useCuentasEstado.setState({ looking: false });
  }
}

/**
 * Elige la cuenta que usa la terminal para un servicio y rehace las funciones de bash con todas las elecciones. Las terminales que ya
 * estaban abiertas la toman al tocar «Claude» o «Codex» (vuelven a cargar el archivo) o al abrir una nueva.
 */
export async function elegirCuentaTerminal(service: DualService, slot: Slot): Promise<{ ok: boolean; detail?: string }> {
  useSettings.getState().setCuentaTerminal(service, slot);
  if (!linuxState('debian')?.installed) return { ok: true };
  const raw = String(await linuxRun(installTerminalShellScript(useSettings.getState().cuentaTerminal), false, 20).catch((e: unknown) => `1\n${e instanceof Error ? e.message : ''}`));
  const code = raw.slice(0, raw.indexOf('\n') >= 0 ? raw.indexOf('\n') : raw.length).trim();
  return code === '0' ? { ok: true } : { ok: false, detail: raw.slice(raw.indexOf('\n') + 1).trim().slice(-200) };
}

/**
 * Cambia la cuenta con que trabaja un agente en el Taller y el chat general. El uso publicado (ventana de 5 horas de Claude Code, cupo
 * de Codex) era de la otra cuenta: se olvida para que «cambiar antes de agotarse» no la tome por la nueva; la nueva publica el suyo en
 * su primer turno. Lo anotado como agotado es de cada cuenta (`cupoKey`) y no se toca.
 */
export function cambiarCuentaAgente(service: DualService, slot: Slot): void {
  const before = useSettings.getState().cuentaAgente[service] ?? 'app';
  useSettings.getState().setCuentaAgente(service, slot);
  if (before === slot) return;
  if (service === 'claude') useClaude.setState({ limits: null });
  if (service === 'codex') useAgentCupo.getState().setCodex(null);
}
