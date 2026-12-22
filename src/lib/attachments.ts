/** Adjuntos del chat del Taller: se copian al proyecto y se le dice al agente dónde están (los lee con sus herramientas). */
export const ATTACH_DIR = '.pyrohorns/adjuntos';

/** Carpeta del proyecto como la ve el teléfono (la ruta de Debian `/workspace/…` vive en la carpeta de Linux de la app). */
export function hostPath(projectPath: string, workspace: string): string {
  return projectPath.startsWith('/workspace') ? `${workspace}${projectPath.slice('/workspace'.length)}` : projectPath;
}

const safeName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '').slice(-80) || 'archivo';

/** Nombre único dentro de la carpeta de adjuntos. */
export const attachName = (name: string, stamp: number) => `${stamp}-${safeName(name)}`;

/** El mensaje con la lista de adjuntos al final. */
export function withAttachments(text: string, names: string[]): string {
  if (!names.length) return text;
  const list = names.map((n) => `${ATTACH_DIR}/${n}`).join('\n');
  return `${text.trim() || 'Mira lo que adjunto.'}\n\nArchivos adjuntos en el proyecto (ábrelos con tus herramientas; las imágenes se pueden ver):\n${list}`;
}

const ATTACH_HEADER = 'Archivos adjuntos en el proyecto (ábrelos con tus herramientas; las imágenes se pueden ver):';

/** Separa un mensaje enviado con `withAttachments`: el texto del usuario y las rutas (relativas al proyecto) de sus adjuntos. */
export function splitAttachments(text: string): { body: string; files: string[] } {
  const at = text.lastIndexOf(ATTACH_HEADER);
  if (at < 0) return { body: text, files: [] };
  const files = text
    .slice(at + ATTACH_HEADER.length)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!files.length || !files.every((f) => f.startsWith(`${ATTACH_DIR}/`))) return { body: text, files: [] };
  return { body: text.slice(0, at).trim(), files };
}

export const isImageFile = (name: string): boolean => /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(name);

/** Lo que se eligió con «Archivo» en el chat: las imágenes van al modelo de visión y el resto se lee como documento. */
export function splitPicked<T extends { name: string }>(files: T[]): { images: T[]; documents: T[] } {
  const images = files.filter((f) => isImageFile(f.name));
  return { images, documents: files.filter((f) => !images.includes(f)) };
}
