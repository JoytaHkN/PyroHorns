/** Artefactos fuera de Android: se guardan en el almacén del navegador o del escritorio. */
import { artifactName, isArtifact } from './artifact-name';

export { isArtifact };

export interface Artifact {
  file: string;
  name: string;
  modified: number;
}

const KEY = 'pyrohorns-artefactos';
type Stored = Record<string, { code: string; modified: number }>;
const read = (): Stored => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Stored;
  } catch {
    return {};
  }
};
const write = (data: Stored) => localStorage.setItem(KEY, JSON.stringify(data));

export const listArtifacts = (): Artifact[] =>
  Object.entries(read())
    .map(([file, a]) => ({ file, name: file.replace(/\.html$/, ''), modified: a.modified }))
    .sort((a, b) => b.modified - a.modified);

export function saveArtifact(code: string): string {
  const all = read();
  const base = artifactName(code);
  for (let n = 1; ; n++) {
    const file = `${base}${n > 1 ? ` ${n}` : ''}.html`;
    if (all[file] && all[file].code !== code) continue;
    if (!all[file]) write({ ...all, [file]: { code, modified: Date.now() } });
    return file;
  }
}

export const readArtifact = async (file: string): Promise<string> => read()[file]?.code ?? '';
export function deleteArtifact(file: string): void {
  const all = read();
  delete all[file];
  write(all);
}
