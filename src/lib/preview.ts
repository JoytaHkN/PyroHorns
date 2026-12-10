/** Vista previa de lo que corre en el teléfono (servidores de desarrollo de Debian). Puro salvo `probePorts`. */
export const COMMON_PORTS = [3000, 3001, 4173, 4200, 5000, 5173, 5500, 8000, 8080, 8888, 9000];

/** «5173», «localhost:3000» o una dirección http de este teléfono → dirección completa; null si no es de este teléfono. */
export function previewUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (/^\d{2,5}$/.test(text)) return Number(text) < 65536 ? `http://127.0.0.1:${text}/` : null;
  const m = text.match(/^(?:https?:\/\/)?(127\.0\.0\.1|localhost)(:\d{2,5})?(\/.*)?$/i);
  return m ? `http://${m[1]!.toLowerCase()}${m[2] ?? ''}${m[3] ?? '/'}` : null;
}

/** Qué puertos responden ahora mismo (cualquier respuesta cuenta, también un 404). */
export async function probePorts(ports: number[] = COMMON_PORTS, ms = 700): Promise<number[]> {
  const alive = await Promise.all(
    ports.map(async (port) => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), ms);
      try {
        await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD', signal: abort.signal });
        return port;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  return alive.filter((p): p is number => p !== null);
}

/** Un puerto propio por proyecto (fuera de los habituales): así nunca se enseña la página de otro. */
export const previewPort = (path: string): number => 8700 + ([...path].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100000, 7) % 90);

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Lo que enciende la vista previa de un proyecto en Debian, instalando lo que falte. Una app con `npm run dev` se arranca así
 * (o se usa su servidor, si ya hay uno); si no, se sirve la carpeta donde esté la página. Las marcas `@@` cuentan qué pasa.
 */
export function previewScript(path: string, serverRunning: boolean): string {
  return [
    'exec 2>&1; export DEBIAN_FRONTEND=noninteractive',
    `cd ${quote(path)} || exit 1`,
    // $1 orden, $2 nombre para la persona, el resto los paquetes.
    'need() { cmd=$1; name=$2; shift 2; command -v "$cmd" >/dev/null && return 0; echo "@@instalando $name"; apt-get update && apt-get install -y --no-install-recommends "$@"; command -v "$cmd" >/dev/null; }',
    'app() { need npm Node nodejs npm || exit 1; [ -d node_modules ] || { echo "@@instalando las librerías del proyecto"; npm install || exit 1; }; echo @@app; exec npm run "$1"; }',
    'has() { [ -f package.json ] && grep -q "\\"$1\\"[[:space:]]*:" package.json; }',
    serverRunning ? 'has dev && { echo @@encendido; exit 0; }' : 'has dev && app dev',
    'dir=; page=index.html; for d in . public dist build www docs src; do [ -f "$d/index.html" ] && { dir=$d; break; }; done',
    'if [ -z "$dir" ]; then f=$(find . -maxdepth 3 -name "*.html" -not -path "*/node_modules/*" | head -n 1); [ -n "$f" ] && { dir=$(dirname "$f"); page=$(basename "$f"); }; fi',
    '[ -n "$dir" ] || { has start && app start; echo @@sin-pagina; exit 3; }',
    'need python3 Python python3 || exit 1',
    'echo "@@pagina $page"',
    `exec python3 -u -m http.server ${previewPort(path)} --bind 127.0.0.1 --directory "$dir"`,
  ].join('\n');
}

export type PreviewEvent =
  | { kind: 'installing'; what: string }
  | { kind: 'page'; page: string }
  | { kind: 'app' }
  | { kind: 'running' }
  | { kind: 'empty' }
  | { kind: 'url'; url: string };

/** Lo que dice una línea de la salida; null si no importa. */
export function previewLine(line: string): PreviewEvent | null {
  // Los servidores de desarrollo colorean la dirección: se quitan esos códigos antes de leerla.
  const text = line.replace(/\u001b\[[0-9;]*m/g, '').trim();
  if (text.startsWith('@@instalando ')) return { kind: 'installing', what: text.slice(13) };
  if (text.startsWith('@@pagina ')) return { kind: 'page', page: text.slice(9) };
  if (text === '@@app') return { kind: 'app' };
  if (text === '@@encendido') return { kind: 'running' };
  if (text === '@@sin-pagina') return { kind: 'empty' };
  const m = text.match(/https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})(\/\S*)?/);
  return m ? { kind: 'url', url: `http://${m[1] === '0.0.0.0' ? '127.0.0.1' : m[1]}:${m[2]}${m[3] ?? '/'}` } : null;
}
