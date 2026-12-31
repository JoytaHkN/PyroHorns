/**
 * P061 (A): la página de una cita del cuaderno. El PDF se guarda junto a la materia al subirlo (`materia-import.ts`); aquí se busca y
 * se dibuja la página como imagen (en la caché) para verla con el visor de imágenes.
 */
import { ocrClose, pdfRenderPage } from '@pyrohorns/llama';
import { Directory, File, Paths } from 'expo-file-system';
import { folderName } from './materia';
import { plainPath } from './model-files';

/** La copia del PDF de una fuente del cuaderno, o null si no se guardó (subido antes de P061 o desde otra parte). */
export function archivoDeFuente(library: string, docName: string): File | null {
  if (!/\.pdf$/i.test(docName)) return null;
  try {
    const file = new File(new Directory(Paths.document, 'materia', folderName(library)), docName.replace(/[\\/:*?"<>|]+/g, ' '));
    return file.exists ? file : null;
  } catch {
    return null;
  }
}

/** Nombre del PNG de una página en la caché (sin caracteres raros). */
export const nombrePagina = (library: string, docName: string, page: number): string =>
  `${`${library}-${docName}`.replace(/[^\w.-]+/g, '_').slice(0, 80)}-p${page}.png`;

/** Dibuja la página (desde 1) y devuelve su dirección `file://` para el visor. Reutiliza la ya dibujada. */
export async function imagenDePagina(library: string, docName: string, page: number): Promise<string> {
  const pdf = archivoDeFuente(library, docName);
  if (!pdf) throw new Error('No tengo guardado este PDF: vuelve a subirlo al cuaderno para poder abrir sus páginas.');
  const dir = new Directory(Paths.cache, 'citas');
  dir.create({ idempotent: true, intermediates: true });
  const out = new File(dir, nombrePagina(library, docName, page));
  if (out.exists) return out.uri;
  try {
    await pdfRenderPage(pdf.uri, page - 1, plainPath(out.uri), 1600);
  } finally {
    void ocrClose().catch(() => {});
  }
  return out.uri;
}
