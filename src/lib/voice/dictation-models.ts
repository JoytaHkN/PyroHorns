/** Modelos de dictado de sherpa-onnx en el teléfono (P48): dónde están, cómo se instalan y cómo se borran. */
import { dictationById, dictationStamp, type DictationModel } from '@/data/dictation';
import { addDownloadListener, dictationDir, dictationExtract, downloadFile, fileSha256, fileSize, voiceDelete } from '@pyrohorns/llama';
import type { InstallEvents } from './app-voices';

export const dictationModelDir = (id: string) => `${dictationDir()}/${id}`;

/** Instalado si la descompresión terminó con el paquete actual del catálogo. */
export function dictationInstalled(id: string): boolean {
  const model = dictationById(id);
  const dir = dictationModelDir(id);
  return !!model && fileSize(`${dir}/tokens.txt`) > 0 && fileSize(`${dir}/fuente-${dictationStamp(model)}`) >= 0;
}

export async function installDictation(model: DictationModel, events: InstallEvents): Promise<void> {
  const archive = `${dictationDir()}/${model.id}.tar.bz2`;
  events.target(archive);
  const off = addDownloadListener((e) => {
    if (e.path === archive) events.progress(e.done, model.source.bytes);
  });
  try {
    if (!(await downloadFile(model.source.url, archive))) return;
  } finally {
    off();
  }
  events.checking();
  try {
    if (fileSize(archive) !== model.source.bytes || (await fileSha256(archive)) !== model.source.sha256) {
      throw new Error('El modelo descargado no coincide con la huella esperada; se borró y no se usará.');
    }
    await dictationExtract(archive, dictationModelDir(model.id), model.kind, dictationStamp(model));
  } finally {
    voiceDelete(archive);
  }
}

export function removeDictation(id: string): void {
  voiceDelete(dictationModelDir(id));
}
