/** Artefactos: páginas y dibujos que escribió un modelo, guardados como archivos para volver a abrirlos. */
import { Directory, File, Paths } from 'expo-file-system';
import { artifactName, isArtifact } from './artifact-name';

export { isArtifact };

const folder = () => {
  const dir = new Directory(Paths.document, 'artefactos');
  dir.create({ idempotent: true, intermediates: true });
  return dir;
};

export interface Artifact {
  file: string;
  name: string;
  modified: number;
}

export function listArtifacts(): Artifact[] {
  return folder()
    .list()
    .filter((f): f is File => f instanceof File && f.name.endsWith('.html'))
    .map((f) => ({ file: f.name, name: decodeURIComponent(f.name).replace(/\.html$/, ''), modified: f.modificationTime ?? 0 }))
    .sort((a, b) => b.modified - a.modified);
}

/** Guarda el código (el mismo no se duplica) y devuelve el nombre del archivo. */
export function saveArtifact(code: string): string {
  const base = artifactName(code);
  const dir = folder();
  for (let n = 1; ; n++) {
    const file = new File(dir, `${base}${n > 1 ? ` ${n}` : ''}.html`);
    if (file.exists && file.textSync() !== code) continue;
    if (!file.exists) file.writeSync(code);
    return file.name;
  }
}

export const readArtifact = (file: string): Promise<string> => new File(folder(), file).text();
export const deleteArtifact = (file: string): void => new File(folder(), file).delete();
