/**
 * Claude Code y Codex en el computador (P108, fase 2): instalar con huella, ver si están y entrar con la cuenta.
 * Se instalan con guiones de shell que corre el núcleo (`procesos.rs`); los del Taller son los mismos del teléfono, solo que `claude` y
 * `codex` salen de `~/.pyrohorns/agentes/bin`, que va primero en el PATH.
 */
import { fsAsync, fsSync, puenteArchivos } from '@/desktop/fs/puente';
import { descargas, plataformaDe, VERSIONES_PC, type AgentePc } from '@/data/agentes-pc';

export interface EstadoAgentesPc {
  bin: string;
  claude: boolean;
  codex: boolean;
  versions: { claude: string; codex: string };
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** ¿Hay procesos del equipo (Linux y macOS)? */
export function agentesPcDisponibles(): { os: string; arch: string } | null {
  if (!puenteArchivos()) return null;
  try {
    const i = fsSync<{ os: string; arch: string }>('opencode_info', {});
    return plataformaDe(i.os, i.arch) ? { os: i.os, arch: i.arch } : null;
  } catch {
    return null;
  }
}

export function estadoAgentesPc(): EstadoAgentesPc | null {
  if (!agentesPcDisponibles()) return null;
  try {
    return fsSync<EstadoAgentesPc>('agentes_info', {});
  } catch {
    return null;
  }
}

/** Instalado en esta versión (la que fija la app). */
export const agenteInstaladoPc = (id: AgentePc): boolean => {
  const e = estadoAgentesPc();
  return !!e && e[id] && e.versions[id] === VERSIONES_PC[id];
};

/** El guion que instala un agente: baja, comprueba la huella, extrae y deja el programa en la carpeta de agentes. */
export function guionInstalarPc(id: AgentePc, os: string, arch: string): string {
  const p = plataformaDe(os, arch);
  if (!p) throw new Error('Este sistema no tiene descarga (solo Linux y macOS, x64 o arm64).');
  const pasos = descargas(id, p).map((d) =>
    [
      `f="$d/${d.como}.tgz"`,
      `curl -fL --retry 5 -o "$f" ${quote(d.url)} || { echo "No se pudo bajar ${d.como}."; exit 1; }`,
      `[ "$(hash_de ${d.hash} "$f")" = "${d.huella}" ] || { echo "La huella de ${d.como} no coincide: no se instala."; exit 1; }`,
      `mkdir -p "$d/${d.como}.x" && tar -xzf "$f" -C "$d/${d.como}.x" && install -m 0755 "$d/${d.como}.x/${d.dentro}" "$BIN/${d.como}"`,
    ].join('\n'),
  );
  return [
    'set -e',
    'BIN="$HOME/.pyrohorns/agentes/bin"; mkdir -p "$BIN"; d=$(mktemp -d); trap \'rm -rf "$d"\' EXIT',
    'command -v curl >/dev/null || { echo "Falta curl."; exit 1; }',
    // sha256sum/sha512sum en Linux; shasum en macOS.
    'hash_de() { if command -v "$1sum" >/dev/null 2>&1; then "$1sum" "$2" | cut -d" " -f1; else shasum -a "${1#sha}" "$2" | cut -d" " -f1; fi; }',
    ...pasos,
    `echo "${VERSIONES_PC[id]}" > "$BIN/.${id}-version"`,
    `echo "${id} ${VERSIONES_PC[id]} listo."`,
  ].join('\n');
}

export async function instalarAgentePc(id: AgentePc): Promise<string> {
  const d = agentesPcDisponibles();
  if (!d) throw new Error('Los agentes del equipo solo están en Linux y macOS.');
  return fsAsync<string>('proc_run', { script: guionInstalarPc(id, d.os, d.arch), seconds: 900 });
}

/** Orden que dice si hay cuenta (termina con 0 si la hay). */
export const guionCuentaPc = (id: AgentePc): string => (id === 'claude' ? 'claude auth status' : 'codex login status');
/** Orden que abre el navegador para entrar (el agente espera a que el usuario termine). */
export const guionEntrarPc = (id: AgentePc): string => (id === 'claude' ? 'claude auth login' : 'codex login');

export async function tieneCuentaPc(id: AgentePc): Promise<boolean> {
  try {
    await fsAsync('proc_run', { script: guionCuentaPc(id), seconds: 30 });
    return true;
  } catch {
    return false;
  }
}
