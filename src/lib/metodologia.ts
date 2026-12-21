/**
 * Metodología común del Taller (pedido del 2026-12-19): una sola capa, independiente del agente (Claude, Codex, OpenCode,
 * Antigravity, Nube API y locales), que les da el mapa del proyecto (Graphify) y, bajo demanda, Understand Anything. Todo vive en
 * el propio proyecto y en el Debian de la app, así que cualquier agente que lea AGENTS.md o ejecute comandos lo aprovecha.
 * Puro: solo construye los guiones de shell y el texto del bloque; la app los corre con `runJob`.
 */
import { graphifyInstallScript } from '@/lib/graphify';

export const METHOD_START = '<!-- PYROHORNS-METODO:INICIO -->';
export const METHOD_END = '<!-- PYROHORNS-METODO:FIN -->';

/** Understand Anything fijado (S12-C, consultado el 2026-12-19): el guion se verifica por huella y el repo se deja en este commit. */
export const UNDERSTAND = {
  repo: 'https://github.com/KnowifyLab/Understand-Anything.git',
  commit: 'a8e7295a024648a918c4b6da1e3baed26c7d1a77',
  installSha256: '6865190c8d338a2e1859d57257c3c5146efa66298307950d2549a7857f55adda',
} as const;

export interface MethodOptions {
  /** Mapa del proyecto siempre activo (Graphify). */
  map: boolean;
  /** Understand Anything disponible para los agentes. */
  understand: boolean;
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** El texto que leen los agentes; una sola fuente para todos. */
export function methodBlock(o: MethodOptions): string {
  const lines = [METHOD_START, '## Metodología de trabajo (la pone PyroHorns; no la edites a mano)'];
  if (o.map) {
    lines.push(
      '- **Mapa del proyecto (Graphify).** Antes de buscar o leer archivos uno por uno, pregunta al mapa: `graphify query "<pregunta>"`, ' +
        '`graphify explain "<símbolo>"` o `graphify path "A" "B"`. Para la arquitectura general lee `graphify-out/GRAPH_REPORT.md`.',
      '- Si el mapa no existe o está viejo, se arregla sin modelo y sin costo con `graphify update .`.',
    );
  }
  if (o.understand) {
    lines.push(
      '- **Entender (Understand Anything).** Si está disponible, `/understand` mapea el proyecto, `/understand-chat <pregunta>`, ' +
        '`/understand-explain <archivo>` y `/understand-diff` explican y miden el impacto de los cambios. Gasta modelo: úsalo cuando lo pida el usuario.',
    );
  }
  lines.push(METHOD_END);
  return lines.join('\n');
}

/** Quita del archivo `$f` el bloque entre marcas, sin tocar lo demás ni renombrar archivos (vale en /sdcard). */
const stripBlock = `[ -f "$f" ] && grep -qx '${METHOD_END}' "$f" && sed '/^${METHOD_START}$/,/^${METHOD_END}$/d' "$f" > "$f.pyro" && cat "$f.pyro" > "$f"; rm -f "$f.pyro"`;

/** Si `$f` no acaba en salto de línea, lo añade: así la marca de inicio no se pega a la última línea del usuario (y `sed` no la borra con el bloque). */
const endNewline = `[ -s "$f" ] && [ -n "$(tail -c1 "$f")" ] && echo >> "$f"`;

/**
 * Aplica la metodología a un proyecto (idempotente): instala lo que falte, escribe/actualiza el bloque en AGENTS.md, deja
 * que Claude lo lea (CLAUDE.md con `@AGENTS.md`), reconstruye el mapa en cada commit y lo construye la primera vez.
 */
export function applyScript(dir: string, o: MethodOptions): string {
  const parts = [
    'exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive',
    `cd ${quote(dir)} || { echo "No existe la carpeta del proyecto."; exit 2; }`,
  ];
  if (o.map) {
    parts.push(
      graphifyInstallScript(),
      'export PATH="$HOME/.local/bin:$PATH"',
      // Sin Graphify no hay mapa: no se toca el proyecto ni se marca como aplicada (sale con error).
      'command -v graphify >/dev/null 2>&1 || { echo "Graphify no quedó instalado: no se aplicó la metodología."; exit 3; }',
    );
  }
  parts.push(
    'export PATH="$HOME/.local/bin:$PATH"',
    'warn=0',
    'f=AGENTS.md',
    stripBlock,
    endNewline,
    `cat >> "$f" <<'PYROHORNS_EOF'\n${methodBlock(o)}\nPYROHORNS_EOF`,
    `grep -qs '@AGENTS.md' CLAUDE.md || printf '\\n@AGENTS.md\\n' >> CLAUDE.md`,
  );
  if (o.map) {
    parts.push(
      // El mapa y su caché son locales: no deben colarse en los commits del usuario. `graphify hook install` también crea .gitattributes (su driver de fusión).
      `if [ -d .git ]; then mkdir -p .git/info; for p in graphify-out/ .ua/ .gitattributes; do grep -qxF "$p" .git/info/exclude 2>/dev/null || echo "$p" >> .git/info/exclude; done; fi`,
      'graphify claude install || { warn=1; echo "(aviso) no se pudo dejar el aviso de Claude Code"; }',
      '[ -d .git ] && { graphify hook install || { warn=1; echo "(aviso) no se pudo instalar el hook de git"; }; }',
      'graphify update . || { warn=1; echo "(aviso) el mapa se construirá al pedirlo con /graphify ."; }',
    );
  }
  parts.push('[ "$warn" = 0 ] && echo "Metodología aplicada." || echo "Metodología aplicada con avisos (mira arriba)."');
  return parts.join('\n');
}

/** Quita el bloque y los avisos del proyecto; no borra el mapa ya hecho ni lo instalado. */
export function removeScript(dir: string): string {
  return [
    'exec 2>&1 </dev/null',
    `cd ${quote(dir)} || exit 2`,
    'export PATH="$HOME/.local/bin:$PATH"',
    'f=AGENTS.md',
    stripBlock,
    // Si AGENTS.md quedó vacío porque lo creó la app, no se deja un archivo hueco.
    '[ -s "$f" ] || rm -f "$f"',
    // CLAUDE.md solo se borra si contiene únicamente la línea que puso la app; si tiene algo más, no se toca.
    `[ -f CLAUDE.md ] && [ "$(tr -d ' \\t\\r\\n' < CLAUDE.md)" = '@AGENTS.md' ] && rm -f CLAUDE.md`,
    'command -v graphify >/dev/null && { graphify claude uninstall || true; graphify hook uninstall || true; }',
    'rmdir .claude 2>/dev/null || true',
    'echo "Metodología quitada."',
  ].join('\n');
}

/** Instala Understand Anything en la versión fijada para Codex, OpenCode, Antigravity y los que leen `~/.agents/skills`; y el plugin de Claude Code. */
export function understandInstallScript(): string {
  const u = UNDERSTAND;
  const raw = `https://raw.githubusercontent.com/KnowifyLab/Understand-Anything/${u.commit}/install.sh`;
  return [
    'exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive',
    'command -v git >/dev/null && command -v curl >/dev/null || { apt-get update && apt-get install -y git curl ca-certificates; }',
    'd="$HOME/.understand-anything/repo"',
    `[ -d "$d/.git" ] || git clone ${u.repo} "$d"`,
    // Se queda en el commit revisado: la rama «pinned» se actualiza desde sí misma, así que el `git pull` del instalador no avanza.
    `git -C "$d" fetch -q origin ${u.commit} && git -C "$d" checkout -q -B pinned ${u.commit} && git -C "$d" config branch.pinned.remote . && git -C "$d" config branch.pinned.merge refs/heads/pinned`,
    't=$(mktemp)',
    `curl -fsSL --retry 5 ${raw} -o "$t" && echo "${u.installSha256}  $t" | sha256sum -c - && bash "$t" codex`,
    'command -v claude >/dev/null && { claude plugin marketplace add KnowifyLab/Understand-Anything && claude plugin install understand-anything || echo "(aviso) no se pudo poner el plugin en Claude Code"; }',
    'echo "Understand Anything listo."',
  ].join('\n');
}

/** Orden para el agente de Nube (API): consulta el mapa del proyecto sin escribir nada. */
export const graphQueryScript = (dir: string, question: string): string =>
  `export PATH="$HOME/.local/bin:$PATH"; cd ${quote(dir)} || exit 2; command -v graphify >/dev/null || { echo "Graphify no está instalado: aplica la metodología al proyecto."; exit 3; }; graphify query ${quote(question)} 2>&1 | head -c 9000`;

/** Variables para que Claude Code use un proxy compatible con Anthropic (p. ej. FreeLLMAPI): solo valen para esa sesión. */
export function proxyEnv(url: string, key: string): string {
  const u = url.trim();
  if (!/^https?:\/\/[^\s'"]+$/.test(u)) return '';
  return `export ANTHROPIC_BASE_URL=${quote(u)}${key.trim() ? ` ANTHROPIC_AUTH_TOKEN=${quote(key.trim())}` : ''}; `;
}

/** Estado de la metodología en un proyecto (solo lectura): una línea `clave=valor` por dato. */
export function statusScript(dir: string): string {
  return [
    'exec 2>&1 </dev/null',
    `cd ${quote(dir)} || { echo "error=carpeta"; exit 2; }`,
    `grep -qsx '${METHOD_START}' AGENTS.md && echo block=1 || echo block=0`,
    `grep -qs '@AGENTS.md' CLAUDE.md && echo claude=1 || echo claude=0`,
    `grep -qsi graphify .git/hooks/post-commit && echo hook=1 || echo hook=0`,
    `[ -f graphify-out/graph.json ] && echo "graph=$(stat -c %Y graphify-out/graph.json)" || echo graph=0`,
    `command -v graphify >/dev/null 2>&1 && echo graphify=1 || echo graphify=0`,
  ].join('\n');
}

export interface MethodStatus {
  block: boolean;
  claude: boolean;
  hook: boolean;
  /** Segundos Unix de la última vez que se hizo el mapa; 0 si no existe. */
  graph: number;
  graphify: boolean;
}

export function parseStatus(output: string): MethodStatus {
  const v = (k: string) => new RegExp(`^${k}=(\\d+)\\s*$`, 'm').exec(output)?.[1] ?? '0';
  return { block: v('block') === '1', claude: v('claude') === '1', hook: v('hook') === '1', graph: Number(v('graph')), graphify: v('graphify') === '1' };
}

/** Rehace el mapa del proyecto (sin modelo). */
export function updateMapScript(dir: string): string {
  return ['exec 2>&1 </dev/null', 'export PATH="$HOME/.local/bin:$PATH"', `cd ${quote(dir)} || exit 2`, 'graphify update .'].join('\n');
}
