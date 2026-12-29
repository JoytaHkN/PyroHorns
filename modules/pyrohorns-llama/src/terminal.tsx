/** Fuera de Android no hay Linux. */
import type { ViewProps } from 'react-native';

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
export const cliInstalled = (_id: string) => false;
export const agyPrepare = (_workspace?: string | null) => {};
export const agyHasToken = () => false;
export const agyLogout = () => {};
export interface OpenCodeServerInfo {
  port: number;
  username: string;
  password: string;
}
export const openCodeStart = async (_shareStorage: boolean, _dataHome: string | null = null): Promise<OpenCodeServerInfo> => {
  throw new Error('Solo en Android.');
};
export const openCodeStatus = (): { running: boolean; port?: number; username?: string; password?: string } => ({ running: false });
export const openCodeStop = () => {};
export const openCodeConfig = (_json: string) => {};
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
