/** Voces de PyroHorns en el teléfono (P47): dónde están, cómo se instalan y cómo se borran. */
import { puenteArchivos } from '@/desktop/fs/puente';
import { APP_VOICES, BUNDLED_VOICE, appVoiceById, voiceStamp, type AppVoice, type RemoteFile } from '@/data/voices';
import { addDownloadListener, downloadFile, fileSha256, fileSize, voiceDelete, voiceExtract, voicePrune, voicesDir } from '@pyrohorns/llama';

export const appVoiceDir = (id: string) => `${voicesDir()}/${id}`;
/** Datos de pronunciación (espeak-ng), comunes a todas las voces; salen del paquete incluido. */
export const pronunciationDir = () => `${voicesDir()}/espeak-ng-data`;

/** Instalada solo si está completa y viene del paquete actual del catálogo (la marca la deja la descompresión). */
export function appVoiceInstalled(id: string): boolean {
  const voice = appVoiceById(id);
  const dir = appVoiceDir(id);
  return (
    !!voice &&
    fileSize(`${dir}/model.onnx`) > 0 &&
    fileSize(`${dir}/tokens.txt`) > 0 &&
    fileSize(`${dir}/fuente-${voiceStamp(voice)}`) >= 0
  );
}

let preparing: Promise<void> | null = null;

/**
 * Deja la voz incluida lista la primera vez (unos segundos) y borra lo que ya no vale: voces quitadas del catálogo,
 * paquetes de una versión anterior (las «-fp16» de la compilación 164) y descargas a medias.
 */
export function ensureBundledVoice(): Promise<void> {
  preparing ??= (async () => {
    voicePrune(APP_VOICES.map((v) => `${v.id}:${voiceStamp(v)}`));
    if (appVoiceInstalled(BUNDLED_VOICE) && fileSize(`${pronunciationDir()}/phontab`) > 0) return;
    const voice = appVoiceById(BUNDLED_VOICE)!;
    // En el computador no hay APK de donde sacarla: la primera vez se baja del catálogo (con su huella) y se descomprime igual.
    if (puenteArchivos()) return downloadAndExtract(voice, () => {}, () => {}, () => {});
    await voiceExtract(`asset:voices/${BUNDLED_VOICE}.tar.bz2`, appVoiceDir(BUNDLED_VOICE), pronunciationDir(), voiceStamp(voice));
  })().catch((e) => {
    preparing = null;
    throw e;
  });
  return preparing;
}

/** Descarga un archivo y comprueba su huella; false si se detuvo. Lo que no coincide se borra. */
async function fetchVerified(file: RemoteFile, dest: string, progress: (done: number) => void, checking: () => void) {
  const off = addDownloadListener((e) => {
    if (e.path === dest) progress(e.done);
  });
  try {
    if (!(await downloadFile(file.url, dest))) return false;
  } finally {
    off();
  }
  checking();
  if (fileSize(dest) !== file.bytes || (await fileSha256(dest)) !== file.sha256) {
    voiceDelete(dest);
    throw new Error('La voz descargada no coincide con la huella esperada; se borró y no se usará.');
  }
  return true;
}

export interface InstallEvents {
  /** Archivo que se descarga ahora (para poder detenerlo). */
  target: (path: string) => void;
  progress: (done: number, total: number) => void;
  checking: () => void;
}

async function downloadAndExtract(voice: AppVoice, target: (path: string) => void, progress: (done: number) => void, checking: () => void): Promise<void> {
  const archive = `${voicesDir()}/${voice.id}.tar.bz2`;
  target(archive);
  if (!(await fetchVerified(voice.source, archive, progress, checking))) return;
  try {
    await voiceExtract(archive, appVoiceDir(voice.id), pronunciationDir(), voiceStamp(voice));
  } finally {
    voiceDelete(archive);
  }
}

export async function installAppVoice(voice: AppVoice, events: InstallEvents): Promise<void> {
  await ensureBundledVoice();
  await downloadAndExtract(voice, events.target, (n) => events.progress(n, voice.source.bytes), events.checking);
}

export function removeAppVoice(id: string): void {
  if (id !== BUNDLED_VOICE) voiceDelete(appVoiceDir(id));
}
