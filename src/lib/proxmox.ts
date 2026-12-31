/**
 * P066: Panel Proxmox «Tus máquinas» (ver, encender/apagar, 📸 instantáneas y ↩ volver atrás).
 *
 * - Módulo PURO (sin React Native ni Expo): valida direcciones, construye las peticiones y el guion Node que se ejecuta en el
 *   Debian de la app, interpreta respuestas y traduce errores de permisos a español claro.
 * - Por qué desde Debian y no con `fetch` de React Native: Android bloquea HTTP fuera de loopback y RN rechaza el certificado
 *   autofirmado típico de Proxmox (`https://IP:8006`). En Debian usamos `https` de Node con `rejectUnauthorized: false` SOLO para
 *   el host Proxmox que el usuario configura (su LAN o Tailscale). Login por token (`Authorization: PVEAPIToken=…`), sin tickets ni CSRF.
 * - S5 y S9: el secreto viaja en un fichero temporal con permisos 0600 que el guion borra al terminar (`trap`), nunca en los
 *   argumentos de un proceso (`ps`), nunca en AsyncStorage ni en `diag`.
 */

export const PVE_ROL = 'PyroLab';
export const PVE_USUARIO = 'pyro-lab@pve';
export const PVE_TOKEN_NOMBRE = 'telefono';
export const PVE_TOKEN_COMPLETO = `${PVE_USUARIO}!${PVE_TOKEN_NOMBRE}`;
/** Privilegios mínimos: ver (VM.Audit), encender/apagar (VM.PowerMgmt), instantáneas (VM.Snapshot) y volver atrás (VM.Snapshot.Rollback). */
export const PVE_PRIVILEGIOS = 'VM.Audit VM.PowerMgmt VM.Snapshot VM.Snapshot.Rollback';

export type TipoVm = 'qemu' | 'lxc';

export interface VmProxmox {
  node: string;
  vmid: number;
  tipo: TipoVm;
  nombre: string;
  estado: string;
  encendida: boolean;
  ramMb: number;
  maxRamMb: number;
  esPlantilla: boolean;
}

export interface SnapshotProxmox {
  nombre: string;
  descripcion: string;
  fecha: number | null;
}

export interface NodoProxmox {
  nombre: string;
  estado: string;
  memMb: number;
  maxMemMb: number;
}

export interface ConexionProxmox {
  /** URL base normalizada, p. ej. https://192.0.2.10:8006 */
  url: string;
  /** Identificador completo del token, p. ej. pyro-lab@pve!telefono */
  tokenId: string;
}

export type AccionPve = 'start' | 'shutdown' | 'stop';

export type OperacionPve =
  | { tipo: 'listar' }
  | { tipo: 'instantaneas'; vm: Pick<VmProxmox, 'node' | 'vmid' | 'tipo'> }
  | { tipo: 'accion'; vm: Pick<VmProxmox, 'node' | 'vmid' | 'tipo'>; accion: AccionPve }
  | { tipo: 'snapshot'; vm: Pick<VmProxmox, 'node' | 'vmid' | 'tipo'>; nombre: string; descripcion?: string }
  | {
      tipo: 'rollback';
      vm: Pick<VmProxmox, 'node' | 'vmid' | 'tipo'>;
      nombre: string;
      arrancarDespues: boolean;
      /** Solo si el usuario lo elige tras un apagado normal lento: status/stop en vez de shutdown. */
      forzarApagado?: boolean;
    };

// ---------------------------------------------------------------------------
// Validación y normalización
// ---------------------------------------------------------------------------

/** Normaliza «192.168.1.50», «192.168.1.50:8006» o «https://…:8006/api2/json» a «https://host:8006». */
export function normalizarBaseUrl(entrada: string): string {
  let s = entrada.trim();
  if (!s) return '';
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname) return '';
    const proto = u.protocol === 'http:' ? 'http:' : 'https:';
    const puerto = u.port ? `:${u.port}` : ':8006';
    const host = u.hostname.includes(':') && !u.hostname.startsWith('[') ? `[${u.hostname}]` : u.hostname;
    return `${proto}//${host}${puerto}`;
  } catch {
    return '';
  }
}

export function validarConexion(url: string, tokenId: string): { ok: true; base: string } | { ok: false; error: string } {
  const base = normalizarBaseUrl(url);
  if (!base) return { ok: false, error: 'Escribe la dirección de Proxmox, por ejemplo 192.168.1.50 o https://192.168.1.50:8006.' };
  if (/[\s@]/.test(base) || base.includes('/api2')) return { ok: false, error: 'La dirección no es válida: usa solo la IP o nombre del PC (sin @ ni rutas).' };
  if (!validarTokenId(tokenId)) {
    return { ok: false, error: 'El identificador del token debe ser usuario@reino!nombre, por ejemplo pyro-lab@pve!telefono.' };
  }
  return { ok: true, base };
}

export function validarTokenId(tokenId: string): boolean {
  return /^[^\s@!]+@[^\s@!]+![^\s@!]+$/.test(tokenId.trim());
}

export function cabeceraToken(tokenId: string, secreto: string): string {
  return `PVEAPIToken=${tokenId.trim()}=${secreto.trim()}`;
}

/** Proxmox exige nombres de instantánea alfanuméricos que empiezan por letra (con - y _). */
export function validarNombreSnapshot(nombre: string): { ok: true; nombre: string } | { ok: false; error: string } {
  const n = nombre.trim();
  if (!n) return { ok: false, error: 'Ponle un nombre a la instantánea (por ejemplo «limpio»).' };
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(n)) {
    return { ok: false, error: 'Usa letras, números, guion o guion bajo, que empiece por letra (sin tildes ni espacios, máx. 40).' };
  }
  return { ok: true, nombre: n };
}

/** Nombre automático válido con fecha local: «antes-20261231-1530». */
export function nombreSnapshotSugerido(prefijo = 'antes', ahora: Date = new Date()): string {
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${prefijo}-${ahora.getFullYear()}${p2(ahora.getMonth() + 1)}${p2(ahora.getDate())}-${p2(ahora.getHours())}${p2(ahora.getMinutes())}`;
}

// ---------------------------------------------------------------------------
// Parseo de respuestas de la API de Proxmox
// ---------------------------------------------------------------------------

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function parseVms(datos: unknown): VmProxmox[] {
  const arr = Array.isArray(datos) ? datos : lista(obj(datos).data);
  const vms: VmProxmox[] = [];
  for (const bruto of arr) {
    const r = obj(bruto);
    const tipo: TipoVm | null = r.type === 'lxc' ? 'lxc' : r.type === 'qemu' ? 'qemu' : null;
    const vmid = Number(r.vmid);
    const node = typeof r.node === 'string' ? r.node : '';
    if (!tipo || !Number.isInteger(vmid) || vmid <= 0 || !node) continue;
    const maxRamMb = Math.round(Number(r.maxmem ?? 0) / (1024 * 1024));
    const ramMb = Math.round(Number(r.mem ?? 0) / (1024 * 1024));
    const estado = typeof r.status === 'string' ? r.status : 'desconocido';
    vms.push({
      node,
      vmid,
      tipo,
      nombre: typeof r.name === 'string' && r.name ? r.name : `${tipo.toUpperCase()} ${vmid}`,
      estado,
      encendida: estado === 'running',
      ramMb,
      maxRamMb,
      esPlantilla: Number(r.template ?? 0) === 1,
    });
  }
  return vms
    .filter((v) => !v.esPlantilla)
    .sort((a, b) => a.vmid - b.vmid || a.node.localeCompare(b.node));
}

export function parseNodos(datos: unknown): NodoProxmox[] {
  const arr = Array.isArray(datos) ? datos : lista(obj(datos).data);
  return arr
    .map(obj)
    .filter((r) => typeof r.node === 'string')
    .map((r) => ({
      nombre: String(r.node),
      estado: String(r.status ?? ''),
      memMb: Math.round(Number(r.mem ?? 0) / (1024 * 1024)),
      maxMemMb: Math.round(Number(r.maxmem ?? 0) / (1024 * 1024)),
    }));
}

/** Filtra la entrada especial «current» («You are here») y ordena de más nueva a más antigua. */
export function parseSnapshots(datos: unknown): SnapshotProxmox[] {
  const arr = Array.isArray(datos) ? datos : lista(obj(datos).data);
  return arr
    .map(obj)
    .filter((r) => typeof r.name === 'string' && r.name !== 'current')
    .map((r) => ({
      nombre: String(r.name),
      descripcion: typeof r.description === 'string' ? r.description : '',
      fecha: Number(r.snaptime) > 0 ? Number(r.snaptime) * 1000 : null,
    }))
    .sort((a, b) => (b.fecha ?? 0) - (a.fecha ?? 0));
}

/** Extrae el objeto JSON de la salida de `linuxRun` («<codigo>\n…@@PVE:<base64>\n»). */
export function parseSalidaPve(salidaLinuxRun: string): { ok: true; data: unknown } | { ok: false; error: string; status?: number; codigo?: string; fase?: string } {
  const crudo = String(salidaLinuxRun ?? '');
  const salto = crudo.indexOf('\n');
  const codigoProceso = salto >= 0 ? Number(crudo.slice(0, salto).trim()) : NaN;
  const cuerpo = salto >= 0 ? crudo.slice(salto + 1) : crudo;
  const lineas = cuerpo.split('\n');
  const marca = [...lineas].reverse().find((l) => l.startsWith('@@PVE:'));
  if (!marca) {
    const detalle = cuerpo
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.includes('PVEAPIToken'))
      .slice(-4)
      .join(' ')
      .slice(0, 240);
    return {
      ok: false,
      error:
        (Number.isFinite(codigoProceso) && codigoProceso !== 0
          ? `No se pudo hablar con Debian (código ${codigoProceso}). ${detalle}`
          : 'No llegó respuesta del guion de Proxmox en Debian.') + ' Revisa que Debian esté instalado y el PC encendido.',
    };
  }
  try {
    const texto = decodeBase64Utf8(marca.slice('@@PVE:'.length).trim());
    const j = JSON.parse(texto) as Record<string, unknown>;
    if (j.ok === true) return { ok: true, data: j.datos };
    return {
      ok: false,
      error: String(j.error ?? 'Error desconocido de Proxmox.'),
      status: typeof j.status === 'number' ? j.status : undefined,
      codigo: typeof j.codigo === 'string' ? j.codigo : undefined,
      fase: typeof j.fase === 'string' ? j.fase : undefined,
    };
  } catch {
    return { ok: false, error: 'La respuesta del panel de Proxmox venía incompleta. Inténtalo otra vez.' };
  }
}

function decodeBase64Utf8(b64: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const limpio = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < limpio.length; i += 4) {
    const a = chars.indexOf(limpio[i] ?? 'A');
    const b = chars.indexOf(limpio[i + 1] ?? 'A');
    const c = limpio[i + 2] === '=' || !limpio[i + 2] ? 0 : chars.indexOf(limpio[i + 2]!);
    const d = limpio[i + 3] === '=' || !limpio[i + 3] ? 0 : chars.indexOf(limpio[i + 3]!);
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    bytes.push((n >> 16) & 255);
    if (limpio[i + 2] !== '=' && limpio[i + 2] !== undefined) bytes.push((n >> 8) & 255);
    if (limpio[i + 3] !== '=' && limpio[i + 3] !== undefined) bytes.push(n & 255);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const c = bytes[i]!;
    if (c < 0x80) out += String.fromCharCode(c);
    else if (c < 0x800) out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[++i]! & 0x3f));
    else out += String.fromCharCode(((c & 0x0f) << 12) | ((bytes[++i]! & 0x3f) << 6) | (bytes[++i]! & 0x3f));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Explicación de errores (401, 403 con privilegios concretos, red/Tailscale…)
// ---------------------------------------------------------------------------

export type TipoAccionError = 'ver' | 'start' | 'shutdown' | 'stop' | 'snapshot' | 'rollback' | 'instantaneas';

const PRIVILEGIO_DE_ACCION: Record<TipoAccionError, string> = {
  ver: 'VM.Audit',
  instantaneas: 'VM.Audit',
  start: 'VM.PowerMgmt',
  shutdown: 'VM.PowerMgmt',
  stop: 'VM.PowerMgmt',
  snapshot: 'VM.Snapshot',
  rollback: 'VM.Snapshot.Rollback',
};

export function privilegioDeAccion(accion: TipoAccionError): string {
  return PRIVILEGIO_DE_ACCION[accion];
}

/** Saca «VM.Snapshot.Rollback» de mensajes de Proxmox como «missing ACL permission on /vms/102 (need VM.Snapshot.Rollback)». */
export function privilegioMencionado(mensaje: string): string | null {
  const m = /need\s+([A-Z][A-Za-z.]+)/i.exec(mensaje) ?? /privilege\s+([A-Z][A-Za-z.]+)/i.exec(mensaje);
  return m ? m[1]! : null;
}

export function explicarErrorPve(
  status: number | undefined,
  mensajeApi: string,
  accion: TipoAccionError = 'ver',
  opciones: { usuario?: string; rol?: string; codigo?: string; fase?: string } = {},
): string {
  const msg = mensajeApi.trim();
  if (opciones.codigo === 'apagado_lento') {
    return 'La máquina sigue encendida después de 45 segundos de apagado normal y Proxmox no revierte una instantánea de disco con la VM encendida. Puedes reintentar «Revertir» con apagado forzado (se pierde lo no guardado, igual que al quitar el cable).';
  }
  if (status === 401) {
    return 'Proxmox rechazó la llave (401): el token ya no vale, caducó o está mal copiado. Revisa «Token ID» (usuario@reino!nombre) y «Secret» en el formulario, o genera otro token con la orden del paso 1-D.';
  }
  if (status === 403) {
    const mencionado = privilegioMencionado(msg);
    const falta = mencionado ?? PRIVILEGIO_DE_ACCION[accion];
    const base = `Falta el permiso ${falta} para esta acción (Proxmox respondió 403).`;
    const extra =
      falta === 'VM.Snapshot.Rollback'
        ? ' ¡Ojo! Poder hacer instantáneas (VM.Snapshot) NO da permiso para volver atrás: revertir exige VM.Snapshot.Rollback aparte.'
        : '';
    if (opciones.usuario && opciones.rol) {
      const basePrivs = ['VM.Audit', 'VM.PowerMgmt', 'VM.Snapshot', 'VM.Snapshot.Rollback'];
      const extraPrivs = falta && !basePrivs.includes(falta) ? [falta] : [];
      const privilegiosCompletos = [...basePrivs, ...extraPrivs].join(' ');
      return `${base}${extra}\n\nEn la Shell de Proxmox (con root) corrige el rol con:\npveum role modify ${opciones.rol} --privs "${privilegiosCompletos}"\n\n(Y asegúrate de dar el permiso al usuario, no solo a otro nombre: pveum acl modify /vms -user ${opciones.usuario} -role ${opciones.rol}.)`;
    }
    return `${base}${extra}\n\nEn la Shell de Proxmox añade «${falta}» al rol que usa tu token con «pveum role modify TU-ROL --privs …» y revisa el ACL sobre /vms.`;
  }
  if (status === 404) {
    return `No se encontró la máquina o instantánea en Proxmox (404). ${msg.includes('snapshot') ? '¿El nombre de la instantánea existe aún? Refresca la lista.' : 'Puede que la VM se haya borrado o cambiado de nodo: pulsa Actualizar.'}`;
  }
  if (status === 0 || !status || /ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|ETIMEDOUT|timeout|socket hang up|ECONNRESET|certificate/i.test(msg)) {
    return (
      'No pude conectar con Proxmox desde el Debian del teléfono. Comprueba:\n' +
      '• Que el PC con Proxmox está encendido y con la IP correcta (puerto 8006).\n' +
      '• Que el teléfono está en la misma Wi-Fi que el laboratorio, o con Tailscale conectado en ambos si lo estás haciendo por Tailscale (instala Tailscale también en Proxmox si accedes desde fuera).\n' +
      `Detalle técnico: ${msg.slice(0, 160) || 'sin conexión'}`
    );
  }
  return `Proxmox respondió un error${status ? ` (${status})` : ''}: ${msg.slice(0, 260)}`;
}

// ---------------------------------------------------------------------------
// Guion Node que corre en Debian (token fuera de `ps`, fichero 0600 con trap)
// ---------------------------------------------------------------------------

function b64Utf8(texto: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    let c = texto.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const n = (a << 16) | (b << 8) | c;
    out += chars[(n >> 18) & 63]! + chars[(n >> 12) & 63]! + (i + 1 < bytes.length ? chars[(n >> 6) & 63]! : '=') + (i + 2 < bytes.length ? chars[n & 63]! : '=');
  }
  return out;
}

/**
 * Construye el script de shell para `linuxRun`/`runJob` que ejecuta UNA operación del panel (algunas internas encadenan pasos en Node).
 * `op` NO contiene el secreto: el secreto se pasa aparte en `secreto` y solo se escribe a un fichero 0600 borrado por `trap`.
 */
export function scriptOperacionPve(conn: ConexionProxmox, secreto: string, op: OperacionPve): string {
  const base = normalizarBaseUrl(conn.url);
  const auth = cabeceraToken(conn.tokenId, secreto);
  const descriptor = JSON.stringify({ base, op });
  const nodeSrc = NODE_PVE_SOURCE;
  const b64Auth = b64Utf8(auth);
  const b64Desc = b64Utf8(descriptor);
  const b64Node = b64Utf8(nodeSrc);
  return [
    'umask 077',
    'D=$(mktemp -d /tmp/pyro-pve.XXXXXX) || exit 9',
    'trap \'rm -rf "$D"\' EXIT INT TERM',
    `echo '${b64Auth}' | base64 -d > "$D/auth"`,
    `echo '${b64Desc}' | base64 -d > "$D/op.json"`,
    `echo '${b64Node}' | base64 -d > "$D/run.mjs"`,
    'PVE_AUTH_FILE="$D/auth" PVE_OP_FILE="$D/op.json" node "$D/run.mjs"',
  ].join('\n');
}

/** Segundos de `linuxRun` recomendados según la operación (rollback puede esperar al apagado). */
export function segundosOperacion(op: OperacionPve): number {
  if (op.tipo === 'rollback') return op.forzarApagado ? 120 : 200;
  if (op.tipo === 'snapshot') return 90;
  if (op.tipo === 'accion' && op.accion !== 'start') return 60;
  return 45;
}

/** Programa Node (ESM, sin dependencias) que corre en Debian. Lee auth y op de ficheros, nunca de argv. */
export const NODE_PVE_SOURCE = `
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';

const salir = (obj) => {
  process.stdout.write('@@PVE:' + Buffer.from(JSON.stringify(obj), 'utf8').toString('base64') + '\\n');
  process.exit(0);
};

let auth = '';
let conf = { base: '', op: { tipo: '' } };
try {
  auth = fs.readFileSync(process.env.PVE_AUTH_FILE, 'utf8').trim();
  conf = JSON.parse(fs.readFileSync(process.env.PVE_OP_FILE, 'utf8'));
} catch (e) {
  salir({ ok: false, status: 0, error: 'No pude preparar las credenciales temporales en Debian: ' + (e && e.message) });
}

const baseUrl = new URL(conf.base);
const cliente = baseUrl.protocol === 'http:' ? http : https;
const op = conf.op;

function api(metodo, ruta, params) {
  return new Promise((resolve) => {
    let body = '';
    const headers = { Authorization: auth, Accept: 'application/json' };
    if (params && Object.keys(params).length) {
      body = Object.entries(params).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&');
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = cliente.request({
      protocol: baseUrl.protocol,
      hostname: baseUrl.hostname,
      port: baseUrl.port || (baseUrl.protocol === 'http:' ? 80 : 443),
      path: '/api2/json' + ruta,
      method: metodo,
      headers,
      rejectUnauthorized: false,
      timeout: 20000,
    }, (res) => {
      let txt = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (txt.length < 2_000_000) txt += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(txt); } catch {}
        const status = res.statusCode || 0;
        if (status >= 200 && status < 300) resolve({ ok: true, status, data: json && 'data' in json ? json.data : json });
        else {
          const det = (json && (json.errors ? JSON.stringify(json.errors) : json.message)) || txt || res.statusMessage || '';
          const limpio = String(det).replace(/PVEAPIToken=[^\\s'"]+/g, '[token oculto]').slice(0, 500);
          resolve({ ok: false, status, error: limpio });
        }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', (e) => resolve({ ok: false, status: 0, error: (e && e.code ? e.code + ': ' : '') + (e && e.message ? e.message : String(e)) }));
    if (body) req.write(body);
    req.end();
  });
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const rutaVm = (vm) => '/nodes/' + encodeURIComponent(vm.node) + '/' + vm.tipo + '/' + encodeURIComponent(String(vm.vmid));

async function listar() {
  let r = await api('GET', '/cluster/resources?type=vm');
  let vms = [];
  if (r.ok && Array.isArray(r.data)) {
    vms = r.data;
  } else {
    const nodos = await api('GET', '/nodes');
    if (!nodos.ok) return { ok: false, status: nodos.status, error: nodos.error };
    for (const n of (nodos.data || [])) {
      for (const tipo of ['qemu', 'lxc']) {
        const l = await api('GET', '/nodes/' + encodeURIComponent(n.node) + '/' + tipo);
        if (l.ok && Array.isArray(l.data)) for (const it of l.data) vms.push({ ...it, node: n.node, type: tipo });
      }
    }
  }
  // Solo los campos que usa la app: la respuesta queda pequeña y no llega al corte de 10 000 caracteres de linuxRun.
  const slimVms = vms.map((x) => ({ node: x.node, vmid: x.vmid, type: x.type, name: x.name || '', status: x.status || '', mem: x.mem || 0, maxmem: x.maxmem || 0, template: x.template ? 1 : 0 }));
  const nodosR = await api('GET', '/nodes');
  const slimNodos = (nodosR.ok && Array.isArray(nodosR.data) ? nodosR.data : []).map((n) => ({ node: n.node, status: n.status || '', mem: n.mem || 0, maxmem: n.maxmem || 0 }));
  return { ok: true, datos: { vms: slimVms, nodos: slimNodos } };
}

async function estadoVm(vm) {
  const r = await api('GET', rutaVm(vm) + '/status/current');
  if (!r.ok) return null;
  return (r.data && r.data.status) || '';
}

async function esperarApagado(vm, msMax) {
  const fin = Date.now() + msMax;
  while (Date.now() < fin) {
    const st = await estadoVm(vm);
    if (st === 'stopped') return true;
    await dormir(2500);
  }
  return (await estadoVm(vm)) === 'stopped';
}

async function main() {
  if (op.tipo === 'listar') {
    const r = await listar();
    if (!r.ok) return salir(r);
    return salir({ ok: true, datos: r.datos });
  }
  if (op.tipo === 'instantaneas') {
    const r = await api('GET', rutaVm(op.vm) + '/snapshot');
    if (!r.ok) return salir(r);
    return salir({ ok: true, datos: r.data });
  }
  if (op.tipo === 'accion') {
    const r = await api('POST', rutaVm(op.vm) + '/status/' + op.accion);
    if (!r.ok) return salir(r);
    return salir({ ok: true, datos: { tarea: r.data || null } });
  }
  if (op.tipo === 'snapshot') {
    const params = { snapname: op.nombre, vmstate: 0 };
    if (op.descripcion) params.description = op.descripcion;
    const r = await api('POST', rutaVm(op.vm) + '/snapshot', params);
    if (!r.ok) return salir(r);
    return salir({ ok: true, datos: { tarea: r.data || null } });
  }
  if (op.tipo === 'rollback') {
    const st = await estadoVm(op.vm);
    if (st === null) return salir({ ok: false, status: 404, error: 'No se pudo leer el estado actual de la máquina.' });
    if (st === 'running') {
      const ap = await api('POST', rutaVm(op.vm) + '/status/' + (op.forzarApagado ? 'stop' : 'shutdown'));
      if (!ap.ok) return salir(ap);
      const okOff = await esperarApagado(op.vm, op.forzarApagado ? 25000 : 45000);
      if (!okOff) return salir({ ok: false, status: 0, codigo: 'apagado_lento', fase: 'apagar', error: 'La VM no terminó de apagarse.' });
    }
    const rb = await api('POST', rutaVm(op.vm) + '/snapshot/' + encodeURIComponent(op.nombre) + '/rollback');
    if (!rb.ok) return salir(rb);
    let arranque = null;
    if (op.arrancarDespues) {
      arranque = await api('POST', rutaVm(op.vm) + '/status/start');
      if (!arranque.ok) return salir({ ok: false, status: arranque.status, fase: 'arrancar', error: 'La instantánea sí se revirtió, pero no pude volver a encenderla: ' + arranque.error });
    }
    return salir({ ok: true, datos: { revertida: op.nombre, arrancada: !!op.arrancarDespues } });
  }
  return salir({ ok: false, status: 400, error: 'Operación no reconocida.' });
}

main().catch((e) => salir({ ok: false, status: 0, error: (e && e.message) ? e.message : String(e) }));
`;
