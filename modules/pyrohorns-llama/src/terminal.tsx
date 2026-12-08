/** Fuera de Android no hay Linux. */
import type { ViewProps } from 'react-native';

export const linuxState = (_distro = 'alpine') => ({ supported: false, installed: false, workspace: '' });
export const linuxRun = async (_script: string, _shareStorage: boolean, _seconds: number): Promise<string> => {
  throw new Error('Solo en Android.');
};
export const terminalPaste = (_text: string) => {};
export const terminalQueue = (_key: string, _text: string) => {};
export const terminalFloat = async (_distro: string, _shareStorage: boolean): Promise<'ok' | 'permiso'> => 'permiso';
export const terminalUnfloat = async (): Promise<void> => {};
export const linuxInstall = async (_distro: string, _archive: string): Promise<void> => {
  throw new Error('Solo en Android.');
};
export const terminalWrite = (_text: string) => {};
export const terminalCtrl = () => false;
export const terminalClose = (_distro: string) => {};
export const TerminalView = (_props: ViewProps & { distro: string; shareStorage: boolean }) => null;
