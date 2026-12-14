/**
 * Sincronizar las notas con una nube (Drive, OneDrive o Dropbox) usando rclone dentro de Debian, como Nubes. Un solo archivo `PyroHorns/notas.json`
 * en la nube con todas las notas; cada lado se queda con la versión más nueva de cada nota. Para no resucitar lo que borraste (ni borrar lo que
 * editaste), se recuerda qué había la última vez (`base`: id → fecha de edición). Puro: el cruce y las órdenes.
 */
import type { AgendaItem } from '@/types/chat';
import type { CloudId } from './nubes';

export type Base = Record<string, number>;

const stamp = (n: AgendaItem): number => n.updatedAt ?? n.createdAt;

export interface Merged {
  /** Todo lo que queda (lo que se sube). */
  all: AgendaItem[];
  /** Notas de la nube que hay que guardar en el teléfono (nuevas o más recientes). */
  save: AgendaItem[];
  /** Notas que alguien borró en la otra punta y no tocaste desde entonces. */
  remove: string[];
  base: Base;
}

/** Cruza las notas del teléfono con las de la nube. */
export function mergeNotes(local: AgendaItem[], remote: AgendaItem[], base: Base): Merged {
  const l = new Map(local.filter((n) => n.kind === 'note').map((n) => [n.id, n]));
  const r = new Map(remote.filter((n) => n.kind === 'note').map((n) => [n.id, n]));
  const all: AgendaItem[] = [];
  const save: AgendaItem[] = [];
  const remove: string[] = [];
  for (const id of new Set([...l.keys(), ...r.keys()])) {
    const a = l.get(id);
    const b = r.get(id);
    const seen = base[id];
    if (a && b) {
      if (stamp(b) > stamp(a)) {
        all.push(b);
        save.push(b);
      } else all.push(a);
    } else if (a) {
      // Solo en el teléfono: si ya estaba en la última sincronización, la borraron en la nube.
      if (seen !== undefined && stamp(a) <= seen) remove.push(id);
      else all.push(a);
    } else if (b) {
      // Solo en la nube: si ya estaba, la borraste aquí; si no, es nueva.
      if (seen !== undefined && stamp(b) <= seen) continue;
      all.push(b);
      save.push(b);
    }
  }
  return { all, save, remove, base: Object.fromEntries(all.map((n) => [n.id, stamp(n)])) };
}

interface File {
  v: 1;
  notes: AgendaItem[];
}

export const serialize = (notes: AgendaItem[]): string => JSON.stringify({ v: 1, notes } satisfies File);

/** Lee lo que hay en la nube; null si no es un archivo de notas (nunca lanza). */
export function parseRemote(json: string): AgendaItem[] | null {
  try {
    const d = JSON.parse(json) as Partial<File>;
    if (d.v !== 1 || !Array.isArray(d.notes)) return null;
    return d.notes.filter((n): n is AgendaItem => !!n && typeof n.id === 'string' && n.kind === 'note' && typeof n.text === 'string' && typeof n.createdAt === 'number');
  } catch {
    return null;
  }
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const head = 'exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive';
export const REMOTE_DIR = 'PyroHorns';
export const REMOTE_FILE = 'notas.json';
export const LOCAL_DOWN = '.nubes/notas-nube.json';
export const LOCAL_UP = '.nubes/notas-subir.json';

/** Trae el archivo de la nube (si no existe, deja el lugar vacío). */
export const downloadScript = (cloud: CloudId) =>
  `${head} && command -v rclone >/dev/null && mkdir -p /workspace/.nubes && rm -f /workspace/${LOCAL_DOWN} && ` +
  `{ rclone lsf ${quote(`${cloud}:${REMOTE_DIR}`)} 2>/dev/null | grep -qx ${REMOTE_FILE} && rclone copyto ${quote(`${cloud}:${REMOTE_DIR}/${REMOTE_FILE}`)} /workspace/${LOCAL_DOWN}; true; }`;

/** Sube el archivo ya cruzado. */
export const uploadScript = (cloud: CloudId) => `${head} && rclone mkdir ${quote(`${cloud}:${REMOTE_DIR}`)} && rclone copyto /workspace/${LOCAL_UP} ${quote(`${cloud}:${REMOTE_DIR}/${REMOTE_FILE}`)}`;

/** Un fallo de rclone, en palabras. */
export function syncError(output: string): string {
  if (/didn't find section|no remote|config/i.test(output)) return 'La nube no está conectada: conéctala en Nubes.';
  if (/403|insufficient|scope|read.?only|permission/i.test(output)) return 'La nube se conectó en solo lectura: ciérrala en Nubes y vuelve a iniciar sesión sin «solo lectura».';
  if (/quota|storage/i.test(output)) return 'No hay espacio en la nube.';
  return output.split('\n').slice(-2).join(' ').slice(0, 160) || 'No se pudo sincronizar.';
}
