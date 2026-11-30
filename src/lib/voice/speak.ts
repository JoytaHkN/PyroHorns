/** Voz de salida con la voz del sistema (expo-speech). No descarga nada y no necesita conexión. */
import * as Speech from 'expo-speech';
import { useSettings } from '@/store/settings';
import { toSpeech } from './text';
import { spanishVoices, type VoiceOption } from './voices';

/** Voz, velocidad y tono elegidos en Ajustes. Sin voz elegida, la del sistema para el español. */
function options() {
  const { speechVoice, speechRate, speechPitch } = useSettings.getState();
  return { language: 'es', voice: speechVoice ?? undefined, rate: speechRate, pitch: speechPitch };
}

export function speakText(text: string): void {
  const clean = toSpeech(text);
  if (!clean) return;
  Speech.stop();
  Speech.speak(clean, options());
}

/** Añade una frase a la cola de lectura (modo de voz); `onEnd` al terminar, cortarse o fallar. */
export function queueSpeech(text: string, onEnd: () => void): void {
  const clean = toSpeech(text);
  if (!clean) return onEnd();
  Speech.speak(clean, { ...options(), onDone: onEnd, onStopped: onEnd, onError: onEnd });
}

export const stopSpeaking = (): void => void Speech.stop();

/** Voces en español del teléfono que no necesitan internet; vacía si no hay o no se pueden leer. */
export async function listSpanishVoices(): Promise<VoiceOption[]> {
  try {
    return spanishVoices(await Speech.getAvailableVoicesAsync());
  } catch {
    return [];
  }
}

/** ¿Hay una voz en español instalada en el teléfono? */
export async function spanishVoiceAvailable(): Promise<boolean> {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    return voices.some((v) => (v.language ?? '').toLowerCase().startsWith('es'));
  } catch {
    return false;
  }
}
