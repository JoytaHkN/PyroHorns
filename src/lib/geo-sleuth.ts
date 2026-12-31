/**
 * P070: deducir dónde se tomó una foto SIN datos GPS usando la habilidad `geo-sleuth` (MIT, commit fijado S12-C) en Debian.
 * Esta parte es pura (sin módulos nativos): guiones de preparación, guion del agente, lectura tolerante de `result.json`
 * y pasos para mostrar en vivo. Quien corre en Debian y lee el archivo es `geo-sleuth-run.ts`.
 *
 * Datos siempre inventados en comentarios y pruebas (p. ej. `19.4326, -99.1332` = punto de ejemplo).
 */
import { GEO_SLEUTH } from './instalar-todo';

const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/** Carpeta de trabajo dentro de `/workspace` (enlazada entre Android y Debian). */
export const CARPETA_GEO = '/workspace/geo-sleuth';

/**
 * `uv` (Astral, MIT/Apache-2.0) fijado en S12-C: versión 0.14.0 y SHA-256 oficiales comprobados contra los tarballs descargados.
 * `geo-sleuth` exige `uv run <script>.py` (cada script declara sus dependencias PEP 723 y pide Python >= 3.10).
 */
export const UV = {
  version: '0.14.0',
  arm64: {
    url: 'https://github.com/astral-sh/uv/releases/download/0.14.0/uv-aarch64-unknown-linux-gnu.tar.gz',
    sha256: '8c02faed8eca1fba99194a9ee56c4795ff78d894bb28559cc2898257d7a88fef',
  },
  amd64: {
    url: 'https://github.com/astral-sh/uv/releases/download/0.14.0/uv-x86_64-unknown-linux-gnu.tar.gz',
    sha256: '5ef099434875a9c9178db4c6d058b829f9b0619aaf9258ee38dec848acc216b9',
  },
} as const;

/** Instala `uv` y `uvx` en `~/.local/bin` solo si no están; comprueba SHA-256 antes de desempaquetar. Falla con `@@UV_ERROR` (7). */
export function uvInstallScript(): string {
  return [
    'export PATH="$HOME/.local/bin:$PATH"',
    `command -v uv >/dev/null 2>&1 || { a=$(uname -m); u=""; s=""; case "$a" in aarch64|arm64) u=${q(UV.arm64.url)}; s=${UV.arm64.sha256} ;; x86_64|amd64) u=${q(UV.amd64.url)}; s=${UV.amd64.sha256} ;; *) echo "@@UV_ARCH:$a"; exit 7 ;; esac; ( d=$(mktemp -d) && trap 'rm -rf "$d"' EXIT INT TERM && echo "Descargando uv ${UV.version}…" && curl -fsSL --retry 3 -o "$d/uv.tar.gz" "$u" && echo "$s  $d/uv.tar.gz" | sha256sum -c - && tar -xzf "$d/uv.tar.gz" -C "$d" && mkdir -p "$HOME/.local/bin" && install -m 0755 "$d"/uv-*/uv "$d"/uv-*/uvx "$HOME/.local/bin/" ) || { echo "@@UV_ERROR"; exit 7; }; }`,
    'export PATH="$HOME/.local/bin:$PATH"',
    'command -v uv >/dev/null 2>&1 || { echo "@@UV_ERROR"; exit 7; }',
  ].join('\n');
}

/** Instala la habilidad al commit fijado en `~/.claude/skills` y `~/.agents/skills` (la misma marca que «Instalar todo»). */
export function geoSkillInstallScript(): string {
  return `d=$HOME/.pyrohorns-instalado/geo-sleuth-src; rm -rf "$d"; git clone ${q(GEO_SLEUTH.repo)} "$d" && git -C "$d" checkout -q ${GEO_SLEUTH.commit} && for t in "$HOME/.claude/skills" "$HOME/.agents/skills"; do mkdir -p "$t" && rm -rf "$t/geo-sleuth" && cp -r "$d/skills/geo-sleuth" "$t/geo-sleuth"; done && mkdir -p "$HOME/.pyrohorns-instalado" && touch "$HOME/.pyrohorns-instalado/geo-sleuth"`;
}

/**
 * Deja un `google-chrome` en `~/.local/bin` que abre el Chromium de Debian con `--no-sandbox` (dentro de PRoot se corre como root).
 * La búsqueda inversa de `geo-sleuth` (`_browser.py`) intenta primero `channel="chrome"`, que busca `google-chrome` en el PATH.
 * Nunca interrumpe la tarea si Chromium no se puede instalar: el agente puede usar `intake.py --no-rev`.
 */
export function chromiumWrapperScript(): string {
  return [
    '( command -v chromium >/dev/null 2>&1 || [ -x /usr/bin/chromium ] || { echo "Instalando Chromium para la búsqueda inversa…"; apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq chromium >/dev/null 2>&1; } ) || true',
    'B=$(command -v chromium || echo /usr/bin/chromium)',
    'if [ -x "$B" ]; then mkdir -p "$HOME/.local/bin"; printf \'#!/bin/sh\\nexec %s --no-sandbox --disable-dev-shm-usage --disable-gpu "$@"\\n\' "$B" > "$HOME/.local/bin/google-chrome" && chmod 755 "$HOME/.local/bin/google-chrome" && cp "$HOME/.local/bin/google-chrome" "$HOME/.local/bin/google-chrome-stable" && echo "Navegador listo: $B"; else echo "Aviso: Chromium no está disponible; la búsqueda inversa se omitirá."; fi',
  ].join('\n');
}

/** Qué se le pide al agente: seguir `SKILL.md` de geo-sleuth y dejar `result.json` con el contrato que lee la app. */
export function textoPedidoGeo(foto: string): string {
  return [
    `Deduce dónde se tomó la foto «${foto}» de esta carpeta (no trae GPS). Usa la habilidad geo-sleuth siguiendo su SKILL.md al pie de la letra.`,
    'La habilidad está en la carpeta cuyo nombre está en skill-dir.txt (normalmente ~/.claude/skills/geo-sleuth). Lee su SKILL.md antes de empezar.',
    'Entorno ya preparado: uv está en ~/.local/bin (haz `export PATH="$HOME/.local/bin:$PATH"` al inicio de cada Bash), corre cada script con `uv run "$SKILL/scripts/<script>.py" ...` desde ESTA carpeta (no uses `python3` directo). El entorno ya pasó doctor.py: sus notas están en doctor.txt. Para la búsqueda inversa hay un `google-chrome` en ~/.local/bin que lanza el Chromium de Debian con --no-sandbox.',
    'Flujo obligatorio (pasos 0–6 del SKILL.md): 1) `intake.py` sobre la foto (metadatos, bordes/ampliados, OCR y búsqueda inversa); 2) tablero de candidatos con `board.py init` y pistas con `clue`/`evidence` verificadas; 3) herramientas de la habilidad según la región (`clues.py`, `osm.py`, `sun.py`, `geo.py`, `terrain.py`, `poi.py`, vista satelital/vista de calle si hace falta); mira los recortes y comparaciones clave con tu herramienta de lectura de imágenes (Read). 4) Antes de concluir pasa `board.py check` y `board.py report --merge result.json`.',
    'Privacidad y honestidad (SIN inventar): nunca inventes coordenadas ni precisión para terminar. Da SOLO el nivel que esté respaldado (ciudad, zona, calle o edificio). El radio de error (`radius_m`, en metros) debe ser honesto: el de `pose.py`/`geo.py` si lo calculaste, o acorde al nivel (una ciudad no tiene radio 50 m). Respeta el presupuesto del SKILL.md: si la búsqueda inversa falla por red o navegador, reintenta como mucho una vez y sigue con `intake.py --no-rev` avisándolo; si un servicio (Overpass, vistas) no responde, prueba otra fuente en vez de repetir lo mismo en bucle. Si tras agotar las pistas baratas no puedes fijar nada con base, pon `"resolved": false` y explica qué falta en `"missing"`.',
    'Salida en result.json (en ESTA carpeta): escribe un JSON válido con estas claves exactas ANTES de llamar a `board.py report --merge result.json`, y al terminar esa llamada comprueba que sigue siendo JSON válido (`python3 -c \'import json;json.load(open("result.json"))\'`):',
    '{"place":"Nombre del lugar o zona en español","lat":19.4326,"lon":-99.1332,"radius_m":300,"confidence":"alta|media|baja","level":"ciudad|zona|calle|edificio","tiers":{"ciudad":"alta","zona":"media"},"reasons":["Pista concreta → qué implica (3 a 8 frases cortas en español)"],"alternatives":["Otra zona candidata y por qué queda detrás"],"resolved":true,"missing":null}',
    'Todos los textos que leerá la persona (place, level, reasons, alternatives, missing) en ESPAÑOL. No pongas contraseñas ni datos personales en reasons; describe pistas visuales (textos, matrículas o formatos de placa, horizonte, sombras, arquitectura). Al terminar, tu última respuesta puede ser un resumen breve en español de 2 líneas; lo importante es que result.json exista y sea válido.',
  ].join('\n\n');
}

/** Guion completo en Debian para un turno de un agente (OpenCode o Claude Code). */
export function scriptGeoSleuth(o: { carpeta: string; orden: string }): string {
  return [
    'export PATH="$HOME/.local/bin:$PATH"',
    'export CHROMIUM=/usr/bin/chromium PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 PYTHONUNBUFFERED=1 UV_NO_PROGRESS=1 UV_NO_PROJECT=1',
    'SKILL="$HOME/.claude/skills/geo-sleuth"; [ -f "$SKILL/scripts/intake.py" ] || SKILL="$HOME/.agents/skills/geo-sleuth"',
    `if [ ! -f "$SKILL/scripts/intake.py" ]; then echo "Instalando la habilidad geo-sleuth (commit fijado)…"; { ${geoSkillInstallScript()} && SKILL="$HOME/.claude/skills/geo-sleuth"; } || { echo "@@SIN_GEO"; exit 4; }; fi`,
    uvInstallScript(),
    chromiumWrapperScript(),
    `mkdir -p ${q(o.carpeta)} && cd ${q(o.carpeta)} || exit 5`,
    'printf \'%s\\n\' "$SKILL" > skill-dir.txt',
    'echo "Comprobando el entorno con doctor.py…"; timeout 180 uv run "$SKILL/scripts/doctor.py" > doctor.txt 2>&1 || true',
    'rm -f result.json',
    `timeout 1500 ${o.orden} 2>&1 | tail -n 40`,
    'if [ -f result.json ] && python3 -c \'import json;json.load(open("result.json"))\' 2>/dev/null; then echo "@@GEO_JSON_OK:$(pwd)/result.json"; else echo "@@GEO_SIN_JSON"; fi',
  ].join('\n');
}

export type ConfianzaGeo = 'alta' | 'media' | 'baja';

export interface GeoDeduccion {
  /** true si hay un punto válido respaldado; false si el agente no pudo fijarlo sin inventar (o coordenadas inválidas). */
  ok: boolean;
  place: string;
  lat: number | null;
  lon: number | null;
  radiusMeters: number;
  confidence: ConfianzaGeo;
  /** Nivel alcanzado en español: «ciudad», «zona», «calle», «edificio»… */
  level: string;
  reasons: string[];
  alternatives: string[];
  /** Qué falta para afinar (sobre todo cuando `ok` es false). */
  missing: string | null;
  /** Etiqueta del agente que lo consiguió (p. ej. «OpenCode · …» o «Claude Code · …»). */
  agent: string;
}

export const ETIQUETA_CONFIANZA: Record<ConfianzaGeo, string> = { alta: 'alta', media: 'media', baja: 'baja' };

export function normalizarConfianza(v: unknown): ConfianzaGeo | null {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (/^(alta|high|alt)\b/.test(s)) return 'alta';
  if (/^(media|medium|med)\b/.test(s)) return 'media';
  if (/^(baja|low)\b/.test(s)) return 'baja';
  return null;
}

const NIVELES_ES: Record<string, string> = { city: 'ciudad', area: 'zona', district: 'zona', road: 'calle', street: 'calle', building: 'edificio', floor: 'planta' };

function textoLimpio(v: unknown, max = 320): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function listaTextos(v: unknown, maxItems: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    let s = '';
    if (typeof item === 'string') s = textoLimpio(item);
    else if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      s = [textoLimpio(o.name ?? o.nombre ?? o.place, 120), textoLimpio(o.why ?? o.reason ?? o.motivo, 200)].filter(Boolean).join(': ');
    }
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function numero(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** Saca el objeto JSON de `result.json` (acepta texto puro, con valla ```json o rodeado de prosa). */
export function extraerJsonObjeto(raw: string): Record<string, unknown> | null {
  const intentos: string[] = [];
  const limpio = raw.trim();
  if (limpio) intentos.push(limpio);
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  if (fence?.[1]) intentos.push(fence[1].trim());
  const a = raw.indexOf('{');
  const b = raw.lastIndexOf('}');
  if (a >= 0 && b > a) intentos.push(raw.slice(a, b + 1));
  for (const t of intentos) {
    try {
      const v: unknown = JSON.parse(t);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch {
      // siguiente intento
    }
  }
  return null;
}

/**
 * Interpreta `result.json` de geo-sleuth, ya fusionado por `board.py report --merge` (que conserva las claves del agente,
 * añade `board`, `alternatives` y `excluded` y puede anteponer strings a `alternatives`).
 */
export function parseGeoResultado(raw: string, agent: string): GeoDeduccion | null {
  const o = extraerJsonObjeto(raw);
  if (!o) return null;
  const board = o.board && typeof o.board === 'object' ? (o.board as Record<string, unknown>) : null;
  const main = board?.main && typeof board.main === 'object' ? (board.main as Record<string, unknown>) : null;

  let confidence = normalizarConfianza(o.confidence ?? o.confianza);
  if (!confidence && o.tiers && typeof o.tiers === 'object') {
    const tiers = o.tiers as Record<string, unknown>;
    const val = (k: string) => normalizarConfianza(tiers[k]);
    if (['building', 'edificio', 'road', 'calle'].some((k) => { const c = val(k); return c === 'alta' || c === 'media'; })) confidence = 'media';
    else if (['area', 'zona', 'district'].some((k) => { const c = val(k); return c === 'alta' || c === 'media'; })) confidence = 'media';
    else if (['city', 'ciudad'].some((k) => { const c = val(k); return c === 'alta' || c === 'media'; })) confidence = 'media';
    else confidence = 'baja';
  }
  const conf: ConfianzaGeo = confidence ?? 'media';

  const levelRaw = typeof (o.level ?? o.nivel) === 'string' ? String(o.level ?? o.nivel).trim().toLowerCase() : '';
  const level = NIVELES_ES[levelRaw] ?? levelRaw.slice(0, 30);

  let reasons = listaTextos(o.reasons ?? o.razones ?? o.porQue, 8);
  if (!reasons.length && Array.isArray(main?.evidence)) {
    reasons = listaTextos(
      (main.evidence as Record<string, unknown>[]).map((e) => {
        if (!e || typeof e !== 'object') return '';
        const clue = textoLimpio(e.clue, 150);
        const why = textoLimpio(e.why, 200);
        return [clue, why].filter(Boolean).join(' — ');
      }),
      8,
    );
  }

  const lat = numero(o.lat ?? o.latitude);
  const lon = numero(o.lon ?? o.lng ?? o.longitude);
  const validas = lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  const resuelto = o.resolved !== false && o.ok !== false;
  const ok = resuelto && validas;

  const radioCrudo = numero(o.radius_m ?? o.radiusMeters ?? o.radioMetros ?? o.radio_m);
  const radioPorDefecto: Record<ConfianzaGeo, number> = { alta: 150, media: 1500, baja: 25000 };
  const radio = ok ? Math.min(2_000_000, Math.max(1, Math.round(radioCrudo != null && radioCrudo > 0 ? radioCrudo : radioPorDefecto[conf]))) : 0;

  const placeAgente = textoLimpio(o.place ?? o.nombre ?? o.lugar, 140);
  const placeMain = textoLimpio(main?.name, 140);
  const missingTxt = textoLimpio(o.missing ?? o.falta ?? o.missing_evidence, 300) || null;

  return {
    ok,
    place: placeAgente || placeMain || (ok && lat != null && lon != null ? `Zona ${lat.toFixed(4)}, ${lon.toFixed(4)}` : 'Ubicación sin fijar'),
    lat: ok ? lat : null,
    lon: ok ? lon : null,
    radiusMeters: radio,
    confidence: conf,
    level: level || 'zona',
    reasons,
    alternatives: listaTextos(o.alternatives, 5),
    missing: ok ? missingTxt : missingTxt ?? (resuelto ? 'La respuesta del agente no traía unas coordenadas válidas; no se muestra ningún punto inventado.' : 'No hubo suficientes pistas comprobadas para fijar un punto sin inventarlo.'),
    agent,
  };
}

/** Radio legible en español: «≈ 300 m» o «≈ 1,5 km». */
export function formatRadio(m: number): string {
  if (!Number.isFinite(m) || m <= 0) return 'sin radio fijo';
  if (m < 1000) return `≈ ${Math.round(m)} m`;
  return `≈ ${(m / 1000).toFixed(m < 10_000 ? 1 : 0).replace('.', ',')} km`;
}

export function osmUrlDeCoordenadas(lat: number, lon: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=16/${lat.toFixed(5)}/${lon.toFixed(5)}`;
}

/** Pasos visibles mientras trabaja el agente (como en la tarjeta aprobada). */
export const PASOS_GEO = [
  'Preparando geo-sleuth, uv y el navegador',
  'Leyendo metadatos, texto (OCR) y búsqueda inversa',
  'Anotando pistas y candidatos en el tablero',
  'Comparando candidatos en mapas, sombras o satélite',
  'Revisando la evidencia y escribiendo la conclusión',
] as const;

/**
 * A qué paso (0..4) corresponde la última línea vista, sin retroceder: los pasos reales se solapan un poco y el usuario
 * ve el punto más avanzado alcanzado (`✓` los anteriores, `…` el actual).
 */
export function pasoGeoAvanzado(linea: string, actual: number): number {
  const l = linea.toLowerCase();
  let p = actual;
  if (/evidence\.py|report --merge|result\.json|@@geo_json_ok|conclusi|informe final/.test(l)) p = Math.max(p, 4);
  else if (/osm\.py|overpass|geo\.py|sun\.py|terrain\.py|sat_scan\.py|match\.py|gsv\.py|baidu_pano|clues\.py|pose\.py|sombra|shadow|sat[eé]lite/.test(l)) p = Math.max(p, 3);
  else if (/board\.py|board\.json|candidat|candidate|clue\b|pista/.test(l)) p = Math.max(p, 2);
  else if (/intake\.py|exif|ocr|revimg|b[uú]squeda inversa|reverse image|pillow|rapidocr/.test(l)) p = Math.max(p, 1);
  return Math.min(PASOS_GEO.length - 1, p);
}
