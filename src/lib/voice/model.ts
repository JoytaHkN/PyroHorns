/**
 * Modelos de voz (P25, P39): whisper.cpp con los modelos multilingües «base» y, opcional, «small», cuantizados a 5 bits
 * (MIT, OpenAI Whisper). Se descargan una vez desde el repositorio oficial de ggml y se verifican por huella.
 * Después, el reconocimiento funciona sin conexión; el audio nunca sale del teléfono.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { fileSha256 } from '@pyrohorns/llama';
import { downloadWithProgress } from '../transfer';
import { keepWorking } from '@/lib/background';
import { plainPath } from '@/lib/model-files';
import { useSettings } from '@/store/settings';
import { dictationById } from '@/data/dictation';
import { puenteArchivos } from '@/desktop/fs/puente';
import { dictationInstalled, dictationModelDir } from './dictation-models';

export const VOICE_MODEL = {
  file: 'ggml-base-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
  bytes: 59707625,
  sha256: '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898',
  megabytes: 60,
} as const;

/** Opcional (P39-1): entiende mejor, ocupa más y tarda más. */
export const LARGE_VOICE_MODEL = {
  file: 'ggml-small-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
  bytes: 190085487,
  sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
  megabytes: 190,
} as const;

type VoiceModel = typeof VOICE_MODEL | typeof LARGE_VOICE_MODEL;

const voiceDir = () => new Directory(Paths.document, 'voice');
const modelFile = (model: VoiceModel) => new File(voiceDir(), model.file);

/** Ruta de un modelo para el motor nativo; sin indicar cuál, el que se usa al dictar. */
export function voiceModelPath(model: VoiceModel = dictationModel()): string {
  return decodeURI(plainPath(modelFile(model).uri));
}

/** Instalado solo si el tamaño coincide; la huella se comprueba al instalar. */
export function voiceModelInstalled(model: VoiceModel = VOICE_MODEL): boolean {
  const f = modelFile(model);
  return f.exists && f.size === model.bytes;
}

/** El grande si el usuario lo eligió y está instalado; si no, «base». */
export function dictationModel(): VoiceModel {
  return useSettings.getState().voiceLarge && voiceModelInstalled(LARGE_VOICE_MODEL) ? LARGE_VOICE_MODEL : VOICE_MODEL;
}

/** Descarga un modelo y comprueba tamaño y huella. Si no coincide, se borra y no se usa. */
export async function installVoiceModel(model: VoiceModel = VOICE_MODEL): Promise<void> {
  voiceDir().create({ idempotent: true, intermediates: true });
  const file = modelFile(model);
  if (file.exists) file.delete();
  const done = keepWorking('Descargando la voz…');
  let digest: string;
  try {
    if (!(await downloadWithProgress(model.url, voiceModelPath(model), `Descargando la voz de dictado (${model.megabytes} MB)`, model.bytes))) throw new Error('La descarga se canceló.');
    digest = await fileSha256(voiceModelPath(model));
  } finally {
    done();
  }
  if (file.size !== model.bytes || digest !== model.sha256) {
    file.delete();
    throw new Error('La voz descargada no coincide con la huella esperada; se borró y no se usará.');
  }
}

export function removeVoiceModel(model: VoiceModel = VOICE_MODEL): void {
  const file = modelFile(model);
  if (file.exists) file.delete();
}

/** P48: el modelo de dictado elegido (canary, parakeet o moonshine) si está instalado; si no, null y se usa whisper. */
export function chosenDictation(): string | null {
  const id = useSettings.getState().dictation;
  return id && dictationById(id) && dictationInstalled(id) ? id : null;
}

/** Lo que recibe el módulo nativo para dictar: la carpeta del modelo elegido o el archivo de whisper. */
export const dictationPath = (): string => {
  const id = chosenDictation();
  return id ? dictationModelDir(id) : voiceModelPath();
};

/** Nombre corto del modelo con el que se dicta, para los informes. */
export const dictationName = (): string => chosenDictation() ?? (dictationModel() === VOICE_MODEL ? 'base' : 'small');

/** ¿Se puede dictar? En el teléfono basta whisper; en el computador solo se dicta con Canary (P087, fase 4b). */
export const dictadoListo = (): boolean => (puenteArchivos() ? chosenDictation() !== null : voiceModelInstalled());

/** Qué instalar cuando falta el modelo de dictado. */
export const dictadoFalta = (): string =>
  puenteArchivos() ? 'Instala Canary en Perfil → Voz y dictado (una vez, 154 MB).' : 'Instálala en Perfil → Voz y dictado (una vez, 60 MB).';
