/**
 * OpenCode en el PC (P101, fases 1 y 2): instalar el binario, guardar la llave de cada cuenta (cifrada con el llavero del sistema) y
 * saber dónde están los proyectos. El servidor lo arranca el núcleo (`desktop-tauri/src/opencode.rs`); la app lo usa igual que en el teléfono.
 */
import { OPENCODE_PC } from '@/data/opencode-pc';
import { desktop } from '@/lib/desktop';
import { fsAsync, fsSync, puenteArchivos, unir } from '@/desktop/fs/puente';

export interface InfoOpenCodePc {
  version: string;
  installed: boolean;
  os: 'linux' | 'windows' | 'macos';
  arch: string;
  projects: string;
  /** La carpeta de los proyectos como ruta del sistema (la que recibe OpenCode). */
  projectsPath: string;
}

/** ¿Esta app es la del computador (y no el teléfono ni el navegador suelto)? */
export const enPc = (): boolean => puenteArchivos() !== null;

export const infoOpenCodePc = (): InfoOpenCodePc | null => {
  if (!enPc()) return null;
  try {
    return fsSync<InfoOpenCodePc>('opencode_info', {});
  } catch {
    return null;
  }
};

/** Por qué no se puede instalar en este equipo (o null si se puede). */
export function noSePuedeInstalar(info: InfoOpenCodePc | null): string | null {
  if (!info) return 'Esto solo funciona en la app del computador.';
  if (info.os !== 'linux' && info.os !== 'windows') return 'OpenCode todavía no se instala desde aquí en este sistema.';
  if (info.arch !== 'x86_64') return 'OpenCode solo se instala en equipos de 64 bits x86 (no en ARM).';
  return null;
}

/** Baja OpenCode (con su huella) y lo deja listo. `progreso(hecho, total)` en bytes. */
export async function instalarOpenCodePc(progreso: (hecho: number, total: number) => void = () => {}): Promise<void> {
  const puente = puenteArchivos();
  const info = infoOpenCodePc();
  const motivo = noSePuedeInstalar(info);
  if (!puente || !info || motivo) throw new Error(motivo ?? 'Esto solo funciona en la app del computador.');
  if (info.installed) return;
  const paquete = OPENCODE_PC[info.os as 'linux' | 'windows'];
  const destino = unir(puente.paths.cache, `opencode-${info.version}.${paquete.ext}`);
  const uuid = `opencode-${Date.now()}`;
  const quitar = puente.onDownload((e) => {
    if (e.uuid === uuid) progreso(e.done, e.total || paquete.bytes);
  });
  try {
    await puente.fsDownload(paquete.url, destino, uuid, true);
  } finally {
    quitar();
  }
  const tam = fsSync<{ size: number }>('info', { path: destino }).size;
  const huella = await fsAsync<string>('digest', { path: destino, algo: 'SHA-256' });
  if (tam !== paquete.bytes || huella !== paquete.sha256) {
    await fsAsync('delete', { path: destino }).catch(() => undefined);
    throw new Error('OpenCode se descargó mal (no coincide con la huella esperada); se borró y no se usará.');
  }
  await fsAsync('opencode_extract', { archive: destino });
}

const nombreLlave = (cuenta: 'app' | 'terminal') => `opencode-llave-${cuenta}`;

/** La llave de opencode.ai de esa cuenta (guardada cifrada), o null. */
export const llaveOpenCodePc = (cuenta: 'app' | 'terminal'): string | null => desktop?.storeGet(nombreLlave(cuenta)) || null;

export const guardarLlaveOpenCodePc = (cuenta: 'app' | 'terminal', llave: string): void => desktop?.storeSet(nombreLlave(cuenta), llave.trim());

export const borrarLlaveOpenCodePc = (cuenta: 'app' | 'terminal'): void => desktop?.storeSet(nombreLlave(cuenta), '');

/** La carpeta de trabajo por defecto de OpenCode: `/workspace` en el Debian del teléfono; en el PC, `~/PyroHorns/proyectos`. */
export const carpetaTrabajoOpenCode = (): string => infoOpenCodePc()?.projectsPath ?? '/workspace';
