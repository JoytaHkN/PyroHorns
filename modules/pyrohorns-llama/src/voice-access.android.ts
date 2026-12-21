/** Acceso «PyroHorns Voz»: mini-app con otro paquete que abre solo el orbe (para el botón de huella de Huawei). */
import { requireNativeModule } from 'expo';

export type VoiceAccessStatus = 'unavailable' | 'missing' | 'outdated' | 'installed';
export type VoiceAccessInstall = 'unavailable' | 'permission' | 'launched';

const native = requireNativeModule<{ voiceAccessStatus(): VoiceAccessStatus; installVoiceAccess(): VoiceAccessInstall }>('PyroHornsVoiceAccess');

export const voiceAccessStatus = (): VoiceAccessStatus => native.voiceAccessStatus();
export const installVoiceAccess = (): VoiceAccessInstall => native.installVoiceAccess();
