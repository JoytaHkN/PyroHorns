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
