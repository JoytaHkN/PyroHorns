/** Fuera de Android no hay Linux. */
import type { ViewProps } from 'react-native';
import { fsAsync, fsSync, puenteArchivos } from '../../../src/desktop/fs/puente';

/** P108: procesos del propio equipo (Linux y macOS). En Windows no (el escritorio de Windows es un servidor de modelos). */
const conProcesos = (): boolean => {
  if (!pc()) return false;
  try {
    return fsSync<{ os: string }>('opencode_info', {}).os !== 'windows';
  } catch {
    return false;
  }
};
const sinProcesos = () => new Error(pc() ? 'Los procesos del escritorio solo están en Linux y macOS.' : 'Solo en Android.');

/** En el computador (Tauri) sí hay OpenCode, como proceso del propio equipo (desktop-tauri/src/opencode.rs); lo demás de Linux no. */
const pc = (): boolean => puenteArchivos() !== null;
const opencodeListo = (): boolean => {
  if (!pc()) return false;
  try {
    return fsSync<{ installed: boolean }>('opencode_info', {}).installed;
  } catch {
    return false;
  }
};
let configOpenCode = '';

export const linuxState = (_distro = 'debian') => ({ supported: false, installed: false, workspace: '' });
export const linuxRun = async (script: string, _shareStorage: boolean, seconds: number): Promise<string> => {
  if (!conProcesos()) throw sinProcesos();
  return fsAsync<string>('proc_run', { script, seconds });
};
export const terminalPaste = (_text: string) => {};
export interface AgentEvent {
  id: string;
  line?: string;
  exit?: number;
  error?: string;
}
export const agentStart = async (id: string, script: string, _shareStorage: boolean): Promise<void> => {
  if (!conProcesos()) throw sinProcesos();
  await fsAsync('agent_start', { id, script });
};
const agente = <T,>(op: string, args: Record<string, unknown>, otro: T): T => {
  if (!conProcesos()) return otro;
  try {
    return fsSync<T>(op, args);
  } catch {
    return otro;
  }
};
export const agentSend = (id: string, line: string) => agente('agent_send', { id, text: line }, false);
export const agentSendRaw = (id: string, text: string) => agente('agent_send_raw', { id, text }, false);
export const agentRunning = (id: string) => agente('agent_running', { id }, false);
export const agentStop = (id: string) => void agente('agent_stop', { id }, null);
/** Claude Code y Codex del equipo (P108): instalados en la versión que fija la app, en `~/.pyrohorns/agentes/bin`. */
const agentePcListo = (id: 'claude' | 'codex'): boolean => {
  if (!conProcesos()) return false;
  try {
    const e = fsSync<{ claude: boolean; codex: boolean }>('agentes_info', {});
    return id === 'claude' ? e.claude : e.codex;
  } catch {
    return false;
  }
};
export const cliInstalled = (id: string) => (id === 'opencode' ? opencodeListo() : id === 'claude' || id === 'codex' ? agentePcListo(id) : false);
export const agyPrepare = (_workspace?: string | null) => {};
export const agyHasToken = () => false;
export const agyLogout = () => {};
export interface OpenCodeServerInfo {
  port: number;
  username: string;
  password: string;
}
/** `dataHome` no nulo = la cuenta de la terminal (la Cuenta 2); nulo = la de la app. */
export const openCodeStart = async (_shareStorage: boolean, dataHome: string | null = null): Promise<OpenCodeServerInfo> => {
  if (!pc()) throw new Error('Solo en Android.');
  return fsAsync<OpenCodeServerInfo>('opencode_start', { account: dataHome ? 'terminal' : 'app', config: configOpenCode });
};
export const openCodeStatus = (): { running: boolean; port?: number; username?: string; password?: string } => {
  if (!pc()) return { running: false };
  try {
    return fsSync<{ running: boolean; port?: number; username?: string; password?: string }>('opencode_status', {});
  } catch {
    return { running: false };
  }
};
export const openCodeStop = () => {
  if (pc()) fsSync('opencode_stop', {});
};
/** Como en el teléfono: si la config cambia y el servidor corre con otra, se detiene y se vuelve a arrancar con la nueva. */
export const openCodeConfig = (json: string) => {
  configOpenCode = json;
  if (pc()) fsSync('opencode_config', { config: json });
};
export const addAgentListener = (listener: (event: AgentEvent) => void) => {
  const quitar = conProcesos() ? puenteArchivos()?.onEvent?.('pyro-agent', listener) : undefined;
  return { remove: () => quitar?.() };
};

/** Terminal real (PTY) del equipo: `data` llega en base64 (`{ id, data }`) y, al acabar, `{ id, exit }`. La pantalla (xterm.js) es la fase 3. */
export const ptyOpen = (id: string, opts: { cwd?: string; script?: string; cols?: number; rows?: number } = {}): Promise<void> =>
  conProcesos() ? fsAsync<void>('pty_open', { id, ...opts }) : Promise.reject(sinProcesos());
export const ptyWrite = (id: string, data: string): Promise<void> => fsAsync<void>('pty_write', { id, data });
export const ptyResize = (id: string, cols: number, rows: number): Promise<void> => fsAsync<void>('pty_resize', { id, cols, rows });
export const ptyClose = (id: string): Promise<void> => fsAsync<void>('pty_close', { id });
export const addPtyListener = (listener: (event: { id: string; data?: string; exit?: number }) => void) => {
  const quitar = conProcesos() ? puenteArchivos()?.onEvent?.('pyro-pty', listener) : undefined;
  return { remove: () => quitar?.() };
};
export const terminalQueue = (_key: string, _text: string) => {};
export const terminalFloat = async (_distro: string, _shareStorage: boolean): Promise<'ok' | 'permiso'> => 'permiso';
export const terminalUnfloat = async (): Promise<void> => {};
export const linuxInstall = async (_distro: string, _archive: string): Promise<void> => {
  throw new Error('Solo en Android.');
};
export const terminalWrite = (_text: string) => {};
export const terminalCtrl = () => false;
export const terminalAlt = () => false;
export const terminalLinks = (): string[] => [];
export const terminalClose = (_distro: string) => {};
export const TerminalView = (_props: ViewProps & { distro: string; shareStorage: boolean; textSize?: number }) => null;
