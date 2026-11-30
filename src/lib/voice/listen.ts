/** Escucha con el micrófono y devuelve lo dicho en español (whisper.cpp, sin conexión). */
import { contactIndex, contactNames, discardListening, listenOnce, requestMicrophonePermission, stopListening, transcribeLast } from '@pyrohorns/llama';
import { hasStrongContact, type ContactEntry } from '@/lib/assistant/contact-search';
import { diag, diagText } from '@/lib/diag-log';
import { VOICE_MODEL, chosenDictation, dictationPath, voiceModelInstalled, voiceModelPath } from './model';
import { needsContactCheck, pickByContacts } from './names';
import { cleanTranscript } from './text';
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
  const first = await listenOnce(dictationPath(), THREADS, MAX_SECONDS, silenceSeconds, whisperPrompt(names));
  const raw = await checkNames(first, names);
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

/** Con Canary, Parakeet o Moonshine, repasa con whisper base lo que parece un nombre que no está en la agenda (P48). */
async function checkNames(raw: string, names: string[]): Promise<string> {
  const heard = cleanTranscript(raw);
  if (!heard || !chosenDictation() || !voiceModelInstalled(VOICE_MODEL)) return raw;
  try {
    const index = JSON.parse(await contactIndex()) as ContactEntry[];
    // Un parecido de una o dos letras no basta: justo ahí falla el modelo y whisper suele acertar.
    const has = (name: string) => hasStrongContact(name, index);
    if (!needsContactCheck(heard, has)) return raw;
    const other = cleanTranscript(await transcribeLast(voiceModelPath(VOICE_MODEL), THREADS, whisperPrompt(names)));
    const picked = pickByContacts(heard, other, has);
    diag('voz', 'repaso', { cambiado: picked !== heard });
    return picked === heard ? raw : picked;
  } catch (e) {
    diag('voz', 'repaso_fallo', { error: e instanceof Error ? e.message : 'desconocido' });
    return raw; // sin permiso de contactos o sin repaso: vale lo oído
  }
}
