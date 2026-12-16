/**
 * Graphify (Graphify-Labs/graphify, Apache-2.0): mapa de dependencias del código con tree-sitter, sin modelo — determinista y
 * local. Se instala una vez con pipx y deja su «skill» puesta para Claude Code (y el resto de agentes del Taller lo usan
 * igual, mandando «/graphify .» a su chat). La parte de código no necesita ningún modelo; la semántica de documentos la hace
 * el propio agente con lo que ya tenga configurado (local o en la nube), porque se pide dentro de su chat, no aparte.
 */
export const GRAPHIFY_COMMAND = '/graphify .';

export const graphifyInstallScript = (): string =>
  `exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive; ` +
  `command -v graphify >/dev/null || { command -v pipx >/dev/null || { apt-get update && apt-get install -y pipx; }; pipx install graphifyy; }; ` +
  `export PATH="$HOME/.local/bin:$PATH"; graphify install`;
