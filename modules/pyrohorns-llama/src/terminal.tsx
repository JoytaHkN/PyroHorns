/** Fuera de Android no hay Linux. */
import type { ViewProps } from 'react-native';

export const linuxState = () => ({ supported: false, installed: false });
export const linuxInstall = async (_archive: string): Promise<void> => {
  throw new Error('Solo en Android.');
};
export const terminalWrite = (_text: string) => {};
export const terminalCtrl = () => false;
export const terminalClose = () => {};
export const TerminalView = (_props: ViewProps & { shareStorage: boolean }) => null;
