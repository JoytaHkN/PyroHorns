/** v1 etapa 4a: Linux (Alpine con proot) y la terminal de Termux. Módulo nativo aparte del motor. */
import { requireNativeModule, requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

interface Native {
  linuxState(distro: string): { supported: boolean; installed: boolean; workspace: string };
  linuxRun(script: string, shareStorage: boolean, seconds: number): Promise<string>;
  terminalPaste(text: string): void;
  terminalQueue(key: string, text: string): void;
  terminalFloat(distro: string, shareStorage: boolean): Promise<'ok' | 'permiso'>;
  terminalUnfloat(): Promise<void>;
  linuxInstall(distro: string, archive: string): Promise<void>;
  terminalWrite(text: string): void;
  terminalCtrl(): boolean;
  terminalClose(distro: string): void;
}

const native = requireNativeModule<Native>('PyroHornsTerminal');

export const linuxState = (distro = 'alpine') => native.linuxState(distro);
export const linuxInstall = (distro: string, archive: string) => native.linuxInstall(distro, archive);
export const terminalWrite = (text: string) => native.terminalWrite(text);
export const terminalCtrl = () => native.terminalCtrl();
export const terminalClose = (distro: string) => native.terminalClose(distro);
export const linuxRun = (script: string, shareStorage: boolean, seconds: number) => native.linuxRun(script, shareStorage, seconds);
export const terminalPaste = (text: string) => native.terminalPaste(text);
export const terminalQueue = (key: string, text: string) => native.terminalQueue(key, text);
export const terminalFloat = (distro: string, shareStorage: boolean) => native.terminalFloat(distro, shareStorage);
export const terminalUnfloat = () => native.terminalUnfloat();
export const TerminalView = requireNativeView<ViewProps & { distro: string; shareStorage: boolean }>('PyroHornsTerminal');
