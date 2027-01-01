/** Fuera de Android no hay Linux. */
import type { ViewProps } from 'react-native';
import { fsAsync, fsSync, puenteArchivos } from '../../../src/desktop/fs/puente';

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
export const linuxRun = async (_script: string, _shareStorage: boolean, _seconds: number): Promise<string> => {
  throw new Error('Solo en Android.');
};
export const terminalPaste = (_text: string) => {};
export interface AgentEvent {
  id: string;
  line?: string;
  exit?: number;
  error?: string;
}
export const agentStart = async (_id: string, _script: string, _shareStorage: boolean): Promise<void> => {
  throw new Error('Solo en Android.');
};
export const agentSend = (_id: string, _line: string) => false;
export const agentSendRaw = (_id: string, _text: string) => false;
export const agentRunning = (_id: string) => false;
export const agentStop = (_id: string) => {};
export const cliInstalled = (id: string) => id === 'opencode' && opencodeListo();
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
export const addAgentListener = (_listener: (event: AgentEvent) => void) => ({ remove() {} });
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
