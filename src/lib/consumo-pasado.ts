/**
 * Consumo de Claude Code desde el inicio de cada proyecto (P003 y P025, aprobado el 2026-12-30 en P038): la app solo empezó a
 * guardar el total por proyecto el 30/12. Lo anterior se recupera de los registros que deja Claude Code en Debian
 * (`/root/.claude/projects/…/*.jsonl`): los tokens de cada respuesta y el costo acumulado de cada sesión (`cost-state`).
 *
 * Se suma por carpeta de trabajo (`cwd`), así entra también lo usado desde la terminal en esa carpeta. Al mezclar con lo que ya
 * llevaba la app se toma el mayor de cada campo: los registros incluyen lo que la app contó (no se suma dos veces) y, si Claude Code
 * borró registros viejos, no se pierde lo que la app ya tenía. Puro, salvo el guion que corre en Debian.
 */
import type { LifetimeSpent } from './claude-usage';

/** Carpetas donde Claude Code guarda sus registros: la de la Cuenta 1 y la de la Cuenta 2 (que enlaza a la misma, se cuenta una vez). */
export const CARPETAS_REGISTROS = ['/root/.claude/projects', '/root/.pyrohorns/cuentas-terminal/claude/projects'];

/**
 * Guion de Node (Node 24 está en el Debian de la app) que recorre los registros y escribe una línea
 * `CONSUMO {"<cwd>": {read, written, cost, turns}}`. Cada archivo se cuenta una vez (por su ruta real), cada respuesta una vez
 * (por su id) y el costo de una sesión es el último `totalCostUSD` de cada proceso (si baja, empezó otro proceso).
 */
export function guionConsumo(carpetas: string[] = CARPETAS_REGISTROS): string {
  return `
const fs = require('fs'), path = require('path');
const roots = ${JSON.stringify(carpetas)};
const files = [], seenFiles = new Set(), seenMsg = new Set(), out = {};
function walk(d) {
  let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of es) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.jsonl')) files.push(p);
  }
}
for (const r of roots) walk(r);
for (const f of files) {
  let real; try { real = fs.realpathSync(f); } catch { continue; }
  if (seenFiles.has(real)) continue;
  seenFiles.add(real);
  let text; try { text = fs.readFileSync(real, 'utf8'); } catch { continue; }
  let cwd = null, prev = 0, cost = 0, read = 0, written = 0, turns = 0;
  for (const line of text.split('\\n')) {
    if (!line) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    if (!cwd && typeof d.cwd === 'string') cwd = d.cwd;
    if (d.type === 'cost-state' && typeof d.totalCostUSD === 'number') {
      if (d.totalCostUSD < prev) cost += prev;
      prev = d.totalCostUSD;
    } else if (d.type === 'assistant' && d.message && d.message.usage) {
      const id = (d.sessionId || '') + ':' + (d.message.id || d.requestId || d.uuid);
      if (seenMsg.has(id)) continue;
      seenMsg.add(id);
      const u = d.message.usage, n = (k) => (typeof u[k] === 'number' ? u[k] : 0);
      read += n('input_tokens') + n('cache_creation_input_tokens') + n('cache_read_input_tokens');
      written += n('output_tokens');
    } else if (d.type === 'user' && !d.isMeta && !d.isSidechain && d.message) {
      const c = d.message.content;
      if (typeof c === 'string' || (Array.isArray(c) && c.some((x) => x && x.type === 'text'))) turns++;
    }
  }
  cost += prev;
  if (!cwd) continue;
  const o = out[cwd] || (out[cwd] = { read: 0, written: 0, cost: 0, turns: 0 });
  o.read += read; o.written += written; o.cost += cost; o.turns += turns;
}
process.stdout.write('CONSUMO ' + JSON.stringify(out) + '\\n');
`;
}

/** La orden para Debian: el guion va en base64 (sin problemas de comillas). Si Node falta, no escribe nada. */
export function ordenConsumo(base64: (s: string) => string, carpetas?: string[]): string {
  return `command -v node >/dev/null 2>&1 && echo '${base64(guionConsumo(carpetas))}' | base64 -d > /tmp/pyrohorns-consumo.js && node /tmp/pyrohorns-consumo.js; rm -f /tmp/pyrohorns-consumo.js`;
}

/** Lee la línea `CONSUMO {…}` de la salida. Null si no está o no se entiende. */
export function leerConsumo(salida: string): Record<string, LifetimeSpent> | null {
  const linea = salida.split('\n').find((l) => l.startsWith('CONSUMO '));
  if (!linea) return null;
  try {
    const datos = JSON.parse(linea.slice('CONSUMO '.length)) as Record<string, Partial<LifetimeSpent>>;
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    return Object.fromEntries(
      Object.entries(datos).map(([cwd, s]) => [cwd, { read: num(s.read), written: num(s.written), cost: num(s.cost), turns: num(s.turns) }]),
    );
  } catch {
    return null;
  }
}

/**
 * De carpeta de Debian a la clave del proyecto en la app (su ruta en el teléfono). Si una clave conocida contiene esa carpeta (o es
 * ella), se usa la más profunda; si no, `/workspace/…` se traduce a la carpeta de Linux de la app y lo demás queda igual.
 */
export function claveDeCarpeta(cwd: string, conocidas: string[], aDebian: (clave: string) => string | null, workspace: string): string {
  // La conocida más profunda que contiene la carpeta (una subcarpeta del proyecto cuenta para el proyecto).
  let mejor: string | null = null;
  let largo = -1;
  for (const k of conocidas) {
    const d = aDebian(k);
    if (d && (cwd === d || cwd.startsWith(`${d}/`)) && d.length > largo) {
      mejor = k;
      largo = d.length;
    }
  }
  if (mejor) return mejor;
  if (workspace && (cwd === '/workspace' || cwd.startsWith('/workspace/'))) return `${workspace}${cwd.slice('/workspace'.length)}`;
  return cwd;
}

/** Junta lo de los registros (por clave de proyecto) con lo que ya llevaba la app: el mayor de cada campo. */
export function mezclarConsumo(actual: Record<string, LifetimeSpent>, pasado: Record<string, LifetimeSpent>): Record<string, LifetimeSpent> {
  const out = { ...actual };
  for (const [clave, p] of Object.entries(pasado)) {
    if (p.turns === 0 && p.cost === 0) continue;
    const a = out[clave];
    out[clave] = a ? { read: Math.max(a.read, p.read), written: Math.max(a.written, p.written), cost: Math.max(a.cost, p.cost), turns: Math.max(a.turns, p.turns) } : p;
  }
  return out;
}

/** Suma por clave de proyecto lo de varias carpetas que caen en la misma clave. */
export function porProyecto(porCarpeta: Record<string, LifetimeSpent>, clave: (cwd: string) => string): Record<string, LifetimeSpent> {
  const out: Record<string, LifetimeSpent> = {};
  for (const [cwd, s] of Object.entries(porCarpeta)) {
    const k = clave(cwd);
    const o = out[k] ?? { read: 0, written: 0, cost: 0, turns: 0 };
    out[k] = { read: o.read + s.read, written: o.written + s.written, cost: o.cost + s.cost, turns: o.turns + s.turns };
  }
  return out;
}

/** Cada cuánto se vuelve a leer los registros (leerlos todos tarda; lo nuevo ya lo cuenta la app al momento). */
export const CADA_CUANTO_MS = 6 * 3600_000;
