/**
 * «Fotos pro»: quitar marcas de agua y cambiar la orientación de una foto, con herramientas abiertas que corren en el Debian de
 * la app (teléfono, solo CPU) o en un Linux de escritorio (con o sin GPU; `kubuntu/fotos-pro.sh` hace lo mismo).
 * Versiones fijadas a una versión/commit concretos. El dueño del proyecto decidió integrarlas sin comprobar la licencia visible
 * (IOPaint está archivado y el borrador de Real-ESRGAN/otros no se usa); ver THIRD_PARTY_NOTICES.md.
 */
import { mejorarExec, mejorarInstall, pasosArg } from './mejorar-fotos';

export type FotoTool = 'todo' | 'marcas' | 'orientacion' | 'ampliar' | 'mejorar';

export const IOPAINT_VERSION = '1.6.0';
export const WMR_REPO = 'https://github.com/D-Ogi/WatermarkRemover-AI';
export const WMR_COMMIT = '127108a5bff1b880ad34ba26ac8b60710b69bb3b';
export const SPANDREL_VERSION = '0.4.2';
export const ESRGAN_URL = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth';
export const ESRGAN_SHA256 = '4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1';
export const EXT_REPO = 'https://github.com/boona13/image-extender';
export const EXT_COMMIT = '4a8d674cf887b9ab53733cc88f29c5a123f5cbe7';
/** Programa que amplía una carpeta de fotos con Real-ESRGAN (Spandrel carga el modelo; se procesa por teselas para no agotar la memoria). */
export const ESRGAN_SCRIPT = `import sys, os, glob
import numpy as np
import torch
from PIL import Image
from spandrel import ModelLoader

src, dst, weights = sys.argv[1], sys.argv[2], sys.argv[3]
dev = 'cuda' if torch.cuda.is_available() else 'cpu'
model = ModelLoader().load_from_file(weights).to(dev).eval()
scale = int(model.scale)
TILE, PAD = 256, 16


def up(img):
    x = torch.from_numpy(np.asarray(img.convert('RGB'), dtype=np.float32) / 255).permute(2, 0, 1)[None].to(dev)
    h, w = x.shape[2], x.shape[3]
    out = torch.zeros(1, 3, h * scale, w * scale)
    with torch.no_grad():
        for y in range(0, h, TILE):
            for xx in range(0, w, TILE):
                y0, x0 = max(y - PAD, 0), max(xx - PAD, 0)
                y1, x1 = min(y + TILE + PAD, h), min(xx + TILE + PAD, w)
                t = model(x[:, :, y0:y1, x0:x1]).clamp(0, 1).cpu()
                cy, cx = (y - y0) * scale, (xx - x0) * scale
                ch, cw = min(TILE, h - y) * scale, min(TILE, w - xx) * scale
                out[:, :, y * scale:y * scale + ch, xx * scale:xx * scale + cw] = t[:, :, cy:cy + ch, cx:cx + cw]
    arr = (out[0].permute(1, 2, 0).numpy() * 255).round().astype(np.uint8)
    return Image.fromarray(arr)


os.makedirs(dst, exist_ok=True)
for path in sorted(glob.glob(os.path.join(src, '*'))):
    if path.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
        name = os.path.splitext(os.path.basename(path))[0]
        up(Image.open(path)).save(os.path.join(dst, '%s_x%d.png' % (name, scale)))
        print('hecha', path, flush=True)
`;
export const IOPAINT_PORT = 8081;
export const EXTENDER_PORT = 3081;
/** Carpetas en el teléfono (el Linux de la app las ve en /sdcard con «Todo el almacenamiento»). */
export const PHONE_IN = '/sdcard/Pictures/PyroHorns/FotosPro/entrada';
export const PHONE_OUT = '/sdcard/Pictures/PyroHorns/FotosPro/salida';

export interface FotoTools {
  key: FotoTool;
  title: string;
  what: string;
  /** Qué pasa con tus fotos: se dice tal cual en la pantalla. */
  privacy: string;
  /** Si abre una página (true) o procesa una carpeta y termina (false). */
  serves: boolean;
}

export const FOTO_TOOLS: FotoTools[] = [
  {
    key: 'todo',
    title: 'Todo en uno (IOPaint)',
    what: 'Editor con pincel: borras marcas, objetos y textos con LaMa. Local, sin cuentas. Archivado por su autor, pero funciona.',
    privacy: 'Todo ocurre en este equipo; solo se descargan los modelos la primera vez.',
    serves: true,
  },
  {
    key: 'marcas',
    title: 'Quitar marcas (WatermarkRemover-AI)',
    what: 'Detecta la marca sola (Florence-2) y la rellena con LaMa; procesa una carpeta entera sin que dibujes nada.',
    privacy: 'Todo ocurre en este equipo; solo se descargan los modelos la primera vez.',
    serves: false,
  },
  {
    key: 'orientacion',
    title: 'Cambiar orientación (Image Extender)',
    what: 'Pasa una foto de vertical a horizontal (o al revés) inventando los lados con Gemini y unión suave (Poisson). Elige la mejor de 3.',
    privacy: 'Las fotos se envían a OpenRouter/Gemini con tu propia llave; no es local. La llave se pega en su página y queda solo en el navegador.',
    serves: true,
  },
];

FOTO_TOOLS.push({
  key: 'ampliar',
  title: 'Ampliar fotos (Real-ESRGAN)',
  what: 'Agranda fotos pequeñas ×4 sin que se vean borrosas, por carpeta. Reemplaza a Upscayl: mismo modelo, sin Electron.',
  privacy: 'Todo ocurre en este equipo; solo se descargan los pesos del modelo la primera vez.',
  serves: false,
});

FOTO_TOOLS.push({
  key: 'mejorar',
  title: 'Mejorar fotos',
  what: 'Mejora luz y color, quita ruido (SCUNet), da nitidez (Real-ESRGAN) y restaura caras (GFPGAN). Elige una foto de la galería y mira el antes y el después.',
  privacy: 'Todo ocurre en este equipo; solo se descargan los pesos (≈ 0,5 GB) la primera vez. Las caras y el detalle se reconstruyen: pueden cambiar rasgos finos.',
  serves: false,
});

export const toolOf = (key: FotoTool): FotoTools => FOTO_TOOLS.find((t) => t.key === key) ?? FOTO_TOOLS[0]!;
export const toolPort = (key: FotoTool): number => (key === 'orientacion' ? EXTENDER_PORT : IOPAINT_PORT);
export const toolUrl = (key: FotoTool): string => `http://127.0.0.1:${toolPort(key)}/`;

/** Para comillas dobles de sh: deja pasar `$HOME` pero no permite salirse de las comillas. */
export const dq = (text: string): string => text.replace(/["`\\]/g, '\\$&');

/** `'` dentro de comillas simples de sh. */
export const q = (text: string): string => `'${text.replace(/'/g, `'\\''`)}'`;

export interface FotoOpts {
  /** Carpeta de trabajo (venv, clones, modelos). */
  base: string;
  entrada: string;
  salida: string;
  /** Máximo % de la foto que puede ocupar una marca detectada (WatermarkRemover-AI). */
  maxBbox?: number;
  /** Mejorar fotos: qué pasos aplicar (por defecto todos). */
  pasos?: string[];
}

/** Instalación común: Python 3.11 aislado con `uv` (así no importa la versión de Python del sistema) y torch según el equipo. */
function prelude(o: FotoOpts): string[] {
  return [
    'set -e',
    `BASE="${dq(o.base)}"`,
    'mkdir -p "$BASE"',
    'sudo_() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }',
    'need() { command -v "$1" >/dev/null 2>&1 || { echo "@@instalando $1"; sudo_ apt-get update -qq && sudo_ apt-get install -y --no-install-recommends "${@:2}"; }; }',
    'need git git ca-certificates',
    'need curl curl ca-certificates',
    // Clona con reintentos a una carpeta temporal: un clon cortado a medias ya no deja el proyecto roto para siempre.
    'clonar() { if ! { [ -d "$2/.git" ] && git -C "$2" cat-file -e "$3^{commit}" 2>/dev/null; }; then rm -rf "$2" "$2.tmp"; n=0; until git clone -q "$1" "$2.tmp"; do n=$((n+1)); [ "$n" -ge 3 ] && { echo "No se pudo clonar $1 (revisa la conexión)" >&2; exit 1; }; rm -rf "$2.tmp"; sleep 3; done; mv "$2.tmp" "$2"; fi; git -C "$2" checkout -q "$3"; }',
    'need python3 python3 python3-venv python3-pip',
    // Torch: con una NVIDIA, la rueda por defecto (trae CUDA); sin ella en x86, la de CPU (mucho más ligera); en ARM ya es de CPU.
    'if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi >/dev/null 2>&1; then DEV=cuda; TORCH="torch torchvision"; else DEV=cpu; TORCH="torch torchvision"; [ "$(uname -m)" = x86_64 ] && TORCH="torch torchvision --index-url https://download.pytorch.org/whl/cpu"; fi',
    'echo "@@equipo $DEV"',
    'uvenv() { [ -x "$BASE/uv/bin/uv" ] || { python3 -m venv "$BASE/uv" && "$BASE/uv/bin/pip" install -q uv; }; [ -x "$BASE/$1/bin/python" ] || "$BASE/uv/bin/uv" venv --python 3.11 "$BASE/$1"; }',
    'upip() { "$BASE/uv/bin/uv" pip install --python "$BASE/$1/bin/python" "${@:2}"; }',
  ];
}

function installLines(tool: FotoTool): string[] {
  if (tool === 'todo') {
    return [
      'if [ ! -f "$BASE/iopaint/.listo" ]; then echo "@@instalando IOPaint"; uvenv iopaint; upip iopaint $TORCH; upip iopaint iopaint==' + IOPAINT_VERSION + ' "pydantic<2.11"; "$BASE/iopaint/bin/python" -c "import iopaint.api" || { echo "IOPaint no arranca: dependencias incompatibles (ver arriba)" >&2; exit 1; }; touch "$BASE/iopaint/.listo"; fi',
    ];
  }
  if (tool === 'marcas') {
    return [
      'if [ ! -f "$BASE/wmr/.listo" ]; then echo "@@instalando WatermarkRemover-AI"',
      `  clonar ${WMR_REPO} "$BASE/wmr" ${WMR_COMMIT}`,
      '  uvenv wmr-env; upip wmr-env $TORCH; upip wmr-env -r "$BASE/wmr/requirements-core.txt"; touch "$BASE/wmr/.listo"; fi',
    ];
  }
  if (tool === 'ampliar') {
    return [
      'if [ ! -f "$BASE/ampliar/.listo" ]; then echo "@@instalando Real-ESRGAN"',
      '  uvenv ampliar-env; upip ampliar-env $TORCH; upip ampliar-env spandrel==' + SPANDREL_VERSION + ' pillow numpy',
      '  mkdir -p "$BASE/ampliar" "$BASE/modelos"',
      `  [ -f "$BASE/modelos/RealESRGAN_x4plus.pth" ] || curl -fL --retry 8 -C - -o "$BASE/modelos/RealESRGAN_x4plus.pth" ${ESRGAN_URL}`,
      `  echo "${ESRGAN_SHA256}  $BASE/modelos/RealESRGAN_x4plus.pth" | sha256sum -c - || { rm -f "$BASE/modelos/RealESRGAN_x4plus.pth"; exit 1; }`,
      "  cat > \"$BASE/ampliar/ampliar.py\" <<'PYEOF'",
      ...ESRGAN_SCRIPT.split('\n'),
      'PYEOF',
      '  touch "$BASE/ampliar/.listo"; fi',
    ];
  }
  if (tool === 'mejorar') return mejorarInstall(ESRGAN_URL, ESRGAN_SHA256, SPANDREL_VERSION);
  return [
    'if [ ! -f "$BASE/ext/.listo" ]; then echo "@@instalando Image Extender"',
    '  need npm nodejs npm',
    `  clonar ${EXT_REPO} "$BASE/ext" ${EXT_COMMIT}`,
    '  (cd "$BASE/ext" && npm install && npm run build) && touch "$BASE/ext/.listo"; fi',
  ];
}

/** Instala (solo la primera vez) y deja la herramienta lista. */
export function installScript(tool: FotoTool, o: FotoOpts): string {
  return [...prelude(o), ...installLines(tool), 'echo "@@instalado"'].join('\n');
}

/** Instala si falta y lo ejecuta: abre una página (imprime `@@listo <url>`) o procesa la carpeta de entrada. */
export function runScript(tool: FotoTool, o: FotoOpts): string {
  const run: string[] =
    tool === 'todo'
      ? [
          `mkdir -p ${q(o.salida)}`,
          `echo "@@listo ${toolUrl('todo')}"`,
          `exec "$BASE/iopaint/bin/iopaint" start --model lama --device "$DEV" --host 127.0.0.1 --port ${IOPAINT_PORT} --model-dir "$BASE/modelos" --output-dir ${q(o.salida)}`,
        ]
      : tool === 'marcas'
        ? [
            `mkdir -p ${q(o.entrada)} ${q(o.salida)}`,
            `echo "@@procesando ${o.entrada}"`,
            `cd "$BASE/wmr" && exec "$BASE/wmr-env/bin/python" remwm.py ${q(o.entrada)} ${q(o.salida)} --overwrite --max-bbox-percent=${Math.max(1, Math.min(100, Math.round(o.maxBbox ?? 15)))}`,
          ]
        : tool === 'mejorar'
          ? [`mkdir -p ${q(o.entrada)} ${q(o.salida)}`, `echo "@@procesando ${o.entrada}"`, mejorarExec(q(o.entrada), q(o.salida), pasosArg(o.pasos) || "''")]
          : tool === 'ampliar'
          ? [`mkdir -p ${q(o.entrada)} ${q(o.salida)}`, `echo "@@procesando ${o.entrada}"`, `exec "$BASE/ampliar-env/bin/python" "$BASE/ampliar/ampliar.py" ${q(o.entrada)} ${q(o.salida)} "$BASE/modelos/RealESRGAN_x4plus.pth"`]
          : [`echo "@@listo ${toolUrl('orientacion')}"`, `cd "$BASE/ext" && exec npx next start -H 127.0.0.1 -p ${EXTENDER_PORT}`];
  return [...prelude(o), ...installLines(tool), ...run].join('\n');
}

export type FotoEvent = { kind: 'warning'; text: string } | { kind: 'installing'; what: string } | { kind: 'device'; device: string } | { kind: 'ready'; url: string } | { kind: 'working'; folder: string } | { kind: 'installed' };

/** Interpreta las marcas `@@…` que imprimen los scripts. */
export function fotoLine(line: string): FotoEvent | null {
  const text = line.trim();
  if (text.startsWith('@@instalando ')) return { kind: 'installing', what: text.slice(13) };
  if (text.startsWith('@@equipo ')) return { kind: 'device', device: text.slice(9) };
  if (text.startsWith('@@listo ')) return { kind: 'ready', url: text.slice(8) };
  if (text.startsWith('@@procesando ')) return { kind: 'working', folder: text.slice(13) };
  if (text.startsWith('@@aviso ')) return { kind: 'warning', text: text.slice(8) };
  if (text === '@@instalado') return { kind: 'installed' };
  return null;
}

/** El mensaje de error para la persona: lo de stderr (traceback, git…) y, si no hay, las últimas líneas útiles de la salida. */
export function errorLines(stderr: string | undefined, tail: string[]): string {
  const clean = (text: string) => text.split('\n').map((l) => l.replace(/\u001b\[[0-9;]*m/g, '').trimEnd()).filter((l) => l.trim() && !l.startsWith('@@'));
  const err = clean(stderr ?? '');
  const lines = err.length ? err : clean(tail.join('\n'));
  return lines.slice(-8).join('\n');
}
