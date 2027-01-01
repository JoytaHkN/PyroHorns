// P101 (fases 1 y 2): OpenCode en el PC. El puente de terminal manda cada orden al núcleo Rust, la instalación comprueba tamaño y huella,
// la llave de cada cuenta va cifrada en el almacén del equipo y la carpeta de trabajo es la de proyectos del PC.
import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

const llamadas: { op: string; args: Record<string, unknown>; modo: 'sync' | 'async' }[] = [];
const almacen: Record<string, string> = {};
let instalado = false;
let huella = '';
let tamano = 0;
const borrados: string[] = [];
(globalThis as { pyrohornsDesktop?: unknown }).pyrohornsDesktop = {
  paths: { document: 'file:///d', cache: 'file:///c', bundle: 'file:///b' },
  storeGet: (k: string) => almacen[k] ?? null,
  storeSet: (k: string, v: string) => void (almacen[k] = v),
  fsSync: (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args, modo: 'sync' });
    if (op === 'opencode_info') return { version: 'v2.7.0', installed: instalado, os: 'linux', arch: 'x86_64', projects: 'file:///home/u/PyroHorns/proyectos', projectsPath: '/home/u/PyroHorns/proyectos' };
    if (op === 'opencode_status') return { running: true, port: 4321, username: 'opencode', password: 'p' };
    if (op === 'info') return { exists: true, isDirectory: false, size: tamano, mtime: null, ctime: null };
    return null;
  },
  fsAsync: async (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args, modo: 'async' });
    if (op === 'opencode_start') return { port: 4321, username: 'opencode', password: 'p' };
    if (op === 'digest') return huella;
    if (op === 'delete') borrados.push(String(args.path));
    return null;
  },
  fsDownload: async (url: string, dest: string, uuid: string) => {
    llamadas.push({ op: 'download', args: { url, dest, uuid }, modo: 'async' });
    return dest;
  },
  onDownload: () => () => undefined,
};

async function main() {
  const datos = await import('../src/data/opencode-pc');
  const rust = readFileSync('desktop-tauri/src/opencode.rs', 'utf8');
  check(rust.includes(`pub const VERSION: &str = "${datos.OPENCODE_PC_VERSION}";`), 'la versión de TypeScript y la de Rust son la misma');
  for (const p of Object.values(datos.OPENCODE_PC)) {
    check(/^[0-9a-f]{64}$/.test(p.sha256) && p.bytes > 1e6 && p.url.includes(datos.OPENCODE_PC_VERSION), 'cada paquete lleva su huella, tamaño y versión');
  }
  check(datos.OPENCODE_PC.linux.ext === 'tar.gz' && datos.OPENCODE_PC.windows.ext === 'zip', 'Linux en tar.gz y Windows en zip');

  const t = await import('../modules/pyrohorns-llama/src/terminal');
  check(t.cliInstalled('opencode') === false, 'sin instalar, cliInstalled dice que no');
  check(t.cliInstalled('claude') === false, 'los demás agentes no existen en el PC');
  instalado = true;
  check(t.cliInstalled('opencode') === true, 'instalado, cliInstalled dice que sí');
  await t.openCodeStart(false, null);
  await t.openCodeStart(false, '/root/x/data');
  const arranques = llamadas.filter((l) => l.op === 'opencode_start');
  check(arranques[0]!.args.account === 'app' && arranques[1]!.args.account === 'terminal', 'la cuenta 2 arranca con su propia carpeta');
  t.openCodeConfig('{"a":1}');
  await t.openCodeStart(false, null);
  check(llamadas.filter((l) => l.op === 'opencode_start').at(-1)!.args.config === '{"a":1}', 'la config extra viaja al arrancar');
  check(t.openCodeStatus().port === 4321 && t.openCodeStatus().running, 'el estado viene del núcleo');
  t.openCodeStop();
  check(llamadas.some((l) => l.op === 'opencode_stop'), 'parar llega al núcleo');

  const pc = await import('../src/lib/opencode-pc');
  check(pc.enPc() && pc.carpetaTrabajoOpenCode() === '/home/u/PyroHorns/proyectos', 'la carpeta de trabajo es la de proyectos del PC');
  check(pc.noSePuedeInstalar(pc.infoOpenCodePc()) === null, 'x86-64 con Linux se puede instalar');
  check(pc.noSePuedeInstalar({ ...pc.infoOpenCodePc()!, arch: 'aarch64' })?.includes('ARM') === true, 'ARM no');
  check(pc.noSePuedeInstalar({ ...pc.infoOpenCodePc()!, os: 'macos' }) !== null, 'macOS no desde aquí');

  pc.guardarLlaveOpenCodePc('app', '  llave-de-ejemplo-123  ');
  check(pc.llaveOpenCodePc('app') === 'llave-de-ejemplo-123' && pc.llaveOpenCodePc('terminal') === null, 'la llave se guarda por cuenta y sin espacios');
  pc.borrarLlaveOpenCodePc('app');
  check(pc.llaveOpenCodePc('app') === null, 'borrar la llave la quita');

  // Instalación: con huella mala se borra y no se extrae; con la buena se extrae.
  instalado = false;
  tamano = datos.OPENCODE_PC.linux.bytes;
  huella = 'x'.repeat(64);
  let error = '';
  await pc.instalarOpenCodePc().catch((e: Error) => (error = e.message));
  check(/huella/.test(error) && borrados.length === 1 && !llamadas.some((l) => l.op === 'opencode_extract'), 'huella distinta: se borra y no se extrae');
  huella = datos.OPENCODE_PC.linux.sha256;
  await pc.instalarOpenCodePc();
  const extraer = llamadas.find((l) => l.op === 'opencode_extract');
  check(!!extraer && String(extraer.args.archive).endsWith('opencode-v2.7.0.tar.gz'), 'huella buena: se extrae el paquete descargado');
  const bajada = llamadas.filter((l) => l.op === 'download').at(-1)!;
  check(bajada.args.url === datos.OPENCODE_PC.linux.url, 'se baja el paquete de Linux');
  done();
}
void main();
