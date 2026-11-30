/**
 * Voces en español de PyroHorns (P47): modelos Piper leídos con sherpa-onnx dentro de la app. Licencias y atribución en
 * THIRD_PARTY_NOTICES.md. Elegidas por el usuario el 2026-11-30 tras escucharlas: davefx, sharvard (solo la voz de mujer)
 * y daniela. Variante normal (fp32): la «-fp16» de sherpa-onnx no carga en ONNX Runtime y la «-int8» tarda el doble.
 * Tamaños y huellas tomados de la publicación; si no coinciden, la voz no se instala.
 */
const RELEASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';

export interface RemoteFile {
  url: string;
  bytes: number;
  sha256: string;
}

/** Hablante dentro del modelo: `sid` es su número para sherpa-onnx. */
export interface Speaker {
  label: string;
  sid: number;
}

export interface AppVoice {
  id: string;
  name: string;
  /** Licencia de los datos de la voz, según su ficha. */
  license: string;
  /** Hablantes que se ofrecen (en sharvard, el hombre se descartó). */
  speakers: readonly Speaker[];
  megabytes: number;
  /** Aviso que se muestra en la lista. */
  note?: string;
  source: RemoteFile;
}

/** La que va dentro del APK (`scripts/fetch-voice-engine.sh` la mete al compilar). */
export const BUNDLED_VOICE = 'davefx';

export const APP_VOICES: readonly AppVoice[] = [
  {
    id: 'davefx',
    name: 'davefx · España',
    license: 'datos CC0',
    speakers: [{ label: 'hombre', sid: 0 }],
    megabytes: 67,
    source: {
      url: `${RELEASE}/vits-piper-es_ES-davefx-medium.tar.bz2`,
      bytes: 67184952,
      sha256: 'a3f6beb54a9cb893279f72978a22f807a4d9fc9c7848157b524d5cc7b7f58b22',
    },
  },
  {
    id: 'sharvard',
    name: 'sharvard · España',
    license: 'datos CC BY 3.0',
    speakers: [{ label: 'mujer', sid: 1 }],
    megabytes: 80,
    source: {
      url: `${RELEASE}/vits-piper-es_ES-sharvard-medium.tar.bz2`,
      bytes: 80318184,
      sha256: 'b30a7a83df0518f0ee1c7039506648cade99f1f9b498fc49ed2ced2e2536bb5a',
    },
  },
  {
    id: 'daniela',
    name: 'daniela · Argentina',
    license: 'datos CC BY-SA 4.0 · modelo base sin verificar',
    speakers: [{ label: 'mujer', sid: 0 }],
    megabytes: 116,
    note: 'Calidad alta pero lenta en este móvil: tarda casi lo que dura el audio en prepararlo.',
    source: {
      url: `${RELEASE}/vits-piper-es_AR-daniela-high.tar.bz2`,
      bytes: 115562134,
      sha256: '71cbf6b7f646ab74f3c51336151abef41e6c54467ac929ffdb19ed706a07dd7b',
    },
  },
];

export const appVoiceById = (id: string) => APP_VOICES.find((v) => v.id === id);

/** El hablante pedido si la voz lo ofrece; si no (p. ej. «sharvard» hombre, ya quitado), el primero de la voz. */
export function speakerOf(voice: AppVoice, sid: number): Speaker {
  return voice.speakers.find((s) => s.sid === sid) ?? voice.speakers[0]!;
}

/** Marca que deja la instalación: identifica el paquete exacto, para rehacer la voz si cambia (p. ej. de fp16 a normal). */
export const voiceStamp = (voice: AppVoice) => voice.source.sha256.slice(0, 16);
