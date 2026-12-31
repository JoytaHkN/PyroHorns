/**
 * P057: eliminar un proyecto del Taller (decidido por el usuario: «1 papelera de 7 días, 2 zip + nombre + huella o PIN + 10 s,
 * 3 las conversaciones se van con el proyecto y vuelven si se recupera, 4 el consumo se conserva»).
 *
 * La papelera no mueve la carpeta (mover carpetas con git dentro de PRoot puede dejar enlaces rotos): el proyecto queda marcado y
 * oculto, con sus conversaciones, y a los 7 días se borra de verdad. Solo se eliminan proyectos de /workspace, nunca carpetas del
 * teléfono (como «APK IA»). Aquí, puro: reglas, órdenes de Debian y lectura de sus salidas.
 */

export const DIAS_PAPELERA = 7;
const DIA = 24 * 60 * 60 * 1000;

export interface EnPapelera {
  path: string;
  name: string;
  /** Cuándo se envió a la papelera (ms). */
  at: number;
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** ¿Se puede eliminar desde la app? Solo carpetas dentro de /workspace (al menos un nivel abajo), sin «..» ni rutas raras. */
export function eliminable(path: string): boolean {
  if (!/^\/workspace\/[^/]/.test(path) || /[\0\n]/.test(path)) return false;
  const partes = path.split('/').filter(Boolean);
  return partes.length >= 2 && !partes.some((p) => p === '..' || p === '.');
}

/** Cuántos días le quedan en la papelera (redondeando hacia arriba; 0 = toca borrarlo). */
export function diasRestantes(e: EnPapelera, now: number): number {
  return Math.max(0, Math.ceil((e.at + DIAS_PAPELERA * DIA - now) / DIA));
}

/** Los que ya cumplieron los 7 días. */
export const vencidos = (lista: readonly EnPapelera[], now: number): EnPapelera[] => lista.filter((e) => now >= e.at + DIAS_PAPELERA * DIA);

/** Borra de verdad (solo rutas eliminables; si no, la orden falla sin tocar nada). */
export function borrarScript(path: string): string {
  if (!eliminable(path)) return `echo ${quote(`No se borra: ${path}`)}; exit 1`;
  return `exec 2>&1 </dev/null; rm -rf -- ${quote(path)} && echo BORRADO`;
}

export interface InfoProyecto {
  archivos: number;
  kb: number;
  /** Archivos cambiados sin commit. */
  cambios: number;
  /** Commits que no están en GitHub; null si la rama no tiene remoto que seguir. */
  sinSubir: number | null;
  /** «dueño/nombre» si el remoto `origin` es de GitHub. */
  repo: string | null;
}

/** Cuenta lo que hay en el proyecto: archivos, tamaño, cambios sin commit, commits sin subir y su repositorio de GitHub. */
export function infoScript(path: string): string {
  const p = quote(path);
  return (
    `exec 2>&1 </dev/null; cd ${p} || exit 1; git config --global --replace-all safe.directory '*' >/dev/null 2>&1; ` +
    `echo "ARCHIVOS=$(find . -path ./.git -prune -o -type f -print | wc -l)"; ` +
    `echo "KB=$(du -sk . | cut -f1)"; ` +
    `echo "CAMBIOS=$(git status --porcelain 2>/dev/null | wc -l)"; ` +
    `if git rev-parse -q --verify '@{u}' >/dev/null 2>&1; then echo "SINSUBIR=$(git rev-list --count '@{u}..HEAD')"; ` +
    `elif git rev-parse -q --verify HEAD >/dev/null 2>&1; then echo "SINSUBIR=-1"; fi; ` +
    `echo "ORIGEN=$(git remote get-url origin 2>/dev/null)"`
  );
}

/** «dueño/nombre» de una dirección de GitHub (https o ssh); null si no es de GitHub. */
export function repoDeUrl(url: string): string | null {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

export function leerInfo(salida: string): InfoProyecto | null {
  const v = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(salida)?.[1]?.trim();
  const archivos = Number(v('ARCHIVOS'));
  const kb = Number(v('KB'));
  if (!Number.isFinite(archivos) || !Number.isFinite(kb) || v('ARCHIVOS') === undefined) return null;
  const sin = v('SINSUBIR');
  const sinSubir = sin === undefined || sin === '-1' ? null : Number(sin);
  return { archivos, kb, cambios: Number(v('CAMBIOS')) || 0, sinSubir: Number.isFinite(sinSubir) ? sinSubir : null, repo: repoDeUrl(v('ORIGEN') ?? '') };
}

/** «86 MB», «740 KB», «1,2 GB». */
export function tamano(kb: number): string {
  if (kb < 1024) return `${kb} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1).replace('.', ',') : Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(1).replace('.', ',')} GB`;
}

/** ¿Hay algo que se perdería al borrar? (cambios sin commit, commits sin subir o nunca subido a GitHub). */
export function seDeberiaSubir(i: InfoProyecto): boolean {
  return i.cambios > 0 || (i.sinSubir ?? 0) > 0 || (i.repo === null && i.archivos > 0);
}

/* ---------- GitHub ---------- */

/** ¿Lo escrito es exactamente «dueño/nombre»? (como pide GitHub; distingue mayúsculas). */
export const nombreConfirmado = (escrito: string, repo: string): boolean => escrito.trim() === repo;

export const ESPERA_GITHUB_S = 10;

/** Dónde queda la copia de seguridad: en la carpeta del teléfono si la app la ve; si no, dentro de Linux. */
export const carpetaRespaldo = (share: boolean): string => (share ? '/sdcard/Documents/PyroHorns/Respaldos de GitHub' : '/workspace/respaldos-github');

/**
 * Copia de seguridad antes de borrar en GitHub: un clon espejo (todas las ramas, etiquetas e historia) comprimido en .zip. Las
 * incidencias, las compilaciones y las estrellas no entran (GitHub no las da por git). Imprime «ZIP=<ruta>» si salió bien.
 */
export function respaldoScript(repo: string, carpeta: string, now: Date): string {
  const nombre = repo.replace('/', '__');
  const sello = now.toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const zip = `${carpeta}/${nombre}-${sello}.zip`;
  const tmp = `/tmp/respaldo-${nombre}-${sello}`;
  return (
    `exec 2>&1 </dev/null; export GIT_TERMINAL_PROMPT=0 DEBIAN_FRONTEND=noninteractive; ` +
    `{ command -v git >/dev/null && command -v gh >/dev/null && command -v zip >/dev/null || { apt-get update && apt-get install -y ca-certificates git gh zip; }; } && ` +
    `gh auth setup-git && rm -rf ${quote(tmp)} && mkdir -p ${quote(tmp)} ${quote(carpeta)} && ` +
    `git clone --mirror --progress ${quote(`https://github.com/${repo}.git`)} ${quote(`${tmp}/${nombre}.git`)} && ` +
    `( cd ${quote(tmp)} && zip -qr ${quote(zip)} ${quote(`${nombre}.git`)} ) && rm -rf ${quote(tmp)} && ` +
    `[ -s ${quote(zip)} ] && echo ${quote(`ZIP=${zip}`)}`
  );
}

export const leerZip = (salida: string): string | null => /^ZIP=(.+)$/m.exec(salida)?.[1]?.trim() ?? null;

const repoValido = (repo: string) => /^[\w.-]+\/[\w.-]+$/.test(repo);

/** Borra el repositorio en GitHub (necesita el permiso «delete_repo» de la sesión de gh). */
export function borrarRepoScript(repo: string): string {
  if (!repoValido(repo)) return 'echo "Repositorio no válido"; exit 1';
  return `exec 2>&1 </dev/null; gh repo delete ${quote(repo)} --yes && echo REPO_BORRADO`;
}

/** Lo archiva (solo lectura; se puede reactivar desde GitHub). */
export function archivarRepoScript(repo: string): string {
  if (!repoValido(repo)) return 'echo "Repositorio no válido"; exit 1';
  return `exec 2>&1 </dev/null; gh repo archive ${quote(repo)} --yes && echo REPO_ARCHIVADO`;
}

/** ¿Falló porque la sesión de gh no tiene permiso para borrar? */
export const faltaPermisoBorrar = (salida: string): boolean => /delete_repo|admin rights|Must have admin|HTTP 403/i.test(salida);

/** Se escribe en la terminal: gh pide el permiso para borrar repositorios (se confirma en la página de GitHub). */
export const PERMISO_BORRAR = 'gh auth refresh -h github.com -s delete_repo';
