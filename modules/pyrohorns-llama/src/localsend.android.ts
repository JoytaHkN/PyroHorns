/** Compartir con dispositivos cercanos (protocolo LocalSend v2). Los sucesos llegan como líneas JSON. */
import { requireNativeModule } from 'expo';

export interface LocalSendInfo {
  alias: string;
  fingerprint: string;
  port: number;
  ip: string;
}
export interface LocalSendFile {
  id: string;
  name: string;
  size: number;
  fileType: string;
}
export type LocalSendEvent =
  | { type: 'device'; alias: string; ip: string; port: number; protocol: string; model: string; kind: string; fingerprint: string }
  | { type: 'request'; sessionId: string; alias: string; files: LocalSendFile[] }
  | { type: 'progress'; sessionId: string; name: string; done: number; size: number }
  | { type: 'received'; sessionId: string; name: string; path: string; size: number; alias: string }
  | { type: 'done'; sessionId: string; count: number; alias: string }
  | { type: 'cancelled'; sessionId: string; alias: string }
  | { type: 'sendProgress'; name: string; done: number; size: number; index: number; count: number }
  | { type: 'sendDone'; count: number }
  | { type: 'sendError'; message: string }
  | { type: 'scanDone' };
export interface LocalSendPeer {
  ip: string;
  port: number;
  protocol: string;
}
export interface LocalSendOutgoing {
  id: string;
  uri: string;
  name: string;
  size: number;
  type: string;
}

const native = requireNativeModule<{
  localSendStart(alias: string, dir: string): string;
  localSendStop(): void;
  localSendAnnounce(): void;
  localSendScan(): void;
  localSendAnswer(sessionId: string, accept: boolean): void;
  localSendSend(peer: string, files: string): void;
  localSendCancel(): void;
  addListener(event: 'onLocalSend', listener: (e: { json: string }) => void): { remove(): void };
}>('PyroHornsLocalSend');

export const localSendStart = (alias: string, dir: string): LocalSendInfo => JSON.parse(native.localSendStart(alias, dir)) as LocalSendInfo;
export const localSendStop = () => native.localSendStop();
export const localSendAnnounce = () => native.localSendAnnounce();
export const localSendScan = () => native.localSendScan();
export const localSendAnswer = (sessionId: string, accept: boolean) => native.localSendAnswer(sessionId, accept);
export const localSendSend = (peer: LocalSendPeer, files: LocalSendOutgoing[]) => native.localSendSend(JSON.stringify(peer), JSON.stringify(files));
export const localSendCancel = () => native.localSendCancel();
export const onLocalSend = (cb: (e: LocalSendEvent) => void) =>
  native.addListener('onLocalSend', (e) => {
    try {
      cb(JSON.parse(e.json) as LocalSendEvent);
    } catch {
      // línea dañada: se ignora
    }
  });
