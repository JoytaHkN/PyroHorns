/** Voz del apartado «Idiomas»: oír la frase con la voz del teléfono y grabarte repitiéndola. */
import * as Speech from 'expo-speech';
import { listenOnce, requestMicrophonePermission } from '@pyrohorns/llama';
import { languageById } from '@/data/idiomas';
import type { SpeechLang } from '@/lib/pronounce';
import { LARGE_VOICE_MODEL, VOICE_MODEL, voiceModelInstalled, voiceModelPath } from '@/lib/voice/model';
import { stopMic } from '@/lib/voice/listen';

/** Lee `text` con la voz del idioma. `slow` baja la velocidad para oír cada sonido. Si el teléfono no tiene la voz, lo dice. */
export async function hear(text: string, lang: SpeechLang, slow = false): Promise<string | null> {
  const locale = languageById(lang)!.locale;
  const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  const prefix = locale.split('-')[0]!;
  if (voices.length && !voices.some((v) => v.language.toLowerCase().startsWith(prefix))) {
    return `Tu teléfono no tiene voz en ${languageById(lang)!.name.toLowerCase()}. Instálala en Ajustes del teléfono → Texto a voz.`;
  }
  Speech.stop();
  Speech.speak(text, { language: locale, rate: slow ? 0.6 : 0.95 });
  return null;
}

export const stopHearing = () => Speech.stop();

/** El micrófono es uno: dos tarjetas no pueden escuchar a la vez. */
let listening = false;

/** Whisper (multilingüe) con el idioma que se estudia; el grande si está instalado. Sin pista: así no se «ayuda» al reconocedor. */
export async function sayIt(lang: SpeechLang): Promise<string> {
  if (listening) throw new Error('Ya estoy escuchando otra: termina esa primero.');
  if (!voiceModelInstalled()) throw new Error('Falta la voz de dictado: instálala en Ajustes → Voz y asistente.');
  if (!(await requestMicrophonePermission())) throw new Error('Sin permiso de micrófono: concédelo en Ajustes del teléfono.');
  const model = voiceModelInstalled(LARGE_VOICE_MODEL) ? LARGE_VOICE_MODEL : VOICE_MODEL;
  listening = true;
  try {
    return await listenOnce(voiceModelPath(model), 4, 15, 1.8, '', lang);
  } finally {
    listening = false;
  }
}

export const stopSaying = () => stopMic();
