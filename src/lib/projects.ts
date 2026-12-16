/**
 * «Taller»: clonar, crear, traer y subir proyectos. Aquí, puro: las órdenes que corren en el Debian de la app. Los proyectos
 * quedan en /workspace/repos, donde git funciona (en la carpeta del teléfono no hay enlaces ni permisos de ejecución).
 */
export const REPOS_DIR = '/workspace/repos';
/** Repositorio antiguo y separado de la app actual; se excluye de todas las listas del Taller. */
export const IGNORED_REPOSITORY_NAMES = new Set(['pyrohorn']);
/** Repositorios empaquetados desde and-code en la carpeta compartida (2026-12-08). */
export const ANDCODE_SCRIPT = '/sdcard/IA/Proyectos/APK IA/repos-and-code/importar.sh';

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Nombre de carpeta y de repositorio: letras, números, punto, guion y guion bajo. */
export const folderName = (raw: string) =>
  raw
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '')
    .slice(0, 80);

/** De «dueño/nombre» o una dirección https saca qué clonar; null si no se entiende. */
export function cloneSource(raw: string): { url: string; name: string } | null {
  const text = raw.trim().replace(/\/+$/, '');
  const github = text.match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/.*)?$/i);
  if (github) {
    const name = folderName(github[2]!);
    if (IGNORED_REPOSITORY_NAMES.has(name.toLowerCase())) return null;
    return { url: `https://github.com/${github[1]}/${github[2]}.git`, name };
  }
  const other = text.match(/^https:\/\/[\w.-]+(?::\d+)?\/(?:[\w.-]+\/)*([\w.-]+?)(?:\.git)?$/i);
  if (!other) return null;
  const name = folderName(other[1]!);
  return IGNORED_REPOSITORY_NAMES.has(name.toLowerCase()) ? null : { url: text, name };
}

/** Convierte la carpeta elegida con el selector en su ruta de Linux; null si no está en la memoria del teléfono. */
export function phonePath(uri: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    return null;
  }
  const plain = decoded.match(/^file:\/\/\/storage\/emulated\/0\/(.+?)\/?$/);
  const tree = decoded.match(/\/(?:document|tree)\/primary:([^:]*?)\/?$/);
  const inside = plain?.[1] ?? tree?.[1];
  if (!inside || inside.split('/').includes('..')) return null;
  return `/sdcard/${inside}`;
}

const apt = (packages: string[]) =>
  packages.map((p) => `command -v ${p} >/dev/null`).join(' && ') + ` || { apt-get update && apt-get install -y ca-certificates ${packages.join(' ')}; }`;

/** Sin preguntas: lo que pida una contraseña falla en vez de quedarse esperando. */
const head = (packages: string[]) =>
  `exec 2>&1 </dev/null; export GIT_TERMINAL_PROMPT=0 DEBIAN_FRONTEND=noninteractive; { ${apt(packages)}; } && git config --global --replace-all safe.directory '*' && git config --global core.createObject rename`;

const fresh = (target: string) => `{ [ ! -e ${quote(target)} ] || { echo "Ya existe ${target}"; exit 1; }; }`;

export const cloneScript = (url: string, name: string) =>
  `${head(['git'])} && mkdir -p ${REPOS_DIR} && ${fresh(`${REPOS_DIR}/${name}`)} && git clone --progress ${quote(url)} ${quote(`${REPOS_DIR}/${name}`)}`;

export const newProjectScript = (name: string) =>
  `${head(['git'])} && mkdir -p ${REPOS_DIR} && ${fresh(`${REPOS_DIR}/${name}`)} && git init -q -b main ${quote(`${REPOS_DIR}/${name}`)}`;

/** Copia una carpeta del teléfono a Linux; si no traía git, se lo pone para que aparezca como proyecto. */
export const importScript = (from: string, name: string) => {
  const to = quote(`${REPOS_DIR}/${name}`);
  return `${head(['git'])} && mkdir -p ${REPOS_DIR} && ${fresh(`${REPOS_DIR}/${name}`)} && cp -r ${quote(from)} ${to} && { [ -e ${to}/.git ] || git init -q -b main ${to}; }`;
};

export const andcodeScript = () => `exec 2>&1 </dev/null; sh ${quote(ANDCODE_SCRIPT)}`;

export const listReposScript = () => `${head(['git', 'gh'])} && gh repo list --limit 300 --json nameWithOwner,isPrivate`;

/**
 * Clona todos los repos de la lista que aún no existen en /workspace/repos.
 * Los que ya existen se omiten sin error; los fallos no detienen el resto.
 */
export function cloneAllScript(repos: { nameWithOwner: string }[]): string {
  if (!repos.length) return 'echo "Sin repos que clonar."';
  const steps = repos.map(({ nameWithOwner }) => {
    const name = folderName(nameWithOwner.replace(/^[^/]+\//, ''));
    const target = quote(`${REPOS_DIR}/${name}`);
    const url = quote(`https://github.com/${nameWithOwner}.git`);
    return (
      `[ -e ${target} ] && echo "Ya existe: ${name}" || ` +
      `{ printf 'Clonando %s...\\n' ${quote(nameWithOwner)} && git clone -q ${url} ${target} && echo "OK: ${name}" || echo "ERROR: ${name}"; }`
    );
  });
  return `${head(['git', 'gh'])} && mkdir -p ${quote(REPOS_DIR)}; ` + steps.join('; ');
}

export function parseRepos(output: string): { nameWithOwner: string; isPrivate: boolean }[] {
  const line = output.split('\n').find((l) => l.startsWith('['));
  if (!line) return [];
  try {
    return (JSON.parse(line) as { nameWithOwner: string; isPrivate: boolean }[]).filter(
      (r) => typeof r.nameWithOwner === 'string' && !IGNORED_REPOSITORY_NAMES.has(r.nameWithOwner.split('/').pop()?.toLowerCase() ?? ''),
    );
  } catch {
    return [];
  }
}

/** Se escribe en la terminal: gh muestra un código y se confirma en la página de GitHub. */
export const GITHUB_LOGIN = `apt-get update && apt-get install -y git gh ca-certificates && gh auth login -h github.com -p https -w && gh auth setup-git`;
export const GITHUB_DEVICE_URL = 'https://github.com/login/device';

/** Guarda los cambios y los sube. Si el proyecto no está en GitHub, crea el repositorio privado. */
export const publishScript = (path: string, name: string) =>
  `${head(['git', 'gh'])} && cd ${quote(path)} && gh auth setup-git && ` +
  `{ git config user.name >/dev/null || git config --global user.name "$(gh api user --jq .login)"; } && ` +
  `{ git config user.email >/dev/null || git config --global user.email "$(gh api user --jq '"\\(.id)+\\(.login)@users.noreply.github.com"')"; } && ` +
  `git add -A && { git diff --cached --quiet && git rev-parse -q --verify HEAD >/dev/null || git commit -q --allow-empty -m "Cambios desde PyroHorns"; } && ` +
  `if git remote get-url origin >/dev/null 2>&1; then git push -u origin HEAD; else gh repo create ${quote(folderName(name))} --private --source=. --push; fi`;

export interface JobStep {
  label: string;
  /** De 0 a 1 en el total; sin él no se sabe cuánto falta. */
  value?: number;
  /** Megas y velocidad. */
  detail?: string;
}

/** Qué parte de la barra ocupa cada fase de git: bajar es casi todo. */
const PHASES: [RegExp, string, number, number][] = [
  [/Counting objects|Enumerating objects|Compressing objects/, 'Preparando en el servidor', 0, 0.05],
  [/Receiving objects/, 'Descargando', 0.05, 0.85],
  [/Resolving deltas/, 'Ordenando los cambios', 0.85, 0.95],
  [/(?:Updating|Checking out) files/, 'Escribiendo los archivos', 0.95, 1],
  [/Writing objects/, 'Subiendo', 0.05, 1],
];

/** El avance que cuenta una línea de la salida; null si la línea no dice nada de eso. */
export function jobStep(line: string): JobStep | null {
  for (const [match, label, from, to] of PHASES) {
    const percent = match.test(line) ? line.match(/(\d{1,3})%/) : null;
    if (!percent) continue;
    const detail = line.match(/,\s*([\d.]+ [KMG]iB(?:\s*\|\s*[\d.]+ [KMG]iB\/s)?)/)?.[1];
    return { label, value: from + (to - from) * Math.min(1, Number(percent[1]) / 100), ...(detail ? { detail } : {}) };
  }
  return /^(Get:|Hit:|Unpacking |Setting up |Reading package)/.test(line) ? { label: 'Instalando git (solo la primera vez)' } : null;
}

/** Lo demás de `gh` (cli/cli) para un proyecto: se ve en la terminal. */
export const GH_ACTIONS = [
  { label: 'Compilaciones (Actions)', command: 'gh run list --limit 10' },
  { label: 'Incidencias', command: 'gh issue list' },
  { label: 'Crear pull request', command: 'gh pr create' },
];

// Va a una terminal interactiva: sin el `exec` de los trabajos de fondo, que cerraría la sesión.
export const ghScript = (path: string, command: string) =>
  `cd ${quote(path)} && { command -v gh >/dev/null || { apt-get update && apt-get install -y git gh ca-certificates; }; } && git config --global --replace-all safe.directory '*' && ${command}`;
