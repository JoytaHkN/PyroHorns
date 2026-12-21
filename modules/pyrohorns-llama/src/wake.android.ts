/** Servicio en primer plano de la palabra de activación (ver PyroHornsWake.kt). La escucha la hace `lib/wake-word.ts`. */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{ wakeStart(): boolean; wakeStop(): void; wakeWanted(): boolean; wakeRunning(): boolean; openOrb(): boolean }>('PyroHornsWake');

export const wakeStart = (): boolean => native.wakeStart();
export const wakeStop = (): void => native.wakeStop();
export const wakeWanted = (): boolean => native.wakeWanted();
export const wakeRunning = (): boolean => native.wakeRunning();
export const openOrb = (): boolean => native.openOrb();
