/** Acceso «PyroHorns Voz»: mini-app con otro paquete que abre solo el orbe (para el botón de huella de Huawei). */
import { requireNativeModule } from 'expo';

export type VoiceAccessStatus = 'unavailable' | 'missing' | 'outdated' | 'installed';
export type VoiceAccessInstall = 'unavailable' | 'permission' | 'launched';

const native = requireNativeModule<{ voiceAccessStatus(): VoiceAccessStatus; voiceAccessOffered(): number; installVoiceAccess(): VoiceAccessInstall }>('PyroHornsVoiceAccess');

export const voiceAccessStatus = (): VoiceAccessStatus => native.voiceAccessStatus();
export const voiceAccessOffered = (): number => native.voiceAccessOffered();
export const installVoiceAccess = (): VoiceAccessInstall => native.installVoiceAccess();
