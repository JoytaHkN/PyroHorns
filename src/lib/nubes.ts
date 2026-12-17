/**
 * Nubes con rclone (MIT) en el Debian de la app: iniciar sesión una vez, ver carpetas y traer archivos a la carpeta de trabajo.
 * Puro: aquí solo se arman las órdenes y se leen sus resultados.
 */
export type CloudId = 'drive' | 'onedrive' | 'dropbox' | 'webdav';

export const CLOUDS: { id: CloudId; label: string }[] = [
  { id: 'drive', label: 'Google Drive' },
  { id: 'onedrive', label: 'OneDrive' },
  { id: 'dropbox', label: 'Dropbox' },
  { id: 'webdav', label: 'WebDAV (NAS, Nextcloud)' },
];

/** Versión y huella fijadas (S12-C), comprobadas contra SHA256SUMS de la publicación. */
export const RCLONE = {
  url: 'https://github.com/rclone/rclone/releases/download/v1.76.0/rclone-v1.76.0-linux-arm64.zip',
  sha256: 'ee169016675e23a69d77240565133ff7dbc9b33d16fa8f7053d4af39f1eaeb78',
  folder: 'rclone-v1.76.0-linux-arm64',
} as const;

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const head = 'exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive';
const install =
  `{ command -v rclone >/dev/null || { apt-get update && apt-get install -y curl ca-certificates unzip psmisc && d=$(mktemp -d) && ` +
  `curl -fL --retry 8 -C - -o "$d/r.zip" ${RCLONE.url} && echo "${RCLONE.sha256}  $d/r.zip" | sha256sum -c - && ` +
  `unzip -q "$d/r.zip" -d "$d" && install -m 0755 "$d/${RCLONE.folder}/rclone" /usr/local/bin/rclone && rm -rf "$d"; }; }`;

/** Rutas dentro de la carpeta de trabajo (la app la ve como carpeta normal y Debian como /workspace). */
export const LIST_FILE = '.nubes/lista.json';
export const downloadDir = (cloud: CloudId, folder: string) => ['nubes', cloud, folder].filter(Boolean).join('/');

/** Cuánto espera el inicio de sesión antes de rendirse. */
export const LOGIN_SECONDS = 300;

/**
 * Inicia sesión: rclone abre un puerto en el propio teléfono y escribe el enlace que hay que visitar. La salida normal se descarta
 * porque trae la llave de la cuenta; solo quedan los avisos. Si no se termina, no queda una cuenta a medias.
 */
export function loginScript(cloud: CloudId, readOnly: boolean): string {
  const scope = readOnly && cloud === 'drive' ? ' scope=drive.readonly' : '';
  // rclone usa 53682 para su callback OAuth. Si se canceló una sesión anterior, el proceso
  // huérfano puede conservarlo; fuser libera solo ese puerto antes de reintentar.
  return `${head} && ${install} && { fuser -k 53682/tcp >/dev/null 2>&1 || true; sleep 1; timeout ${LOGIN_SECONDS} rclone config create ${cloud} ${cloud}${scope} >/dev/null || { rclone config delete ${cloud}; exit 1; }; }`;
}

/** Un aviso de rclone para el registro, sin direcciones ni códigos (S9). */
export const safeNotice = (line: string) =>
  /NOTICE|ERROR|Failed|error/.test(line) ? line.replace(/^[\d/ :]+/, '').replace(/https?:\/\/\S+/g, '«enlace»').replace(/[A-Za-z0-9_\-]{24,}/g, '«código»').slice(0, 160) : null;

export const loginLink = (line: string) => /http:\/\/127\.0\.0\.1:53682\/auth\?state=[\w-]+/.exec(line)?.[0] ?? null;

/** Escribe «CONECTADA id» por cada cuenta con sesión (rclone anota la cuenta antes de iniciar sesión: hay que mirar la llave). */
export const statusScript = () =>
  `${head}; command -v rclone >/dev/null || exit 0; for r in ${CLOUDS.map((c) => c.id).join(' ')}; do rclone config show $r 2>/dev/null | grep -qE '^(token|url)' && echo "CONECTADA $r"; done; true`;

export const connectedClouds = (output: string): CloudId[] => CLOUDS.map((c) => c.id).filter((id) => output.split('\n').includes(`CONECTADA ${id}`));

export const logoutScript = (cloud: CloudId) => `${head} && rclone config delete ${cloud}`;

export const listScript = (cloud: CloudId, path: string) =>
  `${head} && mkdir -p /workspace/.nubes && rclone lsjson ${quote(`${cloud}:${path}`)} > /workspace/${LIST_FILE}`;

export interface CloudEntry {
  name: string;
  dir: boolean;
  /** -1 en los documentos de Google (se convierten al traerlos). */
  size: number;
}

export function parseList(json: string): CloudEntry[] {
  const rows = JSON.parse(json) as { Name: string; IsDir: boolean; Size: number }[];
  return rows
    .map((r) => ({ name: r.Name, dir: r.IsDir, size: r.Size }))
    .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'es'));
}

export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);
export const parentPath = (path: string) => path.split('/').slice(0, -1).join('/');

/** Trae una carpeta entera o un archivo suelto (`path`) dentro de `/workspace/nubes/…`. No borra nada, ni allí ni aquí. */
export function copyScript(cloud: CloudId, path: string, dir: boolean): string {
  const target = downloadDir(cloud, dir ? path : parentPath(path));
  return `${head} && mkdir -p ${quote(`/workspace/${target}`)} && rclone copy ${quote(`${cloud}:${path}`)} ${quote(`/workspace/${target}`)} --stats-one-line --stats 5s -v`;
}

// ---- WebDAV (tu NAS, Nextcloud, ownCloud…) ----

/** Direcciones de redes de casa: ahí http (sin cifrar) es normal en un NAS; para todo lo demás se exige https. */
const PRIVATE = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local|[a-z0-9-]+)$/i;

/** ¿Es una dirección WebDAV aceptable? https siempre; http solo hacia equipos de tu red local. */
export function webdavUrlOk(text: string): boolean {
  try {
    const u = new URL(text.trim());
    if (u.protocol === 'https:') return !!u.hostname;
    return u.protocol === 'http:' && PRIVATE.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Conecta un servidor WebDAV: guarda la cuenta (la clave la cifra rclone con `--obscure`) y la prueba; si no entra, la borra para no dejar una
 * cuenta a medias. Quien llama revisa antes la dirección con `webdavUrlOk`.
 */
export function webdavScript(url: string, user: string, password: string): string {
  const vendor = /nextcloud/i.test(url) ? 'nextcloud' : /owncloud/i.test(url) ? 'owncloud' : 'other';
  return (
    `${head} && ${install} && rclone config delete webdav >/dev/null 2>&1; ` +
    `rclone config create webdav webdav url ${quote(url.trim())} vendor ${vendor} user ${quote(user.trim())} pass ${quote(password)} --obscure >/dev/null && ` +
    `{ timeout 40 rclone lsf webdav: --max-depth 1 >/dev/null 2>&1 || { rclone config delete webdav; echo NO_ENTRA; exit 1; }; }`
  );
}
