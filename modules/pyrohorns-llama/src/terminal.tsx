/** Fuera de Android no hay Linux. */
import type { ViewProps } from 'react-native';

export const linuxState = () => ({ supported: false, installed: false, workspace: '' });
export const linuxRun = async (_script: string, _shareStorage: boolean, _seconds: number): Promise<string> => {
  throw new Error('Solo en Android.');
};
export const terminalPaste = (_text: string) => {};
export const linuxInstall = async (_archive: string): Promise<void> => {
  throw new Error('Solo en Android.');
};
export const terminalWrite = (_text: string) => {};
export const terminalCtrl = () => false;
export const terminalClose = () => {};
export const TerminalView = (_props: ViewProps & { shareStorage: boolean }) => null;
