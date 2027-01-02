/**
 * P126: «Probador en un equipo real». Un agente maneja otro celular o tablet por depuración inalámbrica (adb sobre Wi-Fi) con las
 * mismas instrucciones, personas e informes de los probadores de la nube. Corre en el Debian de la app, en un computador con Linux
 * o en Windows (PowerShell). Este archivo solo arma y lee guiones; no ejecuta nada.
 */
import { BRIEF_REAL, LANZADOR_SH } from '@/data/probador-real-sh';
import { BRIEF_PYROHORNS_TEXTO, PARCHE_PERSONAS, ESPECIALISTAS, IMPLACABLE, PERSONAS, PLANTILLA } from './probadores';
import type { Hallazgo } from './probadores';

export const BASE_REAL = '$HOME/.pyrohorns/probador-real';
/** Donde el Debian de la app deja lo que el teléfono puede leer (capturas, informes). */
export const RUNS_DEBIAN = '/workspace/probador-real';
export const APP_ID_PYROHORNS = 'io.github.joytahkn.pyrohorns';

export type Lugar = 'debian' | 'linux' | 'windows';

/** Acciones que se le dan a cada quién (las de la nube: 400 las generales, 450 los especialistas, 800 Némesis). */
export const turnosDe = (persona: string): number => (persona === IMPLACABLE ? 800 : persona.startsWith('ph-') ? 450 : 400);

// ---------------------------------------------------------------------------
// Entradas: solo lo que adb acepta de verdad, nada que pueda meter órdenes en el guion
// ---------------------------------------------------------------------------

const OCTETO = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IP = new RegExp(`^${OCTETO}(?:\\.${OCTETO}){3}$`);
const NOMBRE = /^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$/;

/** «192.168.1.45:37215» (o un nombre de equipo con puerto). */
export function direccionValida(x: string): boolean {
  const m = /^([^:]+):(\d{1,5})$/.exec(x.trim());
  if (!m) return false;
  const puerto = Number(m[2]);
  return puerto >= 1 && puerto <= 65535 && (IP.test(m[1]!) || NOMBRE.test(m[1]!));
}
export const codigoValido = (c: string): boolean => /^\d{6}$/.test(c.replace(/\s+/g, ''));
/** Número de serie de adb: «192.168.1.45:37215» o el de un equipo por USB («R58M123ABC»). */
export const serieValido = (s: string): boolean => direccionValida(s) || /^[A-Za-z0-9]{4,40}$/.test(s);

// ---------------------------------------------------------------------------
// Guiones
// ---------------------------------------------------------------------------

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Deja listo el sitio de trabajo (se puede repetir): adb, python3 y git (en el Debian de la app los instala; en un Linux del usuario avisa),
 * la plantilla MIT de los probadores, las instrucciones de PyroHorns y el lanzador.
 */
export function prepararRealScript(): string {
  return [
    'exec 2>&1',
    'B="$HOME/.pyrohorns/probador-real"; mkdir -p "$B/runs"',
    'FALTA=""; for p in adb python3 git; do command -v $p >/dev/null 2>&1 || FALTA="$FALTA $p"; done',
    // Solo como administrador de un Debian (el de la app): en el Linux del usuario no se instala nada sin que él lo decida
    'if [ -n "$FALTA" ] && [ "$(id -u)" = 0 ] && command -v apt-get >/dev/null 2>&1; then apt-get update -qq && apt-get install -y -qq adb python3 git >/dev/null 2>&1; FALTA=""; for p in adb python3 git; do command -v $p >/dev/null 2>&1 || FALTA="$FALTA $p"; done; fi',
    'if [ -n "$FALTA" ]; then echo "FALTA:$FALTA"; exit 10; fi',
    `[ -d "$B/repo/.git" ] || git clone -q --depth 1 https://github.com/${PLANTILLA}.git "$B/repo" || { echo "SIN_PLANTILLA"; exit 11; }`,
    'cd "$B/repo" || exit 11',
    'mkdir -p briefs',
    `cat > briefs/pyrohorns.md <<'PH_B1'\n${BRIEF_PYROHORNS_TEXTO}PH_B1`,
    `cat > briefs/pyrohorns-real.md <<'PH_B2'\n${BRIEF_REAL}PH_B2`,
    `python3 -I - <<'PH_PER'\n${PARCHE_PERSONAS}PH_PER`,
    `cat > "$B/lanzar.sh" <<'PH_LZ'\n${LANZADOR_SH}PH_LZ`,
    'chmod 700 "$B/lanzar.sh"',
    'echo "LISTO:$B"',
  ].join('\n');
}

export const dispositivosScript = (): string => 'adb start-server >/dev/null 2>&1; adb devices -l';

export function emparejarScript(direccion: string, codigo: string): string {
  if (!direccionValida(direccion)) throw new Error('La dirección debe ser como 192.168.1.45:37215.');
  const c = codigo.replace(/\s+/g, '');
  if (!codigoValido(c)) throw new Error('El código son 6 números.');
  return ['exec 2>&1', 'adb start-server >/dev/null 2>&1', `adb pair ${q(direccion.trim())} ${c}`].join('\n');
}

export function conectarScript(direccion: string): string {
  if (!direccionValida(direccion)) throw new Error('La dirección debe ser como 192.168.1.45:37215.');
  return ['exec 2>&1', 'adb start-server >/dev/null 2>&1', `adb connect ${q(direccion.trim())}`, 'sleep 2', 'adb devices -l'].join('\n');
}

export const desconectarScript = (serie: string): string => {
  if (!serieValido(serie)) throw new Error('Equipo desconocido.');
  return `adb disconnect ${q(serie)} 2>&1; adb devices -l`;
};

export interface LanzamientoReal {
  serie: string;
  persona: string;
  /** Carpeta de los resultados (RUNS_DEBIAN en el teléfono; en un computador, la de siempre). */
  carpeta?: string;
  /** APK a instalar antes (ruta en el equipo que corre el agente). Vacío: usa la app que ya tiene el otro equipo. */
  apk?: string;
  modelo?: string;
  /** Variables de la cuenta del agente (CLAUDE_CONFIG_DIR=…), ya armadas por `slotEnv`. */
  cuentaEnv?: string;
  appId?: string;
}

export function lanzamientoRealValido(l: LanzamientoReal): string | null {
  if (!serieValido(l.serie)) return 'Elige un equipo conectado.';
  if (!PERSONAS.some((p) => p.id === l.persona) && !ESPECIALISTAS.some((p) => p.id === l.persona)) return 'Quién prueba: desconocido.';
  if (l.apk && !/^[\w@%+=:,./~ -]+$/.test(l.apk)) return 'La ruta del APK tiene caracteres que no se admiten.';
  if (l.modelo && !/^[\w.:/-]{1,60}$/.test(l.modelo)) return 'Modelo no válido.';
  if (l.cuentaEnv && !/^[A-Z_]+=[\w@%+=:,./~-]+$/.test(l.cuentaEnv)) return 'Cuenta no válida.';
  if (l.appId && !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(l.appId)) return 'Id de la app no válido.';
  return null;
}

export function lanzarRealScript(l: LanzamientoReal): string {
  const err = lanzamientoRealValido(l);
  if (err) throw new Error(err);
  const env = [
    `PH_SERIAL=${q(l.serie)}`,
    `PH_PERSONA=${q(l.persona)}`,
    `PH_TURNS=${turnosDe(l.persona)}`,
    l.carpeta ? `PH_RUNS=${q(l.carpeta)}` : '',
    l.apk ? `PH_APK=${q(l.apk)}` : '',
    l.modelo ? `PH_MODEL=${q(l.modelo)}` : '',
    l.appId ? `PH_APP_ID=${q(l.appId)}` : '',
    l.cuentaEnv ?? '',
  ].filter(Boolean);
  return ['exec 2>&1', `env ${env.join(' ')} bash "${BASE_REAL}/lanzar.sh"`].join('\n');
}

/** Mira cómo va la última prueba: capturas, líneas de cobertura cerradas y abiertas, si terminó y la última captura. */
export function avanceRealScript(carpeta = '$HOME/.pyrohorns/probador-real/runs'): string {
  return [
    `R=$(cat "${carpeta}/ultimo" 2>/dev/null)`,
    '[ -n "$R" ] && [ -d "$R" ] || { echo "SIN_PRUEBA"; exit 0; }',
    'P=$(ls "$R" | grep -v "\\." | head -1)',
    'N=$(ls "$R/$P" 2>/dev/null | grep -cE "^[0-9]+\\.png$")',
    'H=$(grep -c "^- \\[x\\]\\|^\\[x\\]" "$R/$P/coverage.md" 2>/dev/null); A=$(grep -c "^- \\[ \\]\\|^\\[ \\]" "$R/$P/coverage.md" 2>/dev/null)',
    'F=$(grep -c "^FIN" "$R/estado.txt" 2>/dev/null)',
    'U=$(ls "$R/$P" 2>/dev/null | grep -E "^[0-9]+\\.png$" | sort -n | tail -1)',
    'echo "AVANCE:run=$R;persona=$P;capturas=${N:-0};hechos=${H:-0};abiertos=${A:-0};fin=${F:-0};ultima=${U:-}"',
  ].join('\n');
}

/** Solo el probador y lo que él abrió (su `claude -p`); nunca los Claude Code del Taller ni del chat. */
export const pararRealScript = (): string =>
  'for P in $(pgrep -f "probador-real/[l]anzar.sh"); do pkill -TERM -P "$P" 2>/dev/null; kill -TERM "$P" 2>/dev/null; done; echo PARADO';

export interface AvanceReal {
  run: string;
  persona: string;
  capturas: number;
  hechos: number;
  abiertos: number;
  terminado: boolean;
  ultima: string | null;
}

export function leerAvanceReal(out: string): AvanceReal | null {
  const m = /AVANCE:(.*)/.exec(out);
  if (!m) return null;
  const d: Record<string, string> = {};
  for (const par of m[1]!.trim().split(';')) {
    const i = par.indexOf('=');
    if (i > 0) d[par.slice(0, i)] = par.slice(i + 1);
  }
  const n = (x?: string) => (x && /^\d+$/.test(x) ? Number(x) : 0);
  return { run: d.run ?? '', persona: d.persona ?? '', capturas: n(d.capturas), hechos: n(d.hechos), abiertos: n(d.abiertos), terminado: n(d.fin) > 0, ultima: d.ultima ? d.ultima : null };
}

/** Lo que dice el lanzador cuando no pudo empezar, en claro. */
export function motivoDeSalida(out: string): string | null {
  if (/SIN_PREPARAR/.test(out)) return 'Falta preparar el sitio de trabajo.';
  if (/SIN_DISPOSITIVO/.test(out)) return 'El equipo no responde. Comprueba que siga en la misma red y con la depuración inalámbrica encendida.';
  if (/FALTA_CLAUDE/.test(out)) return 'Claude Code no está instalado en este equipo.';
  if (/APP_NO_INSTALADA/.test(out)) return 'PyroHorns no está instalada en el otro equipo: dame un APK para instalarla.';
  if (/APK_NO_(ENCONTRADO|INSTALADO)/.test(out)) return 'No se pudo instalar el APK en el otro equipo.';
  return null;
}

// ---------------------------------------------------------------------------
// Lectura de lo que imprime adb
// ---------------------------------------------------------------------------

export interface Equipo {
  serie: string;
  estado: 'device' | 'offline' | 'unauthorized' | 'otro';
  modelo: string;
  wifi: boolean;
}

/** `adb devices -l` → equipos. */
export function leerEquipos(out: string): Equipo[] {
  const res: Equipo[] = [];
  for (const linea of out.split('\n')) {
    const m = /^(\S+)\s+(device|offline|unauthorized|authorizing|no permissions)\b(.*)$/.exec(linea.trim());
    if (!m) continue;
    const modelo = /model:(\S+)/.exec(m[3]!)?.[1]?.replace(/_/g, ' ') ?? /device:(\S+)/.exec(m[3]!)?.[1] ?? '';
    const estado = m[2] === 'device' || m[2] === 'offline' || m[2] === 'unauthorized' ? m[2] : 'otro';
    res.push({ serie: m[1]!, estado, modelo, wifi: /:\d+$/.test(m[1]!) || m[1]!.includes('_adb-tls-connect') });
  }
  return res;
}

export type ResultadoAdb = { ok: true } | { ok: false; motivo: string };

/** `adb pair` y `adb connect` en claro. */
export function leerResultadoAdb(out: string): ResultadoAdb {
  if (/Successfully paired|Successfully connected|already connected/i.test(out)) return { ok: true };
  if (/wrong password|incorrect|Failed: Wrong/i.test(out)) return { ok: false, motivo: 'El código no es correcto o ya caducó: en el otro equipo vuelve a tocar «Vincular con código».' };
  if (/refused|Connection refused/i.test(out)) return { ok: false, motivo: 'El otro equipo rechazó la conexión: en «Depuración inalámbrica» mira el puerto, que cambia cada vez.' };
  if (/timed out|unreachable|No route/i.test(out)) return { ok: false, motivo: 'No lo encuentro en la red: deben estar en el mismo Wi-Fi y con la depuración inalámbrica encendida.' };
  if (/failed to authenticate|unauthorized/i.test(out)) return { ok: false, motivo: 'El otro equipo no autorizó la conexión: acepta el aviso en su pantalla.' };
  return { ok: false, motivo: out.trim().split('\n').pop()?.slice(0, 160) || 'No respondió.' };
}

// ---------------------------------------------------------------------------
// Informe de una prueba: los mismos hallazgos que los probadores de la nube
// ---------------------------------------------------------------------------

/** Lee `findings.json` de una prueba y devuelve sus hallazgos (las capturas quedan como rutas absolutas dentro de la carpeta de la prueba). */
export function informeRealScript(carpeta = '$HOME/.pyrohorns/probador-real/runs'): string {
  return [
    `R=$(cat "${carpeta}/ultimo" 2>/dev/null)`,
    '[ -n "$R" ] && [ -d "$R" ] || { echo "SIN_PRUEBA"; exit 0; }',
    'python3 -I - "$R" <<\'PH_INF\'',
    'import json, os, sys',
    'r = sys.argv[1]',
    'for p in sorted(os.listdir(r)):',
    '    f = os.path.join(r, p, "findings.json")',
    '    if not os.path.isfile(f):',
    '        continue',
    '    try:',
    '        d = json.load(open(f, encoding="utf-8"))',
    '    except Exception:',
    '        continue',
    '    hs = []',
    '    for i in d.get("issues", []):',
    '        caps = [os.path.join(r, p, str(c) + ".png") for c in i.get("screens", []) if str(c).isdigit() or str(c).replace(".png", "").isdigit()]',
    '        hs.append({"titulo": str(i.get("title", ""))[:200], "gravedad": str(i.get("severity", "minor")), "pantalla": str(i.get("screen", ""))[:120], "capturas": caps[:6]})',
    '    print("PR_JSON:" + json.dumps({"persona": p, "score": d.get("score"), "hallazgos": hs}, ensure_ascii=False))',
    'PH_INF',
  ].join('\n');
}

export interface InformeReal {
  persona: string;
  score: number | null;
  hallazgos: Hallazgo[];
}

export function leerInformeReal(out: string): InformeReal[] {
  const res: InformeReal[] = [];
  for (const linea of out.split('\n')) {
    if (!linea.startsWith('PR_JSON:')) continue;
    try {
      const d = JSON.parse(linea.slice(8)) as { persona: string; score: number | null; hallazgos: Hallazgo[] };
      res.push({ persona: String(d.persona), score: typeof d.score === 'number' ? d.score : null, hallazgos: Array.isArray(d.hallazgos) ? d.hallazgos : [] });
    } catch {
      // una línea rota no tira las demás
    }
  }
  return res;
}
