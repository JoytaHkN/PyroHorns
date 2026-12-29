/** v1 etapa 4a: Linux (Debian con proot) y la terminal de Termux. Módulo nativo aparte del motor. */
import { requireNativeModule, requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

export interface AgentEvent {
  id: string;
  line?: string;
  exit?: number;
  error?: string;
}

export interface OpenCodeServerInfo {
  port: number;
  username: string;
  password: string;
}

interface Native {
  agentStart(id: string, script: string, shareStorage: boolean): Promise<void>;
  agentSend(id: string, line: string): boolean;
  agentSendRaw(id: string, text: string): boolean;
  agentRunning(id: string): boolean;
  agentStop(id: string): void;
  cliInstalled(id: string): boolean;
  agyPrepare(workspace: string | null): void;
  agyHasToken(): boolean;
  agyLogout(): void;
  openCodeStart(shareStorage: boolean, dataHome: string | null): Promise<OpenCodeServerInfo>;
  openCodeStatus(): { running: boolean; port?: number; username?: string; password?: string };
  openCodeStop(): void;
  openCodeConfig(json: string): void;
  addListener(name: 'onAgent', listener: (event: AgentEvent) => void): { remove(): void };
  linuxState(distro: string): { supported: boolean; installed: boolean; workspace: string };
  linuxRun(script: string, shareStorage: boolean, seconds: number): Promise<string>;
  terminalPaste(text: string): void;
  terminalQueue(key: string, text: string): void;
  terminalFloat(distro: string, shareStorage: boolean): Promise<'ok' | 'permiso'>;
  terminalUnfloat(): Promise<void>;
  linuxInstall(distro: string, archive: string): Promise<void>;
  terminalWrite(text: string): void;
  terminalCtrl(): boolean;
  terminalAlt(): boolean;
  terminalLinks(): string;
  terminalClose(distro: string): void;
}

const native = requireNativeModule<Native>('PyroHornsTerminal');

export const linuxState = (distro = 'debian') => native.linuxState(distro);
export const linuxInstall = (distro: string, archive: string) => native.linuxInstall(distro, archive);
export const terminalWrite = (text: string) => native.terminalWrite(text);
export const terminalCtrl = () => native.terminalCtrl();
export const terminalAlt = () => native.terminalAlt();
/** Las direcciones web que se ven en la terminal (la más reciente al final). */
export const terminalLinks = (): string[] => {
  try {
    return JSON.parse(native.terminalLinks()) as string[];
  } catch {
    return [];
  }
};
export const terminalClose = (distro: string) => native.terminalClose(distro);
export const linuxRun = (script: string, shareStorage: boolean, seconds: number) => native.linuxRun(script, shareStorage, seconds);
export const terminalPaste = (text: string) => native.terminalPaste(text);
export const agentStart = (id: string, script: string, shareStorage: boolean) => native.agentStart(id, script, shareStorage);
export const agentSend = (id: string, line: string) => native.agentSend(id, line);
export const agentSendRaw = (id: string, text: string) => native.agentSendRaw(id, text);
export const agentRunning = (id: string) => native.agentRunning(id);
export const agentStop = (id: string) => native.agentStop(id);
export const cliInstalled = (id: string) => native.cliInstalled(id);
export const agyPrepare = (workspace: string | null = null) => native.agyPrepare(workspace);
export const agyHasToken = () => native.agyHasToken();
export const agyLogout = () => native.agyLogout();
/** `dataHome`: carpeta de datos de la cuenta de la terminal (spec 002); null o nada, la de la app. */
export const openCodeStart = (shareStorage: boolean, dataHome: string | null = null) => native.openCodeStart(shareStorage, dataHome);
export const openCodeStatus = () => native.openCodeStatus();
export const openCodeStop = () => native.openCodeStop();
export const openCodeConfig = (json: string) => native.openCodeConfig(json);
export const addAgentListener = (listener: (event: AgentEvent) => void) => native.addListener('onAgent', listener);
export const terminalQueue = (key: string, text: string) => native.terminalQueue(key, text);
export const terminalFloat = (distro: string, shareStorage: boolean) => native.terminalFloat(distro, shareStorage);
export const terminalUnfloat = () => native.terminalUnfloat();
export const TerminalView = requireNativeView<ViewProps & { distro: string; shareStorage: boolean; textSize?: number }>('PyroHornsTerminal');
