/**
 * Acceso «PyroHorns Voz» (mini-app con otro paquete que abre solo el orbe). Huawei no distingue dos iconos de un mismo paquete,
 * así que el botón de huella solo puede apuntar al orbe si es otra app. Android no instala apps sin confirmación: aquí se pide.
 */
import { installVoiceAccess, voiceAccessOffered, voiceAccessStatus, type VoiceAccessStatus } from '@pyrohorns/llama/src/voice-access';
import { Alert } from '@/components/dialog';

export type { VoiceAccessStatus };

export const voiceAccessText = (status: VoiceAccessStatus): { title: string; subtitle: string } => {
  switch (status) {
    case 'installed':
      return { title: 'Acceso de voz instalado', subtitle: 'En «Botón con sensor de huella» elige la app «PyroHorns Voz»: abrirá solo el orbe, sin la app completa.' };
    case 'outdated':
      return { title: 'Actualizar el acceso de voz', subtitle: 'Hay una versión nueva de «PyroHorns Voz». Toca para actualizarla (Android pedirá confirmar).' };
    case 'missing':
      return { title: 'Instalar acceso de voz', subtitle: 'Crea la app «PyroHorns Voz» para el botón de huella: abre solo el orbe. Android pedirá confirmar la instalación.' };
    default:
      return { title: 'Acceso de voz', subtitle: 'Esta compilación no lo incluye.' };
  }
};

/** Abre el instalador de Android (o el permiso previo). Devuelve el estado para que la pantalla lo vuelva a leer. */
export function installVoiceAccessFlow(): void {
  const result = installVoiceAccess();
  if (result === 'permission') {
    Alert.alert(
      'Permiso para instalar',
      'Android pide permitir a PyroHorns instalar apps. Activa «Permitir de esta fuente», vuelve y toca «Instalar acceso de voz» otra vez.',
    );
  } else if (result === 'unavailable') {
    Alert.alert('No disponible', 'Esta compilación no trae el acceso de voz.');
  }
}

export { voiceAccessOffered, voiceAccessStatus };
