/**
 * P127: «Control remoto de TV». Maneja un televisor Android / Google TV / Fire TV por adb sobre Wi-Fi (o un equipo con Android TV
 * ya emparejado). Este archivo arma las órdenes y lee lo que contestan; quien las corre es el Debian de la app o el computador
 * (`linuxRun`). Todo lo que viene del usuario se valida antes de llegar a un guion.
 */
import { direccionValida, codigoValido, emparejarScript, leerEquipos, leerResultadoAdb } from './probador-real';

export { leerEquipos, leerResultadoAdb };
export const PUERTO_TV = 5555;
/** Donde el Debian deja las capturas de la tele (el teléfono las puede leer). */
export const CARPETA_CAPTURAS_TV = '/workspace/control-tv';

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export interface Tv {
  id: string;
  nombre: string;
  /** «192.168.1.50:5555» */
  direccion: string;
  /** Cuándo se usó por última vez (para ponerla primera). */
  usada?: number;
}

/** «192.168.1.50» → «192.168.1.50:5555»; null si no es una dirección. */
export function normalizarDireccion(x: string): string | null {
  const t = x.trim();
  if (!t) return null;
  const d = t.includes(':') ? t : `${t}:${PUERTO_TV}`;
  return direccionValida(d) ? d : null;
}
export const serieTvValida = (s: string): boolean => direccionValida(s) || /^[A-Za-z0-9]{4,40}$/.test(s);

// ---------------------------------------------------------------------------
// Teclas del mando
// ---------------------------------------------------------------------------

export type Grupo = 'flechas' | 'sistema' | 'volumen' | 'canal' | 'medios' | 'numeros' | 'colores' | 'otros';

export interface Tecla {
  id: string;
  /** Nombre que entiende `input keyevent`. */
  code: string;
  label: string;
  grupo: Grupo;
}

const T = (id: string, code: string, label: string, grupo: Grupo): Tecla => ({ id, code, label, grupo });

export const TECLAS: readonly Tecla[] = [
  T('arriba', 'KEYCODE_DPAD_UP', '▲', 'flechas'),
  T('abajo', 'KEYCODE_DPAD_DOWN', '▼', 'flechas'),
  T('izquierda', 'KEYCODE_DPAD_LEFT', '◀', 'flechas'),
  T('derecha', 'KEYCODE_DPAD_RIGHT', '▶', 'flechas'),
  T('ok', 'KEYCODE_DPAD_CENTER', 'OK', 'flechas'),
  T('atras', 'KEYCODE_BACK', 'Atrás', 'sistema'),
  T('inicio', 'KEYCODE_HOME', 'Inicio', 'sistema'),
  T('menu', 'KEYCODE_MENU', 'Menú', 'sistema'),
  T('ajustes', 'KEYCODE_SETTINGS', 'Ajustes', 'sistema'),
  T('apps', 'KEYCODE_ALL_APPS', 'Apps', 'sistema'),
  T('buscar', 'KEYCODE_SEARCH', 'Buscar', 'sistema'),
  T('encender', 'KEYCODE_POWER', 'Encender / apagar', 'sistema'),
  T('despertar', 'KEYCODE_WAKEUP', 'Despertar', 'sistema'),
  T('dormir', 'KEYCODE_SLEEP', 'Dormir', 'sistema'),
  T('vol+', 'KEYCODE_VOLUME_UP', 'Vol +', 'volumen'),
  T('vol-', 'KEYCODE_VOLUME_DOWN', 'Vol −', 'volumen'),
  T('mute', 'KEYCODE_VOLUME_MUTE', 'Silenciar', 'volumen'),
  T('ch+', 'KEYCODE_CHANNEL_UP', 'Canal +', 'canal'),
  T('ch-', 'KEYCODE_CHANNEL_DOWN', 'Canal −', 'canal'),
  T('fuente', 'KEYCODE_TV_INPUT', 'Fuente', 'canal'),
  T('guia', 'KEYCODE_GUIDE', 'Guía', 'canal'),
  T('info', 'KEYCODE_INFO', 'Info', 'canal'),
  T('tv', 'KEYCODE_TV', 'TV', 'canal'),
  T('play', 'KEYCODE_MEDIA_PLAY_PAUSE', '⏯', 'medios'),
  T('stop', 'KEYCODE_MEDIA_STOP', '⏹', 'medios'),
  T('sig', 'KEYCODE_MEDIA_NEXT', '⏭', 'medios'),
  T('ant', 'KEYCODE_MEDIA_PREVIOUS', '⏮', 'medios'),
  T('rew', 'KEYCODE_MEDIA_REWIND', '⏪', 'medios'),
  T('ff', 'KEYCODE_MEDIA_FAST_FORWARD', '⏩', 'medios'),
  ...'0123456789'.split('').map((n) => T(`n${n}`, `KEYCODE_${n}`, n, 'numeros')),
  T('rojo', 'KEYCODE_PROG_RED', 'Rojo', 'colores'),
  T('verde', 'KEYCODE_PROG_GREEN', 'Verde', 'colores'),
  T('amarillo', 'KEYCODE_PROG_YELLOW', 'Amarillo', 'colores'),
  T('azul', 'KEYCODE_PROG_BLUE', 'Azul', 'colores'),
  T('subtitulos', 'KEYCODE_CAPTIONS', 'Subtítulos', 'otros'),
  T('borrar', 'KEYCODE_DEL', '⌫', 'otros'),
  T('enter', 'KEYCODE_ENTER', 'Enter', 'otros'),
];

export const teclaDe = (id: string): Tecla | undefined => TECLAS.find((t) => t.id === id);
export const codigoTeclaValido = (c: string): boolean => /^KEYCODE_[A-Z0-9_]{1,40}$/.test(c) || /^\d{1,3}$/.test(c);

// ---------------------------------------------------------------------------
// Guiones (cada uno es una orden de shell para el Debian o el computador)
// ---------------------------------------------------------------------------

const comprobar = (serie: string): void => {
  if (!serieTvValida(serie)) throw new Error('Elige una tele conectada.');
};
/** `adb -s <tele> shell <orden>`: la orden va entre comillas para que la interprete la tele y no este equipo. */
const enTv = (serie: string, orden: string): string => `adb -s ${q(serie)} shell ${q(orden)}`;

export const prepararTvScript = (): string =>
  [
    'exec 2>&1',
    'command -v adb >/dev/null 2>&1 && { echo "ADB:listo"; exit 0; }',
    'if [ "$(id -u)" = 0 ] && command -v apt-get >/dev/null 2>&1; then apt-get update -qq && apt-get install -y -qq adb >/dev/null 2>&1; fi',
    'command -v adb >/dev/null 2>&1 && echo "ADB:listo" || echo "ADB:falta"',
  ].join('\n');

export function conectarTvScript(direccion: string): string {
  const d = normalizarDireccion(direccion);
  if (!d) throw new Error('La dirección debe ser como 192.168.1.50 o 192.168.1.50:5555.');
  return ['exec 2>&1', 'adb start-server >/dev/null 2>&1', `timeout 12 adb connect ${q(d)}`, 'sleep 1', 'adb devices -l'].join('\n');
}

/** Android TV 11 o más: «Emparejar dispositivo con código»; el puerto del emparejado no es el de la conexión. */
export function emparejarTvScript(direccionEmparejado: string, codigo: string): string {
  const d = direccionEmparejado.trim();
  if (!direccionValida(d)) throw new Error('La dirección del emparejado debe ser como 192.168.1.50:37215.');
  if (!codigoValido(codigo)) throw new Error('El código son 6 números.');
  return emparejarScript(d, codigo);
}

export const desconectarTvScript = (serie: string): string => {
  comprobar(serie);
  return `adb disconnect ${q(serie)} 2>&1`;
};

/** Varias teclas en una sola orden: `input keyevent A B C`. */
export function teclasScript(serie: string, codes: string[]): string {
  comprobar(serie);
  if (!codes.length) throw new Error('Sin teclas.');
  if (codes.length > 40) throw new Error('Demasiadas teclas a la vez.');
  if (!codes.every(codigoTeclaValido)) throw new Error('Tecla desconocida.');
  return enTv(serie, `input keyevent ${codes.join(' ')}`);
}

export function teclaLargaScript(serie: string, code: string): string {
  comprobar(serie);
  if (!codigoTeclaValido(code)) throw new Error('Tecla desconocida.');
  return enTv(serie, `input keyevent --longpress ${code}`);
}

/** Lo que `input text` aguanta: ASCII imprimible. */
export const textoTvValido = (t: string): boolean => t.length > 0 && t.length <= 300 && /^[\x20-\x7E]+$/.test(t);

/** Escribe en el campo de la tele: el espacio es «%s» y cada signo especial lleva una barra para que el shell de la tele no lo interprete. */
export function textoTvScript(serie: string, texto: string): string {
  comprobar(serie);
  if (!textoTvValido(texto)) throw new Error('Solo letras sin tilde, números y signos comunes (máximo 300).');
  const enc = texto.replace(/[^A-Za-z0-9._@:/+,=-]/g, (c) => (c === ' ' ? '%s' : `\\${c}`));
  return enTv(serie, `input text ${enc}`);
}

export const appValida = (p: string): boolean => /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(p) && p.length <= 200;

/** Abre una app: primero por el lanzador de TV (Leanback) y, si no tiene, por el de un teléfono. */
export function lanzarAppTvScript(serie: string, paquete: string): string {
  comprobar(serie);
  if (!appValida(paquete)) throw new Error('Paquete no válido.');
  const a = `monkey -p ${paquete} -c android.intent.category.LEANBACK_LAUNCHER 1`;
  const b = `monkey -p ${paquete} -c android.intent.category.LAUNCHER 1`;
  return `O=$(${enTv(serie, a)} 2>&1); case "$O" in *"No activities found"*|*"monkey aborted"*) ${enTv(serie, b)} 2>&1 ;; *) echo "$O" ;; esac`;
}

export const cerrarAppTvScript = (serie: string, paquete: string): string => {
  comprobar(serie);
  if (!appValida(paquete)) throw new Error('Paquete no válido.');
  return enTv(serie, `am force-stop ${paquete}`);
};

export const desinstalarAppTvScript = (serie: string, paquete: string): string => {
  comprobar(serie);
  if (!appValida(paquete)) throw new Error('Paquete no válido.');
  return `adb -s ${q(serie)} uninstall ${paquete} 2>&1`;
};

/** Apps que trae la tele (las de TV) y las instaladas por el usuario. */
export function appsTvScript(serie: string): string {
  comprobar(serie);
  return [
    `echo "===TERCEROS"; ${enTv(serie, 'pm list packages -3')} 2>&1`,
    `echo "===TV"; ${enTv(serie, 'cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER')} 2>&1`,
  ].join('\n');
}

export const urlTvValida = (u: string): boolean => /^https?:\/\/[^\s'"`$\\<>|;]{3,1000}$/.test(u.trim());

/** Abre un enlace en la tele (un video de YouTube, una página…). */
export function abrirUrlTvScript(serie: string, url: string): string {
  comprobar(serie);
  if (!urlTvValida(url)) throw new Error('El enlace debe empezar por http:// o https:// y no llevar espacios.');
  return enTv(serie, `am start -a android.intent.action.VIEW -d '${url.trim()}'`);
}

export function volumenTvScript(serie: string, nivel: number): string {
  comprobar(serie);
  const n = Math.round(nivel);
  if (!(n >= 0 && n <= 100)) throw new Error('El volumen va de 0 a 100.');
  return enTv(serie, `cmd media_session volume --stream 3 --set ${n} 2>&1 || media volume --show --stream 3 --set ${n} 2>&1`);
}

/** Captura de la pantalla de la tele, guardada donde el teléfono la pueda leer. */
export function capturaTvScript(serie: string, carpeta = CARPETA_CAPTURAS_TV): string {
  comprobar(serie);
  return [`mkdir -p ${q(carpeta)}`, `adb -s ${q(serie)} exec-out screencap -p > ${q(`${carpeta}/captura.png`)} 2>/dev/null && [ -s ${q(`${carpeta}/captura.png`)} ] && echo "CAPTURA:${carpeta}/captura.png" || echo "CAPTURA:no"`].join('\n');
}

export function infoTvScript(serie: string): string {
  comprobar(serie);
  return enTv(
    serie,
    'echo "MARCA:$(getprop ro.product.manufacturer)"; echo "MODELO:$(getprop ro.product.model)"; echo "ANDROID:$(getprop ro.build.version.release)"; echo "PANTALLA:$(dumpsys window 2>/dev/null | grep -m1 mCurrentFocus)"; echo "ENERGIA:$(dumpsys power 2>/dev/null | grep -m1 mWakefulness=)"',
  );
}

export const reiniciarTvScript = (serie: string): string => {
  comprobar(serie);
  return `adb -s ${q(serie)} reboot 2>&1`;
};

/** Instala un APK (ruta en el equipo que corre el guion). */
export function instalarApkTvScript(serie: string, ruta: string): string {
  comprobar(serie);
  if (!/^[\w@%+=:,./~ -]{1,300}\.apk$/i.test(ruta) || ruta.includes('..')) throw new Error('La ruta debe terminar en .apk y no llevar caracteres raros.');
  return `adb -s ${q(serie)} install -r ${q(ruta)} 2>&1`;
}

/** Cualquier orden de `adb shell` (para quien sabe lo que hace). */
export function ordenLibreTvScript(serie: string, orden: string): string {
  comprobar(serie);
  const o = orden.trim();
  if (!o || o.length > 500 || /[\r\n\0]/.test(o)) throw new Error('Escribe una sola orden (máximo 500 letras).');
  return `timeout 60 ${enTv(serie, o)} 2>&1`;
}

// ---------------------------------------------------------------------------
// Lectura de lo que contestan
// ---------------------------------------------------------------------------

export interface InfoTv {
  marca: string;
  modelo: string;
  android: string;
  /** Lo que se ve ahora: «com.netflix.ninja/…» → «com.netflix.ninja». */
  enPantalla: string;
  encendida: boolean | null;
}

export function leerInfoTv(out: string): InfoTv {
  const v = (k: string) => new RegExp(`^${k}:(.*)$`, 'm').exec(out)?.[1]?.trim() ?? '';
  const foco = /([A-Za-z][\w]*(?:\.[\w]+)+)\/[\w.$]+/.exec(v('PANTALLA'))?.[1] ?? '';
  const e = v('ENERGIA');
  return { marca: v('MARCA'), modelo: v('MODELO'), android: v('ANDROID'), enPantalla: foco, encendida: /Awake/i.test(e) ? true : /Asleep|Dozing/i.test(e) ? false : null };
}

export interface AppTv {
  paquete: string;
  /** «tv» = trae lanzador de televisor. */
  tipo: 'tv' | 'usuario';
}

/** Junta las apps de `appsTvScript` sin repetir. */
export function leerAppsTv(out: string): AppTv[] {
  const res = new Map<string, AppTv>();
  let zona = '';
  for (const linea of out.split('\n')) {
    const l = linea.trim();
    if (l.startsWith('===')) {
      zona = l.slice(3);
      continue;
    }
    const m = zona === 'TERCEROS' ? /^package:([\w.]+)$/.exec(l) : zona === 'TV' ? /^([A-Za-z][\w]*(?:\.[\w]+)+)\/[\w.$]+$/.exec(l) : null;
    const p = m?.[1];
    if (!p || !appValida(p)) continue;
    const antes = res.get(p);
    res.set(p, { paquete: p, tipo: zona === 'TV' || antes?.tipo === 'tv' ? 'tv' : 'usuario' });
  }
  return [...res.values()].sort((a, b) => (a.tipo === b.tipo ? a.paquete.localeCompare(b.paquete) : a.tipo === 'tv' ? -1 : 1));
}

export interface AppConocida {
  paquete: string;
  nombre: string;
  icono: string;
}

/** Las de siempre, para abrirlas de un toque (si la tele no la tiene, lo dice). */
export const APPS_CONOCIDAS: readonly AppConocida[] = [
  { paquete: 'com.google.android.youtube.tv', nombre: 'YouTube', icono: '▶️' },
  { paquete: 'com.netflix.ninja', nombre: 'Netflix', icono: '🎬' },
  { paquete: 'com.amazon.amazonvideo.livingroom', nombre: 'Prime Video', icono: '📦' },
  { paquete: 'com.disney.disneyplus', nombre: 'Disney+', icono: '🏰' },
  { paquete: 'com.wbd.stream', nombre: 'Max', icono: '🎞️' },
  { paquete: 'com.spotify.tv.android', nombre: 'Spotify', icono: '🎧' },
  { paquete: 'com.google.android.youtube.tvmusic', nombre: 'YouTube Music', icono: '🎵' },
  { paquete: 'com.plexapp.android', nombre: 'Plex', icono: '🗂️' },
  { paquete: 'org.xbmc.kodi', nombre: 'Kodi', icono: '📡' },
  { paquete: 'org.videolan.vlc', nombre: 'VLC', icono: '🔶' },
  { paquete: 'com.android.vending', nombre: 'Play Store', icono: '🛍️' },
  { paquete: 'com.android.tv.settings', nombre: 'Ajustes', icono: '⚙️' },
];

export const nombreDeApp = (p: string): string => APPS_CONOCIDAS.find((a) => a.paquete === p)?.nombre ?? p;

/** Lo que sale de `adb connect` / `adb pair` / `adb devices`, ya en claro. */
export function estadoConexionTv(out: string, direccion: string): { conectada: boolean; motivo?: string } {
  const eq = leerEquipos(out).find((e) => e.serie === direccion);
  if (eq?.estado === 'device') return { conectada: true };
  if (eq?.estado === 'unauthorized') return { conectada: false, motivo: 'La tele espera que aceptes la conexión en su pantalla («Permitir depuración USB»).' };
  if (eq?.estado === 'offline') return { conectada: false, motivo: 'La tele no responde: apágala y enciéndela, o reconecta.' };
  const r = leerResultadoAdb(out);
  return { conectada: false, motivo: r.ok ? 'Conectó, pero la tele no aparece en la lista.' : r.motivo };
}

// ---------------------------------------------------------------------------
// Envío por lotes: pulsar rápido no hace una orden por tecla (cada una tarda); se juntan las de unos milisegundos.
// ---------------------------------------------------------------------------

export interface Envio {
  tecla: (code: string) => void;
  /** Espera a que se vacíe lo pendiente (para las pruebas). */
  vaciar: () => Promise<void>;
}

export function crearEnvio(serie: string, correr: (script: string) => Promise<unknown>, esperaMs = 70): Envio {
  let pendientes: string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let enCurso: Promise<unknown> = Promise.resolve();
  const enviar = () => {
    timer = null;
    const lote = pendientes.slice(0, 40);
    pendientes = pendientes.slice(40);
    if (!lote.length) return;
    enCurso = enCurso.then(() => correr(teclasScript(serie, lote))).catch(() => undefined);
    if (pendientes.length) timer = setTimeout(enviar, esperaMs);
  };
  return {
    tecla: (code) => {
      if (!codigoTeclaValido(code)) return;
      pendientes.push(code);
      if (!timer) timer = setTimeout(enviar, esperaMs);
    },
    vaciar: async () => {
      if (timer) {
        clearTimeout(timer);
        enviar();
      }
      await enCurso;
      if (pendientes.length) await Promise.resolve().then(async () => {
        enviar();
        await enCurso;
      });
    },
  };
}

// ---------------------------------------------------------------------------
// P130: buscar TV en la red, ponerles nombre y reproducir un video en la seleccionada
// ---------------------------------------------------------------------------

/** Prueba el puerto de adb (5555) en los 254 equipos de la red del teléfono. Un solo proceso de Python (no suma procesos). */
export const PY_ESCANEO = String.raw`import socket, concurrent.futures
def mi_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1)); return s.getsockname()[0]
    except Exception:
        return ''
    finally:
        s.close()
ip = mi_ip()
if not ip or ip.startswith('127.'):
    print('SIN_RED'); raise SystemExit
base = '.'.join(ip.split('.')[:3])
def prueba(n):
    h = '%s.%d' % (base, n)
    s = socket.socket(); s.settimeout(0.6)
    try:
        s.connect((h, 5555)); return h
    except Exception:
        return None
    finally:
        s.close()
with concurrent.futures.ThreadPoolExecutor(48) as ex:
    for h in ex.map(prueba, range(1, 255)):
        if h and h != ip: print('TV:%s:5555' % h)
print('RED:%s.0/24' % base)
`;

export const escanearRedTvScript = (): string =>
  ['command -v python3 >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq python3-minimal >/dev/null 2>&1; }', `python3 - <<'PH_ESC'\n${PY_ESCANEO}PH_ESC`].join('\n');

export interface Escaneo {
  encontradas: string[];
  red: string | null;
  sinRed: boolean;
}

export function leerEscaneoTv(out: string): Escaneo {
  const encontradas = [...out.matchAll(/^TV:(\d{1,3}(?:\.\d{1,3}){3}:\d{2,5})\s*$/gm)].map((m) => m[1]!).filter((d) => direccionValida(d));
  return { encontradas, red: /^RED:(\S+)\s*$/m.exec(out)?.[1] ?? null, sinRed: /^SIN_RED/m.test(out) };
}

/** El nombre que se propone para una tele nueva: «Sony BRAVIA 4K», o su dirección si no dijo nada. */
export function nombreSugeridoTv(info: Pick<InfoTv, 'marca' | 'modelo'>, direccion: string): string {
  const marca = info.marca.trim();
  const modelo = info.modelo.trim();
  const texto = modelo.toLowerCase().startsWith(marca.toLowerCase()) ? modelo : `${marca} ${modelo}`.trim();
  return (texto || direccion).slice(0, 40);
}

export const REPRODUCTORES_TV: readonly { id: string; nombre: string; paquete: string }[] = [
  { id: 'auto', nombre: 'Automático', paquete: '' },
  { id: 'vlc', nombre: 'VLC', paquete: 'org.videolan.vlc' },
  { id: 'kodi', nombre: 'Kodi', paquete: 'org.xbmc.kodi' },
];

/** Abre en la tele un video que está en una dirección de la red (el servidor de `servir-archivo.ts` o un enlace). */
export function abrirVideoTvScript(serie: string, url: string, paquete = ''): string {
  comprobar(serie);
  if (!urlTvValida(url)) throw new Error('La dirección del video no es válida.');
  if (paquete && !appValida(paquete)) throw new Error('Reproductor no válido.');
  return enTv(serie, `am start -a android.intent.action.VIEW -d '${url.trim()}' -t 'video/*'${paquete ? ` -p ${paquete}` : ''}`);
}
