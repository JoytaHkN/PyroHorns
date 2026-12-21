/** Fuera de Android no hay acceso de voz que instalar. */
export type VoiceAccessStatus = 'unavailable' | 'missing' | 'outdated' | 'installed';
export type VoiceAccessInstall = 'unavailable' | 'permission' | 'launched';

export const voiceAccessStatus = (): VoiceAccessStatus => 'unavailable';
export const installVoiceAccess = (): VoiceAccessInstall => 'unavailable';
export const voiceAccessOffered = (): number => 0;
