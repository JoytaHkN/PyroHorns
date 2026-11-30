/** Voces de PyroHorns en el teléfono (P47): dónde están, cómo se instalan y cómo se borran. */
import { BUNDLED_VOICE, type AppVoice, type RemoteFile } from '@/data/voices';
import {
  addDownloadListener,
  downloadFile,
  fileSha256,
  fileSize,
  voiceDelete,
  voiceExtract,
  voiceMove,
  voicesDir,
} from '@pyrohorns/llama';

export const appVoiceDir = (id: string) => `${voicesDir()}/${id}`;
/** Datos de pronunciación (espeak-ng), comunes a todas las voces; salen del paquete incluido. */
export const pronunciationDir = () => `${voicesDir()}/espeak-ng-data`;

export const appVoiceInstalled = (id: string): boolean =>
  fileSize(`${appVoiceDir(id)}/model.onnx`) > 0 && fileSize(`${appVoiceDir(id)}/tokens.txt`) > 0;

let preparing: Promise<void> | null = null;

/** Descomprime la voz incluida la primera vez (unos segundos). */
export function ensureBundledVoice(): Promise<void> {
  preparing ??= (async () => {
    if (appVoiceInstalled(BUNDLED_VOICE) && fileSize(`${pronunciationDir()}/phontab`) > 0) return;
    await voiceExtract(`asset:voices/${BUNDLED_VOICE}.tar.bz2`, appVoiceDir(BUNDLED_VOICE), pronunciationDir());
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

export async function installAppVoice(voice: AppVoice, events: InstallEvents): Promise<void> {
  await ensureBundledVoice();
  const source = voice.source;
  const dir = appVoiceDir(voice.id);
  if (source.kind === 'archive') {
    const archive = `${voicesDir()}/${voice.id}.tar.bz2`;
    events.target(archive);
    if (!(await fetchVerified(source, archive, (n) => events.progress(n, source.bytes), events.checking))) return;
    try {
      await voiceExtract(archive, dir, pronunciationDir());
    } finally {
      voiceDelete(archive);
    }
    return;
  }
  // Archivos sueltos: toman su nombre definitivo solo después de comprobarse los dos.
  const total = source.model.bytes + source.tokens.bytes;
  const parts = [
    { file: source.tokens, name: 'tokens.txt', before: 0 },
    { file: source.model, name: 'model.onnx', before: source.tokens.bytes },
  ];
  for (const part of parts) {
    const temp = `${dir}/${part.name}.nuevo`;
    events.target(temp);
    if (!(await fetchVerified(part.file, temp, (n) => events.progress(part.before + n, total), events.checking))) return;
  }
  for (const part of parts) voiceMove(`${dir}/${part.name}.nuevo`, `${dir}/${part.name}`);
}

export function removeAppVoice(id: string): void {
  if (id !== BUNDLED_VOICE) voiceDelete(appVoiceDir(id));
}
