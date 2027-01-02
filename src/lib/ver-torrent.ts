/**
 * P131: «Ver mientras baja» (EXPERIMENTAL). Un torrent se ve en la tele mientras se descarga: WebTorrent (webtorrent-cli, MIT) baja las
 * partes que el reproductor va pidiendo y las sirve por la red local con rangos (adelantar un video a la mitad responde en décimas de
 * segundo). La tele abre esa dirección por adb. Si se queda pegado (sin semillas, sin avance, muy lento), se cambia solo a «bajar
 * primero». Puro: el guion, la lectura de su salida y la regla del cambio; quien lo corre es `store/ver-torrent.ts`.
 * Usa solo material que tengas derecho a bajar.
 */
import { isInfoHash, isMagnet, isTorrentUrl } from './torrents';

export const WEBTORRENT_VERSION = '6.0.1';
export const PUERTO_TORRENT = 8976;
/** Dentro del espacio privado de la app (rápido; el de /sdcard es lento para escribir a pedazos). */
export const CARPETA_VER = '/workspace/descargas/ver';

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export const idVerValido = (id: string): boolean => id.length < 2000 && (isMagnet(id) || isInfoHash(id) || isTorrentUrl(id));

/** Instala WebTorrent la primera vez (versión fija) y lo deja sirviendo el video. Imprime `IP:` y, más tarde, `Server running at: …`. */
export function verTorrentScript(id: string, puerto = PUERTO_TORRENT): string {
  if (!idVerValido(id)) throw new Error('Pega un enlace magnet, el código del torrent o la dirección de su .torrent.');
  if (!(puerto >= 1024 && puerto <= 65535)) throw new Error('Puerto no válido.');
  const arg = isInfoHash(id) ? id.trim().replace(/^(urn:)?btih:/i, '') : id.trim();
  return [
    'exec 2>&1',
    'D="$HOME/.pyrohorns/webtorrent"',
    'if [ ! -f "$D/node_modules/webtorrent-cli/bin/cmd.js" ]; then',
    '  command -v node >/dev/null 2>&1 || { echo "SIN_NODE"; exit 3; }',
    '  mkdir -p "$D" && cd "$D" && echo "INSTALANDO" && npm install --no-audit --no-fund --loglevel=error webtorrent-cli@' + WEBTORRENT_VERSION + ' || { echo "FALLO_INSTALAR"; exit 4; }',
    'fi',
    `mkdir -p ${q(CARPETA_VER)}`,
    `node -e "const s=require('dgram').createSocket('udp4');s.connect(1,'10.255.255.255',()=>{console.log('IP:'+s.address().address);s.close()})"`,
    `exec node "$D/node_modules/webtorrent-cli/bin/cmd.js" download ${q(arg)} --port ${puerto} -o ${q(CARPETA_VER)}`,
  ].join('\n');
}

/** `9.4 MB/s`, `123 MB`, `165 B/s`, `62 kB/s` → bytes (pretty-bytes usa base 1000). */
export function aBytes(texto: string): number {
  const m = /^\s*([\d.]+)\s*(B|kB|KB|MB|GB|TB)/.exec(texto);
  if (!m) return 0;
  const k = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 }[m[2] as 'B'];
  return Math.round(Number(m[1]) * k);
}

export interface Estado {
  ip?: string;
  /** La dirección del video tal como la imprimió WebTorrent (con `localhost`). */
  servidor?: string;
  velocidad?: number;
  bajado?: number;
  total?: number;
  peers?: number;
  conectados?: number;
  segundos?: number;
  instalando?: boolean;
  error?: string;
}

// eslint-disable-next-line no-control-regex
const sinColor = (t: string) => t.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');

/** Una línea de lo que imprime WebTorrent → lo que dice (puede decir varias cosas a la vez; las partes sin dato no salen). */
export function leerWebtorrent(linea: string): Estado {
  const t = sinColor(linea).trim();
  const o: Estado = {};
  const ip = /^IP:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(t);
  if (ip) o.ip = ip[1]!;
  const srv = /Server running at:\s*(http:\/\/\S+)/.exec(t);
  if (srv) o.servidor = srv[1]!;
  const vel = /Speed:\s*([\d.]+\s*\w+)\/s\s+Downloaded:\s*([\d.]+\s*\w+)\s*\/\s*([\d.]+\s*\w+)/.exec(t);
  if (vel) {
    o.velocidad = aBytes(vel[1]!);
    o.bajado = aBytes(vel[2]!);
    o.total = aBytes(vel[3]!);
  }
  const run = /Running time:\s*(\d+)\s*seconds?.*?Peers:\s*(\d+)\s*\/\s*(\d+)/.exec(t);
  if (run) {
    o.segundos = Number(run[1]);
    o.conectados = Number(run[2]);
    o.peers = Number(run[3]);
  }
  if (/^INSTALANDO/.test(t)) o.instalando = true;
  if (/^SIN_NODE/.test(t)) o.error = 'Falta Node en Debian (Explorar → Terminal lo instala).';
  if (/^FALLO_INSTALAR/.test(t)) o.error = 'No se pudo instalar WebTorrent (¿sin internet?).';
  return o;
}

/** Cambia `localhost` de la dirección que imprime por la IP de la red local (la tele no entiende `localhost`). */
export function urlParaRed(servidor: string, ip: string): string | null {
  try {
    const u = new URL(servidor);
    if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) return null;
    u.hostname = ip;
    return u.toString();
  } catch {
    return null;
  }
}

export interface Muestra {
  /** ms */
  t: number;
  bajado: number;
  conectados: number;
}

export interface Reglas {
  /** Sin dirección del video a estos ms de empezar (sin metadatos: nadie lo comparte) → cambiar. */
  esperaServidorMs: number;
  /** Sin avanzar más de `minAvance` bytes en esta ventana → pegado. */
  ventanaSinAvanceMs: number;
  minAvance: number;
  /** Velocidad media en esta ventana menor que `velMin` → demasiado lento para verse sin cortes. */
  ventanaLentaMs: number;
  velMin: number;
  /** Sin nadie conectado por este tiempo → cambiar. */
  sinParesMs: number;
}

export const REGLAS: Reglas = { esperaServidorMs: 75_000, ventanaSinAvanceMs: 45_000, minAvance: 256_000, ventanaLentaMs: 60_000, velMin: 200_000, sinParesMs: 40_000 };

export interface Decision {
  cambiar: boolean;
  motivo?: string;
}

/**
 * ¿Se cambia a «bajar primero»? `inicio` es cuándo empezó; `servidorDesde` cuándo salió la dirección del video (null si no ha salido);
 * `muestras` son las lecturas de estado, de la más vieja a la más nueva; `total`/`bajado` dicen si ya terminó (si terminó, no hay nada que cambiar).
 */
export function decidirCambio(o: { ahora: number; inicio: number; servidorDesde: number | null; muestras: readonly Muestra[]; terminado: boolean }, r: Reglas = REGLAS): Decision {
  if (o.terminado) return { cambiar: false };
  if (o.servidorDesde === null) {
    return o.ahora - o.inicio > r.esperaServidorMs ? { cambiar: true, motivo: 'no se encontró quién comparta este torrent' } : { cambiar: false };
  }
  const desde = (ms: number) => o.muestras.filter((m) => o.ahora - m.t <= ms);
  const pocas = (v: readonly Muestra[], ms: number) => v.length < 2 || v[v.length - 1]!.t - v[0]!.t < ms * 0.8;
  const sin = desde(r.sinParesMs);
  if (!pocas(sin, r.sinParesMs) && sin.every((m) => m.conectados === 0)) return { cambiar: true, motivo: 'no hay nadie compartiéndolo ahora' };
  const av = desde(r.ventanaSinAvanceMs);
  if (!pocas(av, r.ventanaSinAvanceMs) && av[av.length - 1]!.bajado - av[0]!.bajado < r.minAvance) return { cambiar: true, motivo: 'se quedó sin avanzar' };
  const len = desde(r.ventanaLentaMs);
  if (!pocas(len, r.ventanaLentaMs)) {
    const seg = (len[len.length - 1]!.t - len[0]!.t) / 1000;
    if ((len[len.length - 1]!.bajado - len[0]!.bajado) / seg < r.velMin) return { cambiar: true, motivo: 'baja demasiado lento para verse sin cortes' };
  }
  return { cambiar: false };
}
