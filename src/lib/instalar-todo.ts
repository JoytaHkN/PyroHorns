/**
 * «Instalar todo»: el catálogo de lo que la app puede instalar, ordenado por lotes, y el planificador (puro, con pruebas).
 * Cada paso sabe a qué lote pertenece y cómo se comprueba; quien lo ejecuta (`instalar-run.ts`) es la pantalla `/instalar`.
 * El mismo catálogo, para Linux de escritorio, está en `kubuntu/instalar-todo.sh` (una prueba comprueba que usan las mismas versiones).
 * Decidido el 2026-12-21: sin restricciones por red (datos o wifi), solo se muestra el tamaño; un paso que falla no detiene el resto.
 */
import { GALLERY_DL_VERSION, galleryInstallScript } from '@/lib/imagenes-web';
import { CLI, installCli } from '@/data/agent-clis';
import { CLAUDE_CODE_COMMAND } from '@/data/claude-code';
import { NODE } from '@/data/linux';
import { GRAPHIFY_VERSION, graphifyInstallScript } from '@/lib/graphify';
import { FOTO_TOOLS, installScript as fotoInstall, type FotoTool } from '@/lib/fotos-pro';
import { FFMPEG_CHECK, FFMPEG_INSTALL_SCRIPT, FFMPEG_SIZE } from '@/lib/video-texto';

/** De menor a mayor: cada lote incluye los anteriores. */
export type Tier = 'minimo' | 'basico' | 'vision' | 'intermedio' | 'completo';

export const TIERS: { key: Tier; label: string; what: string }[] = [
  { key: 'minimo', label: 'Básico mínimo', what: 'Debian, Node y los agentes (Claude Code, Codex, OpenCode, Antigravity).' },
  { key: 'basico', label: 'Básico estándar', what: 'Lo anterior + herramientas base, Graphify, un modelo de chat, búsqueda en Cuadernos y dictado: todas las funciones de la app.' },
  { key: 'vision', label: 'Básico con visión', what: 'Lo anterior + un modelo que mira imágenes.' },
  { key: 'intermedio', label: 'Intermedio', what: 'Lo anterior + voces, imágenes, seguridad básica, geo-sleuth y quitar marcas de agua.' },
  { key: 'completo', label: 'Completo («Instalar todo»)', what: 'Lo anterior + editor todo en uno, orientación, ampliar, sincronizar, modelos grandes y herramientas externas.' },
];

export const tierRank = (t: Tier): number => TIERS.findIndex((x) => x.key === t);

export type StepKind = 'debian' | 'node' | 'model' | 'mmproj' | 'voice' | 'dictation' | 'script';

export interface Step {
  id: string;
  label: string;
  tier: Tier;
  kind: StepKind;
  /** Id del modelo, de la voz o del dictado. */
  ref?: string;
  /** Orden para Debian: debe salir bien (código 0). Si hay `check`, sale 0 cuando ya está puesto. */
  script?: string;
  check?: string;
  /** Tamaño de descarga aproximado, en MB (los de modelos salen del catálogo; los demás son estimaciones). */
  megabytes: number;
  /** Solo en el PC (no en el Debian de la app). */
  pcOnly?: boolean;
  /** Programa de terceros que se descarga al instalarlo: la pantalla lo dice. */
  external?: string;
}

const aptBase = 'export DEBIAN_FRONTEND=noninteractive; apt-get update && apt-get install -y --no-install-recommends git python3 python3-venv python3-pip pipx curl ca-certificates openssh-client tmux nano';
const marker = (id: string) => `$HOME/.pyrohorns-instalado/${id}`;
const mark = (id: string) => `mkdir -p "$HOME/.pyrohorns-instalado" && touch "${marker(id)}"`;
/** Lo que se comprueba al terminar un paso de «script»: marca propia, para no depender de cada herramienta. */
const done = (id: string) => `[ -f "${marker(id)}" ]`;

export const SYNCTHING = {
  version: 'v2.2.0',
  arm64: { url: 'https://github.com/syncthing/syncthing/releases/download/v2.2.0/syncthing-linux-arm64-v2.2.0.tar.gz', sha256: 'b318c3e4952685cc339587a5039a704e5f6c74fe39dd734b5623306f83ae4a36' },
  amd64: { url: 'https://github.com/syncthing/syncthing/releases/download/v2.2.0/syncthing-linux-amd64-v2.2.0.tar.gz', sha256: '7482a95771c7ac7adf1b59dd1c471ca11ab54387c35557a209d09a7b363dcda4' },
} as const;
export const COPYPARTY_VERSION = '1.20.29';
export const GEO_SLEUTH = { repo: 'https://github.com/Oldcircle/geo-sleuth', commit: '4f62919e0df45241148ccdd681bf51521a644534' } as const;
export const FRIGATE = { image: 'ghcr.io/blakeblackshear/frigate:0.18.4' } as const;
export const GHUNT = { version: '2.3.4' } as const;

const frigateScript = `sudo apt-get install -y podman && mkdir -p "$HOME/frigate/config" "$HOME/frigate/media" && printf 'services:\\n  frigate:\\n    image: ${FRIGATE.image}\\n    volumes:\\n      - ./config:/config\\n      - ./media:/media/frigate\\n    ports:\\n      - "127.0.0.1:8971:8971"\\n' > "$HOME/frigate/compose.yml" && ${mark('frigate')}`;

const pip = (id: string, pkg: string) => `command -v ${id} >/dev/null 2>&1 || { export PATH="$HOME/.local/bin:$PATH"; pipx install ${pkg}; }`;

const syncthingScript = `a=$(uname -m); if [ "$a" = x86_64 ]; then u=${SYNCTHING.amd64.url}; s=${SYNCTHING.amd64.sha256}; else u=${SYNCTHING.arm64.url}; s=${SYNCTHING.arm64.sha256}; fi; d=$(mktemp -d) && curl -fL --retry 8 -C - -o "$d/s.tgz" "$u" && echo "$s  $d/s.tgz" | sha256sum -c - && tar -xzf "$d/s.tgz" -C "$d" --strip-components=1 && install -m 0755 "$d/syncthing" /usr/local/bin/syncthing && rm -rf "$d" && ${mark('syncthing')}`;

const geoScript = `d=$HOME/.pyrohorns-instalado/geo-sleuth-src; rm -rf "$d"; git clone ${GEO_SLEUTH.repo} "$d" && git -C "$d" checkout -q ${GEO_SLEUTH.commit} && for t in "$HOME/.claude/skills" "$HOME/.agents/skills"; do mkdir -p "$t" && rm -rf "$t/geo-sleuth" && cp -r "$d/skills/geo-sleuth" "$t/geo-sleuth"; done && ${mark('geo-sleuth')}`;

const fotoOpts = { base: '$HOME/fotos-pro', entrada: '$HOME/fotos-pro/entrada', salida: '$HOME/fotos-pro/salida' };
const EXTERNAL: Record<FotoTool, string> = {
  orientacion: 'Image Extender (MIT; envía las fotos a OpenRouter/Gemini)',
  todo: 'IOPaint (Apache-2.0, archivado)',
  marcas: 'WatermarkRemover-AI (MIT)',
  ampliar: 'Real-ESRGAN (BSD-3-Clause) vía Spandrel (MIT)',
  mejorar: 'SCUNet (Apache-2.0), Real-ESRGAN (BSD-3-Clause), GFPGAN (Apache-2.0) y facexlib (MIT)',
};
const fotoStep = (tool: FotoTool, tier: Tier, megabytes: number): Step => ({
  id: `fotos-${tool}`,
  label: FOTO_TOOLS.find((t) => t.key === tool)?.title ?? tool,
  tier,
  kind: 'script',
  script: `${fotoInstall(tool, fotoOpts)}; ${mark(`fotos-${tool}`)}`,
  check: done(`fotos-${tool}`),
  megabytes,
  external: EXTERNAL[tool],
});

const cliStep = (id: keyof typeof CLI, label: string, megabytes: number): Step => ({
  id: `cli-${id}`,
  label,
  tier: 'minimo',
  kind: 'script',
  script: installCli(id),
  check: `command -v ${id} >/dev/null 2>&1`,
  megabytes,
});

/** Todo el catálogo. Los CLIs llevan un marcador que `instalar-run.ts` sustituye por `installCli(id)` (vive en `data/agent-clis.ts`). */
export const STEPS: Step[] = [
  { id: 'debian', label: 'Linux (Debian 13)', tier: 'minimo', kind: 'debian', megabytes: 30 },
  { id: 'node', label: `Node.js ${NODE.version}`, tier: 'minimo', kind: 'node', megabytes: NODE.megabytes },
  { id: 'claude', label: 'Claude Code', tier: 'minimo', kind: 'script', script: CLAUDE_CODE_COMMAND.replace(/ && claude$/, ''), check: 'command -v claude >/dev/null 2>&1', megabytes: 150 },
  cliStep('codex', `Codex ${CLI.codex.version}`, 60),
  cliStep('opencode', `OpenCode ${CLI.opencode.version}`, 50),
  cliStep('agy', `Antigravity ${CLI.agy.version}`, 80),
  { id: 'apt-base', label: 'Herramientas base de Linux', tier: 'basico', kind: 'script', script: `${aptBase} && ${mark('apt-base')}`, check: done('apt-base'), megabytes: 120 },
  // Para leer los videos adjuntos en el Taller (fotogramas y hojas). Si falta, el Taller lo instala solo con el primer video.
  { id: 'ffmpeg', label: 'ffmpeg (leer los videos adjuntos en el Taller)', tier: 'basico', kind: 'script', script: FFMPEG_INSTALL_SCRIPT, check: FFMPEG_CHECK, megabytes: FFMPEG_SIZE.downloadMB },
  { id: 'graphify', label: `Graphify ${GRAPHIFY_VERSION} (mapa del código)`, tier: 'basico', kind: 'script', script: graphifyInstallScript(), check: 'command -v graphify >/dev/null 2>&1 || [ -x "$HOME/.local/bin/graphify" ]', megabytes: 150 },
  { id: 'model-chat', label: 'Modelo de chat (LFM3 1,7B)', tier: 'basico', kind: 'model', ref: 'lfm3-1.7b', megabytes: 1116 },
  { id: 'model-embed', label: 'Búsqueda en Cuadernos (Granite)', tier: 'basico', kind: 'model', ref: 'granite-embed', megabytes: 219 },
  { id: 'dictado', label: 'Dictado sin conexión (Canary)', tier: 'basico', kind: 'dictation', ref: 'canary', megabytes: 154 },
  { id: 'model-vision', label: 'Modelo con visión (MiniCPM-V 1B)', tier: 'vision', kind: 'model', ref: 'minicpm-v-1b', megabytes: 666 },
  { id: 'model-vision-mm', label: 'Complemento de visión', tier: 'vision', kind: 'mmproj', ref: 'minicpm-v-1b', megabytes: 0 },
  { id: 'voz-sharvard', label: 'Voz sharvard (España)', tier: 'intermedio', kind: 'voice', ref: 'sharvard', megabytes: 80 },
  { id: 'voz-daniela', label: 'Voz daniela (Argentina)', tier: 'intermedio', kind: 'voice', ref: 'daniela', megabytes: 116 },
  { id: 'model-img', label: 'Imágenes rápidas (SDXS)', tier: 'intermedio', kind: 'model', ref: 'sdxs-512', megabytes: 683 },
  { id: 'model-taesd', label: 'Vista previa de imágenes (TAESD)', tier: 'intermedio', kind: 'model', ref: 'taesd-sd15', megabytes: 10 },
  { id: 'seg-basicas', label: 'Seguridad: redes, web y defensa', tier: 'intermedio', kind: 'script', script: `export DEBIAN_FRONTEND=noninteractive; apt-get update && apt-get install -y --no-install-recommends nmap ncat bind9-dnsutils whois traceroute socat lynis chkrootkit rkhunter clamav && ${mark('seg-basicas')}`, check: done('seg-basicas'), megabytes: 350 },
  { id: 'gallery-dl', label: `gallery-dl ${GALLERY_DL_VERSION} (descargar imágenes de sitios de galerías)`, tier: 'intermedio', kind: 'script', script: `${galleryInstallScript()} && ${mark('gallery-dl')}`, check: done('gallery-dl'), megabytes: 25, external: 'gallery-dl (GPL-2.0)' },
  { id: 'geo-sleuth', label: 'geo-sleuth (ubicar una foto)', tier: 'intermedio', kind: 'script', script: geoScript, check: done('geo-sleuth'), megabytes: 5, external: 'geo-sleuth (MIT)' },
  fotoStep('marcas', 'intermedio', 4000),
  fotoStep('todo', 'completo', 3500),
  fotoStep('orientacion', 'completo', 400),
  fotoStep('ampliar', 'completo', 1500),
  fotoStep('mejorar', 'completo', 2200),
  { id: 'syncthing', label: `Syncthing ${SYNCTHING.version} (sincronizar sin servidor)`, tier: 'completo', kind: 'script', script: syncthingScript, check: done('syncthing'), megabytes: 14, external: 'Syncthing (MPL-2.0)' },
  { id: 'copyparty', label: `copyparty ${COPYPARTY_VERSION} (compartir archivos por web)`, tier: 'completo', kind: 'script', script: `${pip('copyparty', `copyparty==${COPYPARTY_VERSION}`)} && ${mark('copyparty')}`, check: done('copyparty'), megabytes: 10, external: 'copyparty (MIT)' },
  { id: 'ghunt', label: `GHunt ${GHUNT.version} (revisar tu propia cuenta de Google)`, tier: 'completo', kind: 'script', script: `${pip('ghunt', `ghunt==${GHUNT.version}`)} && ${mark('ghunt')}`, check: done('ghunt'), megabytes: 80, external: 'GHunt (AGPL-3.0, programa externo que se descarga al instalarlo)' },
  { id: 'model-vl4b', label: 'Visión grande (Qwen3-VL 4B)', tier: 'completo', kind: 'model', ref: 'qwen3-vl-4b-oficial', megabytes: 2497 },
  { id: 'model-nano4b', label: 'Chat grande (Nemotron Nano 4B)', tier: 'completo', kind: 'model', ref: 'nemotron-nano-4b', megabytes: 2837 },
  { id: 'model-dream', label: 'Imágenes de más calidad (DreamShaper 8)', tier: 'completo', kind: 'model', ref: 'dreamshaper8-lcm', megabytes: 1571 },
  { id: 'frigate', label: 'Frigate (cámaras con Docker/Podman)', tier: 'completo', kind: 'script', script: frigateScript, check: done('frigate'), megabytes: 2000, pcOnly: true, external: 'Frigate (MIT); reconoce caras y matrículas: úsalo solo con tus cámaras' },
];

export type Where = 'phone' | 'pc';

/** Pasos que corresponden a un lote en un sitio (el teléfono no lleva los «solo PC»; el PC no lleva Debian ni modelos de la app). */
export function planFor(tier: Tier, where: Where = 'phone'): Step[] {
  const max = tierRank(tier);
  return STEPS.filter((s) => tierRank(s.tier) <= max && (where === 'pc' ? s.kind === 'script' : !s.pcOnly));
}

export const totalMegabytes = (steps: Step[]): number => steps.reduce((n, s) => n + s.megabytes, 0);

export function sizeLabel(megabytes: number): string {
  return megabytes >= 1000 ? `${(megabytes / 1000).toFixed(1).replace('.', ',')} GB` : `${Math.round(megabytes)} MB`;
}

export type StepState = 'pending' | 'running' | 'done' | 'failed';

/** Lo que falta por instalar de un lote, dado lo que ya está. */
export const remaining = (steps: Step[], installed: ReadonlySet<string>): Step[] => steps.filter((s) => !installed.has(s.id));
