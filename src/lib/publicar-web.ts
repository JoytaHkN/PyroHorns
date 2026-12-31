/**
 * P058 C: «Publicar en la web» desde el Taller, con GitHub Pages (la idea de Vercel: subir la app a internet en minutos y que cada
 * cambio se publique solo), gratis y con la sesión de GitHub que ya tiene la app. Pages publica la rama principal desde la raíz o
 * desde `docs/`; después, cada «Subir a GitHub» se vuelve a publicar solo. Puro: órdenes de Debian y lectura de sus salidas.
 */

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const repoValido = (r: string) => /^[\w.-]+\/[\w.-]+$/.test(r);
const ramaValida = (r: string) => /^[\w./-]{1,100}$/.test(r) && !r.includes('..');

export type CarpetaWeb = '/' | '/docs';

export interface InfoPages {
  repo: string | null;
  privado: boolean;
  rama: string;
  /** Hay index.html en la raíz / en docs/. */
  raiz: boolean;
  docs: boolean;
  /** Cambios sin subir (archivos cambiados o commits por subir). */
  pendientes: number;
  /** Dirección pública si Pages ya está activado. */
  url: string | null;
  carpeta: CarpetaWeb | null;
}

const head = `exec 2>&1 </dev/null; export GIT_TERMINAL_PROMPT=0; { command -v gh >/dev/null && command -v git >/dev/null || { apt-get update && apt-get install -y ca-certificates git gh; }; }; git config --global --replace-all safe.directory '*'`;

/** Mira el proyecto: su repositorio, si es privado, su rama, dónde está la web y si Pages ya publica. */
export function infoPagesScript(path: string): string {
  return (
    `${head}; cd ${quote(path)} || exit 1; ` +
    `ORIGEN=$(git remote get-url origin 2>/dev/null); echo "ORIGEN=$ORIGEN"; ` +
    `[ -f index.html ] && echo RAIZ=1; [ -f docs/index.html ] && echo DOCS=1; ` +
    `P=$(git status --porcelain 2>/dev/null | wc -l); A=$(git rev-list --count '@{u}..HEAD' 2>/dev/null || echo 0); echo "PENDIENTES=$((P + A))"; ` +
    `R=$(printf %s "$ORIGEN" | sed -nE 's#.*github\\.com[/:]([^/]+/[^/]+)$#\\1#p' | sed 's/\\.git$//'); ` +
    `if [ -n "$R" ]; then ` +
    `gh repo view "$R" --json visibility,defaultBranchRef --jq '"VIS=\\(.visibility)\\nRAMA=\\(.defaultBranchRef.name)"'; ` +
    `gh api "repos/$R/pages" --jq '"PAGES=\\(.html_url)\\nFUENTE=\\(.source.path)"' 2>/dev/null || echo "PAGES="; fi`
  );
}

export function repoDeOrigen(url: string): string | null {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(url.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

export function leerInfoPages(salida: string): InfoPages | null {
  const v = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(salida)?.[1]?.trim();
  if (v('ORIGEN') === undefined) return null;
  const url = v('PAGES');
  const fuente = v('FUENTE');
  return {
    repo: repoDeOrigen(v('ORIGEN') ?? ''),
    privado: (v('VIS') ?? '').toUpperCase() !== 'PUBLIC',
    rama: v('RAMA') || 'main',
    raiz: v('RAIZ') === '1',
    docs: v('DOCS') === '1',
    pendientes: Number(v('PENDIENTES')) || 0,
    url: url && /^https:\/\//.test(url) ? url : null,
    carpeta: fuente === '/docs' ? '/docs' : fuente === '/' ? '/' : null,
  };
}

/** Dónde está la web: la raíz si tiene index.html; si no, docs/; si no hay ninguna, null. */
export const carpetaSugerida = (i: InfoPages): CarpetaWeb | null => (i.raiz ? '/' : i.docs ? '/docs' : null);

/** GitHub Pages gratis solo publica repositorios públicos: lo hace público (se pide confirmación antes). */
export function hacerPublicoScript(repo: string): string {
  if (!repoValido(repo)) return 'echo "Repositorio no válido"; exit 1';
  return `${head}; gh repo edit ${quote(repo)} --visibility public --accept-visibility-change-consequences && echo PUBLICO`;
}

/**
 * Activa Pages (o cambia su carpeta si ya estaba) y espera hasta 3 minutos a que termine de publicar, contando el estado
 * («BUILD=building», «BUILD=built», «BUILD=errored»). Al final, «PAGES=<dirección>».
 */
export function publicarScript(repo: string, rama: string, carpeta: CarpetaWeb): string {
  if (!repoValido(repo) || !ramaValida(rama)) return 'echo "Datos no válidos"; exit 1';
  const r = quote(`repos/${repo}/pages`);
  const campos = `-f build_type=legacy -f ${quote(`source[branch]=${rama}`)} -f ${quote(`source[path]=${carpeta}`)}`;
  return (
    `${head}; ` +
    `if gh api ${r} >/dev/null 2>&1; then gh api -X PUT ${r} ${campos} >/dev/null && gh api -X POST ${quote(`repos/${repo}/pages/builds`)} >/dev/null 2>&1; ` +
    `else gh api -X POST ${r} ${campos} >/dev/null || exit 1; fi; echo ACTIVADO; ` +
    `for i in $(seq 1 36); do sleep 5; S=$(gh api ${quote(`repos/${repo}/pages/builds/latest`)} --jq .status 2>/dev/null); echo "BUILD=$S"; ` +
    `[ "$S" = built ] && break; [ "$S" = errored ] && { gh api ${quote(`repos/${repo}/pages/builds/latest`)} --jq '"ERROR=\\(.error.message)"'; break; }; done; ` +
    `gh api ${r} --jq '"PAGES=\\(.html_url)"'`
  );
}

export type EstadoPublicacion = 'esperando' | 'publicando' | 'publicada' | 'fallo';

/** El estado según la última línea «BUILD=…». */
export function estadoDeLinea(linea: string): EstadoPublicacion | null {
  const m = /^BUILD=(\w*)/.exec(linea.trim());
  if (!m) return null;
  return m[1] === 'built' ? 'publicada' : m[1] === 'errored' ? 'fallo' : m[1] ? 'publicando' : 'esperando';
}

export const leerUrl = (salida: string): string | null => {
  const u = /^PAGES=(https:\/\/\S+)$/m.exec(salida)?.[1];
  return u ?? null;
};
export const leerError = (salida: string): string | null => /^ERROR=(.+)$/m.exec(salida)?.[1]?.trim() || null;
