/** Fuera de Android no hay compartir cercano. */
export type { LocalSendEvent, LocalSendFile, LocalSendInfo, LocalSendOutgoing, LocalSendPeer } from './localsend.android';
import type { LocalSendEvent, LocalSendInfo, LocalSendOutgoing, LocalSendPeer } from './localsend.android';

export const localSendStart = (_alias: string, _dir: string): LocalSendInfo => {
  throw new Error('Compartir cerca solo funciona en Android.');
};
export const localSendStop = () => {};
export const localSendAnnounce = () => {};
export const localSendScan = () => {};
export const localSendAnswer = (_sessionId: string, _accept: boolean) => {};
export const localSendSend = (_peer: LocalSendPeer, _files: LocalSendOutgoing[]) => {};
export const localSendCancel = () => {};
export const onLocalSend = (_cb: (e: LocalSendEvent) => void) => ({ remove: () => {} });
