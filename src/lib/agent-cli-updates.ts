/**
 * Aviso de versión más nueva para los CLI del Taller (Codex, OpenCode, Antigravity), comparada con la que esta build
 * de PyroHorns trae fijada y verificada (S12-C, `src/data/agent-clis.ts`). Solo informa: por seguridad, la huella de
 * cada versión se revisa a mano antes de incluirla en una actualización de la app, así que esto nunca instala «lo
 * último» solo. Lee la API pública de GitHub (sin clave, de lectura) para sacar la versión y el changelog.
 */
import { CLI } from '@/data/agent-clis';

export type CliId = keyof typeof CLI;

/** Saca los números de versión de un tag, con o sin prefijo («v2.5.1», «rust-v0.175.0», «1.5.27»). */
export function parseVersion(tag: string): number[] {
  const m = /(\d+(?:\.\d+)*)/.exec(tag);
  if (!m) return [0];
  return m[1]!.split('.').map((n) => parseInt(n, 10) || 0);
}

/** ¿`a` es más nueva que `b`? Compara número por número, de izquierda a derecha. */
export function isNewer(a: string, b: string): boolean {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const x = va[i] ?? 0;
    const y = vb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** Dueño y repositorio a partir de la URL de descarga ya puesta en CLI[id]. */
export function repoFromUrl(url: string): { owner: string; repo: string } | null {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\//.exec(url);
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}

export const releaseApiUrl = (owner: string, repo: string): string => `https://api.github.com/repos/${owner}/${repo}/releases/latest`;

export interface LatestRelease {
  tag: string;
  body: string;
}

/** La última versión publicada en GitHub para ese CLI, o null si no se pudo saber (sin red, sin releases, etc). */
export async function fetchLatestRelease(id: CliId): Promise<LatestRelease | null> {
  const repo = repoFromUrl(CLI[id].url);
  if (!repo) return null;
  try {
    const res = await fetch(releaseApiUrl(repo.owner, repo.repo), { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { tag_name?: string; body?: string };
    if (!json.tag_name) return null;
    return { tag: json.tag_name, body: json.body ?? '' };
  } catch {
    return null;
  }
}
