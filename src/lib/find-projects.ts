import { Directory, File } from 'expo-file-system';
import { SHARED_MODELS_DIR } from '@/lib/model-files';

export interface Project {
  name: string;
  /** Ruta dentro de Debian. */
  path: string;
}

/** Copia antigua de PyroHorns (singular); no debe volver a mostrarse como proyecto. */
const IGNORED_PROJECT_NAMES = new Set(['pyrohorn']);

/** Carpetas con git: las de la carpeta de trabajo de Linux y las de tus proyectos del teléfono. */
export function findProjects(workspace: string, share: boolean): Project[] {
  const out: Project[] = [];
  const scan = (uri: string, inside: string, depth: number) => {
    let entries: (Directory | File)[] = [];
    try {
      entries = new Directory(uri).list();
    } catch {
      return;
    }
    for (const e of entries) {
      if (!(e instanceof Directory) || e.name.startsWith('.') || out.length >= 80) continue;
      if (IGNORED_PROJECT_NAMES.has(e.name.toLowerCase())) continue;
      if (new Directory(e, '.git').exists) out.push({ name: e.name, path: `${inside}/${e.name}` });
      else if (depth > 0) scan(e.uri, `${inside}/${e.name}`, depth - 1);
    }
  };
  if (share) scan(`file://${SHARED_MODELS_DIR.slice(0, SHARED_MODELS_DIR.lastIndexOf('/'))}`, '/sdcard/IA/Proyectos', 1);
  if (workspace) scan(`file://${workspace}`, '/workspace', 1);
  return out;
}
