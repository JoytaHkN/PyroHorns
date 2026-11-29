/** Escucha con el micrófono y devuelve lo dicho en español (whisper.cpp, sin conexión). */
import { contactNames, discardListening, listenOnce, requestMicrophonePermission, stopListening } from '@pyrohorns/llama';
import { diag, diagText } from '@/lib/diag-log';
import { voiceModelPath } from './model';
import { whisperPrompt } from './vocabulary';

/** Tiempo máximo de una frase (límite del búfer nativo) y silencio que la cierra (P26-B). */
const MAX_SECONDS = 30;
const SILENCE_SECONDS = 2.5;
// 4: con 6 entraban núcleos lentos y la transcripción variaba mucho (P37-4).
const THREADS = 4;
/** Contactos que se enseñan a whisper y a la corrección. */
const CONTACTS = 25;

export interface Heard {
  /** Transcripción tal como la devolvió whisper. */
  raw: string;
  /** Nombres de contactos usados como vocabulario. */
  names: string[];
}

/** El usuario cortó antes de que el micrófono llegara a abrirse. */
let stopped = false;

export async function listen(silenceSeconds = SILENCE_SECONDS): Promise<Heard> {
  stopped = false;
  if (!(await requestMicrophonePermission())) {
    throw new Error('Sin permiso de micrófono: concédelo en Ajustes del teléfono.');
  }
  const names = await contactNames(CONTACTS).catch(() => [] as string[]);
  if (stopped) return { raw: '', names };
  const started = Date.now();
  diag('voz', 'escuchar', { silencio: silenceSeconds, nombres: names.length });
  const raw = await listenOnce(voiceModelPath(), THREADS, MAX_SECONDS, silenceSeconds, whisperPrompt(names));
  // Incluye la grabación; el módulo nativo anota aparte cuánto duró la transcripción.
  diag('voz', 'texto', { ms: Date.now() - started, caracteres: raw.length });
  diagText('oido', raw);
  return { raw, names };
}

/** Termina la escucha actual: lo dicho hasta ahora se transcribe. */
export const stopMic = () => {
  stopped = true;
  return stopListening();
};

/** Corta y tira lo grabado: no se transcribe (P37-5). */
export const discardMic = () => {
  stopped = true;
  return discardListening();
};
