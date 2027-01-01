/**
 * Voz de salida. Por defecto, las voces de PyroHorns (sherpa-onnx dentro de la app, sin internet; P47). También las del
 * teléfono (expo-speech), que se usan si la propia falla y en el visor web.
 */
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { BUNDLED_VOICE, appVoiceById, speakerOf } from '@/data/voices';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { puenteArchivos } from '@/desktop/fs/puente';
import { useSettings } from '@/store/settings';
import { voiceSpeak, voiceStop, voiceWarm } from '@pyrohorns/llama';
import { appVoiceDir, appVoiceInstalled, ensureBundledVoice, pronunciationDir } from './app-voices';
import { splitSentences } from './sentences';
import { speechChunks, toSpeech } from './text';
import { ownVoiceChoice, spanishVoices, SYSTEM_VOICE, type VoiceOption } from './voices';

// Cambia al detener: lo que aún no había empezado ya no suena.
let epoch = 0;
/** Voces propias que fallaron en esta sesión: no se reintentan en cada frase (compilación 164: 204 intentos). */
const broken = new Set<string>();

/** Las voces propias las leen el teléfono (Android) y la app del computador; el visor web suelto usa las del navegador. */
export const hasOwnVoices = () => Platform.OS === 'android' || puenteArchivos() !== null;

/** La voz de PyroHorns que toca leer (en Android siempre una propia desde el 2026-11-30); null en el visor web. */
export const chosenAppVoice = () => (hasOwnVoices() ? ownVoiceChoice(useSettings.getState().speechVoice) : null);

function systemSpeak(text: string, voice: string | null, onEnd?: () => void): void {
  const { speechRate, speechPitch } = useSettings.getState();
  const options = {
    language: 'es',
    voice: voice && voice !== SYSTEM_VOICE && !voice.startsWith('app:') ? voice : undefined,
    rate: speechRate,
    pitch: speechPitch,
  };
  Speech.speak(text, onEnd ? { ...options, onDone: onEnd, onStopped: onEnd, onError: onEnd } : options);
}

/** La voz propia que se puede usar: la elegida, o la incluida si aquella falta o falló; null si ninguna sirve. */
function usableAppVoice(choice: { id: string; speaker: number }): { id: string; sid: number } | null {
  for (const id of [choice.id, BUNDLED_VOICE]) {
    const voice = appVoiceById(id);
    if (!voice || broken.has(id) || (id !== BUNDLED_VOICE && !appVoiceInstalled(id))) continue;
    return { id, sid: speakerOf(voice, id === choice.id ? choice.speaker : -1).sid };
  }
  return null;
}

async function appSpeak(text: string, choice: { id: string; speaker: number }, onEnd?: () => void): Promise<void> {
  const mine = epoch;
  const { speechRate, speechPitch } = useSettings.getState();
  let using: { id: string; sid: number } | null = null;
  try {
    await ensureBundledVoice();
    if (mine !== epoch) return onEnd?.();
    using = usableAppVoice(choice);
    if (!using) {
      if (mine === epoch) systemSpeak(text, null, onEnd);
      return;
    }
    await voiceSpeak(appVoiceDir(using.id), pronunciationDir(), text, using.sid, speechRate, speechPitch);
    onEnd?.();
  } catch (e) {
    // Se anota una vez por voz, con el error completo, y no se vuelve a intentar hasta reabrir la app.
    const id = using?.id ?? BUNDLED_VOICE;
    if (!broken.has(id)) diag('voz', 'propia_fallo', { voz: id, error: errorSummary(e) });
    broken.add(id);
    if (mine === epoch) systemSpeak(text, null, onEnd);
    else onEnd?.();
  }
}

/** Carga la voz propia mientras se escucha, para que la primera frase no espere. Si falla, la lectura ya lo trata. */
export async function warmSpeech(): Promise<void> {
  const choice = chosenAppVoice();
  if (!choice) return;
  try {
    await ensureBundledVoice();
    const using = usableAppVoice(choice);
    if (using) voiceWarm(appVoiceDir(using.id), pronunciationDir());
  } catch (e) {
    diag('voz', 'precalentar_fallo', { error: errorSummary(e) });
  }
}

function say(text: string, onEnd?: () => void): void {
  const app = chosenAppVoice();
  if (!app) return systemSpeak(text, useSettings.getState().speechVoice, onEnd);
  const chunks = speechChunks(text);
  // `onEnd` (el modo de voz espera a que termine la frase) solo con el último trozo.
  chunks.forEach((chunk, i) => void appSpeak(chunk, app, i === chunks.length - 1 ? onEnd : undefined));
}

export function stopSpeaking(): void {
  epoch++;
  void Speech.stop();
  if (hasOwnVoices()) voiceStop();
}

export function speakText(text: string): void {
  const clean = toSpeech(text);
  if (!clean) return;
  stopSpeaking();
  // Por frases: la voz propia genera cada una entera antes de que suene, así empieza sin esperar a todo el texto.
  for (const sentence of splitSentences(clean, true)) say(sentence);
}

/** Añade una frase a la cola de lectura (modo de voz); `onEnd` al terminar, cortarse o fallar. */
export function queueSpeech(text: string, onEnd: () => void): void {
  const clean = toSpeech(text);
  if (!clean) return onEnd();
  say(clean, onEnd);
}

/** Voces en español del teléfono; vacía si no hay o no se pueden leer. */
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
