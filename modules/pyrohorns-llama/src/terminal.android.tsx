/** v1 etapa 4a: Linux (Alpine con proot) y la terminal de Termux. Módulo nativo aparte del motor. */
import { requireNativeModule, requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

interface Native {
  linuxState(): { supported: boolean; installed: boolean };
  linuxInstall(archive: string): Promise<void>;
  terminalWrite(text: string): void;
  terminalCtrl(): boolean;
  terminalClose(): void;
}

const native = requireNativeModule<Native>('PyroHornsTerminal');

export const linuxState = () => native.linuxState();
export const linuxInstall = (archive: string) => native.linuxInstall(archive);
export const terminalWrite = (text: string) => native.terminalWrite(text);
export const terminalCtrl = () => native.terminalCtrl();
export const terminalClose = () => native.terminalClose();
export const TerminalView = requireNativeView<ViewProps & { shareStorage: boolean }>('PyroHornsTerminal');
