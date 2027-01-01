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
/** Real-ESRGAN compacto (mismo proyecto y licencia): en el procesador del teléfono va ≈ 16 veces más rápido que x4plus (2,6 s frente a 42 s por tesela). */
export const ESRGAN_FAST_FILE = 'realesr-general-x4v3.pth';
export const ESRGAN_FAST_URL = 'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth';
export const ESRGAN_FAST_SHA256 = '8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292';
/**
 * Programa que amplía una carpeta de fotos con Real-ESRGAN (Spandrel carga el modelo; se procesa por teselas para no agotar la memoria).
 * Sin GPU, solo fotos de hasta 2048 px por lado y resultado de hasta 4096 px: más no cabe en la memoria del teléfono ni se puede ver.
 * Imprime `@@progreso foto total etapa %` por tesela.
 */
export const ESRGAN_SCRIPT = `import sys, os, glob
import numpy as np
import torch
from PIL import Image, ImageOps
from spandrel import ModelLoader

src, dst, weights = sys.argv[1], sys.argv[2], sys.argv[3]
dev = 'cuda' if torch.cuda.is_available() else 'cpu'
MAX_IN, MAX_OUT = (0, 0) if dev == 'cuda' else (2048, 4096)
model = ModelLoader().load_from_file(weights).to(dev).eval()
scale = int(model.scale)
TILE, PAD = 256, 16
photos = [p for p in sorted(glob.glob(os.path.join(src, '*'))) if p.lower().endswith(('.png', '.jpg', '.jpeg', '.webp'))]


def up(img, n):
    x = torch.from_numpy(np.asarray(img, dtype=np.float32) / 255).permute(2, 0, 1)[None].to(dev)
    h, w = x.shape[2], x.shape[3]
    out = torch.zeros(1, 3, h * scale, w * scale, dtype=torch.uint8)
    tiles = [(y, xx) for y in range(0, h, TILE) for xx in range(0, w, TILE)]
    with torch.no_grad():
        for i, (y, xx) in enumerate(tiles):
            y0, x0 = max(y - PAD, 0), max(xx - PAD, 0)
            y1, x1 = min(y + TILE + PAD, h), min(xx + TILE + PAD, w)
            t = (model(x[:, :, y0:y1, x0:x1]).clamp(0, 1) * 255).round().to(torch.uint8).cpu()
            cy, cx = (y - y0) * scale, (xx - x0) * scale
            ch, cw = min(TILE, h - y) * scale, min(TILE, w - xx) * scale
            out[:, :, y * scale:y * scale + ch, xx * scale:xx * scale + cw] = t[:, :, cy:cy + ch, cx:cx + cw]
            print('@@progreso %d %d ampliar %d' % (n, len(photos), (i + 1) * 100 // len(tiles)), flush=True)
    return Image.fromarray(out[0].permute(1, 2, 0).contiguous().numpy())


os.makedirs(dst, exist_ok=True)
for n, path in enumerate(photos, 1):
    img = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    if MAX_IN and max(img.size) > MAX_IN:
        print('@@aviso %s mide %dx%d px: ya es grande para ampliarla aquí (hasta %d px por lado). Para más detalle usa «Mejorar» → «Más nitidez».' % (os.path.basename(path), img.width, img.height, MAX_IN), flush=True)
        continue
    big = up(img, n)
    if MAX_OUT and max(big.size) > MAX_OUT:
        k = MAX_OUT / max(big.size)
        big = big.resize((round(big.width * k), round(big.height * k)), Image.LANCZOS)
    big.save(os.path.join(dst, '%s_ampliada.png' % os.path.splitext(os.path.basename(path))[0]))
    print('hecha', path, flush=True)
`;
/** Endereza las fotos según su EXIF (las del teléfono vienen giradas) en una carpeta aparte, sin tocar las originales. */
export const ENDEREZAR_SCRIPT = `import sys, os, glob, shutil
from PIL import Image, ImageOps

src, dst = sys.argv[1], sys.argv[2]
shutil.rmtree(dst, ignore_errors=True)
os.makedirs(dst)
for path in sorted(glob.glob(os.path.join(src, '*'))):
    if not path.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
        continue
    out = os.path.join(dst, os.path.basename(path))
    img = Image.open(path)
    if img.getexif().get(0x0112, 1) in (0, 1):
        shutil.copyfile(path, out)
    elif out.lower().endswith(('.jpg', '.jpeg')):
        ImageOps.exif_transpose(img).convert('RGB').save(out, quality=95)
    else:
        ImageOps.exif_transpose(img).save(out)
`;
export const TORCH_CPU_INDEX = 'https://download.pytorch.org/whl/cpu';
/** torch 2.16 quitó `torch.jit.load`, con el que IOPaint y WatermarkRemover-AI cargan LaMa; WatermarkRemover-AI pide ≥ 2.14. Sin `*`: va sin comillas en sh. */
export const TORCH_SPEC = 'torch>=2.14,<2.16 torchvision';
export const IOPAINT_PORT = 8081;
/** Donde IOPaint guarda LaMa con `--model-dir "$BASE/modelos"` (lo pone en `XDG_CACHE_HOME`, y torch.hub baja a `torch/hub/checkpoints`). */
export const IOPAINT_LAMA = '$BASE/modelos/torch/hub/checkpoints/big-lama.pt';
export const EXTENDER_PORT = 3081;
/** Carpetas en el teléfono (el Linux de la app las ve en /sdcard con «Todo el almacenamiento»). */
export const PHONE_IN = '/sdcard/Pictures/PyroHorns/FotosPro/entrada';
export const PHONE_OUT = '/sdcard/Pictures/PyroHorns/FotosPro/salida';
/**
 * Carpetas propias de la app, que Debian ve como `/workspace`: las fotos elegidas en la galería se copian aquí y los resultados
 * se ven en la app y se guardan en la galería sin pedir «Todo el almacenamiento».
 */
export const APP_DIR = '/workspace/fotos-pro';
export const appIn = (tool: FotoTool): string => `${APP_DIR}/${tool}/entrada`;
export const appOut = (tool: FotoTool): string => `${APP_DIR}/${tool}/salida`;
/** Herramientas que procesan fotos elegidas de la galería (las demás abren su página). */
export const PICK_TOOLS: readonly FotoTool[] = ['marcas', 'ampliar', 'mejorar'];
export const isPhoto = (name: string): boolean => /\.(png|jpe?g|webp)$/i.test(name);
/** Extensión de una foto elegida (por su dirección); si no se reconoce, jpg. */
export const photoExt = (uri: string): string => (uri.match(/\.(png|jpe?g|webp)(?:\?|$)/i)?.[1] ?? 'jpg').toLowerCase();
/** Nombre de la copia: único (la galería reconoce las fotos por su nombre y no guardaría una segunda con el mismo). */
export const photoName = (uri: string, stamp: number, index: number): string => `foto-${stamp}-${index + 1}.${photoExt(uri)}`;
/**
 * Nombre para lo que guardó IOPaint (llega con el de la foto original): único por la hora y sin espacios ni tildes, que en la
 * dirección `file://` irían codificados y la galería no encontraría el archivo.
 */
export const iopaintName = (name: string, stamp: number): string =>
  `iopaint-${stamp}-${name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w.-]+/g, '_').replace(/^[_.]+/, '').slice(-80) || 'foto.png'}`;

export interface FotoTools {
  key: FotoTool;
  title: string;
  what: string;
  /** Qué pasa con tus fotos: se dice tal cual en la pantalla. */
  privacy: string;
  /** Nombres técnicos (herramienta y modelos). Solo se ve dentro de la herramienta (probador Andrés: jerga en la lista). */
  tech?: string;
  /** Si abre una página (true) o procesa una carpeta y termina (false). */
  serves: boolean;
}

export const FOTO_TOOLS: FotoTools[] = [
  {
    key: 'todo',
    title: 'Borrar marcas, objetos o textos',
    what: 'Pintas sobre la foto lo que quieres quitar y la app lo rellena. Vale para una foto o para una carpeta entera.',
    privacy: 'Tus fotos no salen de tu equipo. La primera vez se descargan las herramientas (varios gigabytes) y cada foto tarda un poco.',
    tech: 'Herramienta: IOPaint con el modelo LaMa, de código abierto. Ya no se actualiza (su autor la archivó), pero funciona.',
    serves: true,
  },
  {
    key: 'marcas',
    title: 'Quitar marcas de agua',
    what: 'Encuentra la marca sola y la tapa, sin que pintes nada. Procesa una carpeta entera.',
    privacy: 'Tus fotos no salen de tu equipo. La primera vez se descargan las herramientas (varios gigabytes).',
    tech: 'Herramienta: WatermarkRemover-AI, de código abierto (encuentra la marca con Florence-2 y la tapa con LaMa).',
    serves: false,
  },
  {
    key: 'orientacion',
    title: 'Cambiar la orientación',
    what: 'Pasa una foto de vertical a horizontal (o al revés) completando lo que falta en los lados. Elige la mejor de tres opciones.',
    privacy: 'Ojo: esta sí envía tus fotos a internet (servicio Gemini, con tu propia clave). La clave se pega en su página y queda solo en ese navegador.',
    tech: 'Herramienta: Image Extender; usa Gemini (por OpenRouter) y une los bordes con el método de Poisson.',
    serves: true,
  },
];

FOTO_TOOLS.push({
  key: 'ampliar',
  title: 'Ampliar fotos',
  what: 'Agranda fotos pequeñas hasta 4 veces sin que se vean borrosas, una carpeta entera de una vez.',
  privacy: 'Tus fotos no salen de tu equipo. La primera vez se descarga el modelo.',
  tech: 'Herramienta: Real-ESRGAN, de código abierto (el mismo modelo que usa Upscayl).',
  serves: false,
});

FOTO_TOOLS.push({
  key: 'mejorar',
  title: 'Mejorar fotos',
  what: 'Corrige luz y color, quita el ruido, da nitidez y arregla caras. Elige una foto de la galería y compara el antes y el después.',
  privacy: 'Tus fotos no salen de tu equipo. La primera vez se descargan las herramientas (unos 0,5 GB). Las caras y los detalles se reconstruyen: pueden cambiar un poco rasgos finos.',
  tech: 'Herramientas: SCUNet, Real-ESRGAN y GFPGAN, de código abierto.',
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
  /** Quitar marcas: qué le pide buscar a Florence-2 (por defecto «watermark»). */
  detect?: MarcaBusca;
}

/**
 * Qué busca «Quitar marcas». Probado en el teléfono: con «watermark» Florence-2 tomó por marca un parche del traje y dejó el texto
 * «MiMarca.com»; con «text» encontró y borró el texto. Por eso se puede elegir.
 */
export type MarcaBusca = 'watermark' | 'text' | 'logo';
export const MARCA_BUSCA: { id: MarcaBusca; label: string }[] = [
  { id: 'watermark', label: 'Marca de agua' },
  { id: 'text', label: 'Texto' },
  { id: 'logo', label: 'Logo' },
];

/**
 * Instalación común: Python 3.11 aislado (así no importa la versión de Python del sistema) y torch según el equipo.
 * `uv` solo descarga Python; los paquetes los instala `pip`: uv enlaza entre sí los archivos repetidos de una rueda y, bajo
 * PRoot (`--link2symlink`, como en el Debian de la app), esos enlaces quedan rotos («failed to copy … No such file or directory»).
 */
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
    // Torch: con una NVIDIA, la rueda por defecto (trae CUDA); sin ella, la de CPU. En ARM la de PyPI también trae CUDA desde
    // torch 2.9 (≈ 5,5 GB por entorno, con `nvidia` y `triton`); la de CPU ocupa ≈ 0,8 GB.
    `if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi >/dev/null 2>&1; then DEV=cuda; TORCH="${TORCH_SPEC}"; else DEV=cpu; TORCH="${TORCH_SPEC} --index-url ${TORCH_CPU_INDEX}"; fi`,
    'echo "@@equipo $DEV"',
    // Sin GPU, un entorno que quedó con el torch de CUDA (versiones anteriores) se borra con su marca de «listo» y se rehace con el
    // de CPU; también la caché de uv, que guardaba esas ruedas.
    'sincuda() { if [ "$DEV" = cpu ] && ls -d "$BASE/$1"/lib/python3*/site-packages/nvidia >/dev/null 2>&1; then echo "@@aviso Se rehace $1 sin CUDA (libera varios GB)"; rm -rf "$BASE/$1" "$2" "$HOME/.cache/uv"; fi; }',
    'py311() { [ -x "$BASE/uv/bin/uv" ] || { python3 -m venv "$BASE/uv" && "$BASE/uv/bin/pip" install -q uv; } >&2; "$BASE/uv/bin/uv" python find 3.11 2>/dev/null || { "$BASE/uv/bin/uv" python install 3.11 >&2 && "$BASE/uv/bin/uv" python find 3.11; }; }',
    // Un entorno a medias de una versión anterior (creado por uv, sin pip) se rehace.
    'entorno() { if [ -x "$BASE/$1/bin/python" ] && ! "$BASE/$1/bin/python" -m pip --version >/dev/null 2>&1; then rm -rf "$BASE/$1"; fi; [ -x "$BASE/$1/bin/python" ] || { local py; py=$(py311) && "$py" -m venv "$BASE/$1"; }; }',
    // Los entornos ya listos de versiones anteriores (creados por uv) no traen pip.
    'pipok() { "$BASE/$1/bin/python" -m pip --version >/dev/null 2>&1 || "$BASE/$1/bin/python" -m ensurepip -q >/dev/null; }',
    // Un reintento: un corte de red no deja la instalación rota.
    'upip() { pipok "$1"; "$BASE/$1/bin/python" -m pip install -q --disable-pip-version-check "${@:2}" || { echo "@@aviso Reintentando la descarga de paquetes"; sleep 3; "$BASE/$1/bin/python" -m pip install -q --disable-pip-version-check "${@:2}"; }; }',
    'utorch() { upip "$1" $TORCH; }',
    // OpenCV sin pantalla: el de escritorio (lo piden IOPaint y facexlib) busca libGL y libxcb, que el Debian de la app no trae.
    `singui() { local v; v=$("$BASE/$1/bin/python" -c "import importlib.metadata as m; print(m.version('opencv-python'))" 2>/dev/null) || return 0; echo "@@instalando OpenCV sin pantalla"; pipok "$1"; "$BASE/$1/bin/python" -m pip uninstall -q -y opencv-python opencv-python-headless || true; upip "$1" "opencv-python-headless==$v" || upip "$1" opencv-python-headless; }`,
    // Pesos de modelos: la descarga se reanuda si se corta y se comprueba con SHA-256.
    'peso() { local f="$BASE/modelos/$1"; mkdir -p "$BASE/modelos"; [ -f "$f" ] || { echo "@@instalando $1"; curl -fsSL --retry 8 -C - -o "$f.part" "$2" && mv "$f.part" "$f"; }; echo "$3  $f" | sha256sum -c --quiet - || { rm -f "$f"; echo "$1 llegó dañado; vuelve a intentarlo" >&2; exit 1; }; }',
    // Real-ESRGAN: x4plus con GPU; sin ella, el compacto (≈ 16 veces más rápido en el teléfono).
    `esrgan() { if [ "$DEV" = cuda ]; then ESRGAN_PESO=RealESRGAN_x4plus.pth; peso "$ESRGAN_PESO" ${ESRGAN_URL} ${ESRGAN_SHA256}; else ESRGAN_PESO=${ESRGAN_FAST_FILE}; peso "$ESRGAN_PESO" ${ESRGAN_FAST_URL} ${ESRGAN_FAST_SHA256}; fi; }`,
  ];
}

/** Escribe un programa de Python (en cada ejecución: así una versión nueva de la app también lo actualiza). */
const pyFile = (path: string, code: string): string[] => [`cat > "${path}" <<'PYEOF'`, ...code.replace(/\n$/, '').split('\n'), 'PYEOF'];

function installLines(tool: FotoTool): string[] {
  if (tool === 'todo') {
    return [
      'sincuda iopaint "$BASE/iopaint/.listo"',
      'if [ ! -f "$BASE/iopaint/.listo" ]; then echo "@@instalando IOPaint"; entorno iopaint; utorch iopaint; upip iopaint iopaint==' + IOPAINT_VERSION + ' "pydantic<2.11"; singui iopaint; "$BASE/iopaint/bin/python" -c "import iopaint.api" || { echo "IOPaint no arranca: dependencias incompatibles (ver arriba)" >&2; exit 1; }; touch "$BASE/iopaint/.listo"; fi',
      'singui iopaint',
      // `iopaint start` baja LaMa (≈ 200 MB) antes de escuchar: se baja aquí, para que la espera de la página no se agote la primera vez.
      `[ -f "${IOPAINT_LAMA}" ] || { echo "@@instalando el modelo LaMa (≈ 200 MB)"; "$BASE/iopaint/bin/iopaint" download --model lama --model-dir "$BASE/modelos"; }`,
    ];
  }
  if (tool === 'marcas') {
    return [
      'sincuda wmr-env "$BASE/wmr/.listo"',
      'if [ ! -f "$BASE/wmr/.listo" ]; then echo "@@instalando WatermarkRemover-AI"',
      `  clonar ${WMR_REPO} "$BASE/wmr" ${WMR_COMMIT}`,
      '  entorno wmr-env; utorch wmr-env; upip wmr-env -r "$BASE/wmr/requirements-core.txt"; singui wmr-env; touch "$BASE/wmr/.listo"; fi',
      ...pyFile('$BASE/enderezar.py', ENDEREZAR_SCRIPT),
    ];
  }
  if (tool === 'ampliar') {
    return [
      'sincuda ampliar-env "$BASE/ampliar/.listo"',
      'if [ ! -f "$BASE/ampliar/.listo" ]; then echo "@@instalando Real-ESRGAN"',
      '  entorno ampliar-env; utorch ampliar-env; upip ampliar-env spandrel==' + SPANDREL_VERSION + ' pillow numpy',
      '  mkdir -p "$BASE/ampliar"; touch "$BASE/ampliar/.listo"; fi',
      'esrgan',
      ...pyFile('$BASE/ampliar/ampliar.py', ESRGAN_SCRIPT),
    ];
  }
  if (tool === 'mejorar') return mejorarInstall(SPANDREL_VERSION);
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
            // Las fotos se enderezan antes (WatermarkRemover-AI no lee el EXIF y las de cámara saldrían giradas).
            `"$BASE/wmr-env/bin/python" "$BASE/enderezar.py" ${q(o.entrada)} "$BASE/marcas-entrada"`,
            `cd "$BASE/wmr" && exec "$BASE/wmr-env/bin/python" remwm.py "$BASE/marcas-entrada" ${q(o.salida)} --overwrite --max-bbox-percent=${Math.max(1, Math.min(100, Math.round(o.maxBbox ?? 15)))} --detection-prompt=${MARCA_BUSCA.find((m) => m.id === o.detect)?.id ?? 'watermark'}`,
          ]
        : tool === 'mejorar'
          ? [`mkdir -p ${q(o.entrada)} ${q(o.salida)}`, `echo "@@procesando ${o.entrada}"`, mejorarExec(q(o.entrada), q(o.salida), pasosArg(o.pasos) || "''")]
          : tool === 'ampliar'
          ? [`mkdir -p ${q(o.entrada)} ${q(o.salida)}`, `echo "@@procesando ${o.entrada}"`, `exec "$BASE/ampliar-env/bin/python" "$BASE/ampliar/ampliar.py" ${q(o.entrada)} ${q(o.salida)} "$BASE/modelos/$ESRGAN_PESO"`]
          : [`echo "@@listo ${toolUrl('orientacion')}"`, `cd "$BASE/ext" && exec npx next start -H 127.0.0.1 -p ${EXTENDER_PORT}`];
  return [...prelude(o), ...installLines(tool), ...run].join('\n');
}

export type FotoEvent =
  | { kind: 'warning'; text: string }
  | { kind: 'installing'; what: string }
  | { kind: 'device'; device: string }
  | { kind: 'ready'; url: string }
  | { kind: 'working'; folder: string }
  | { kind: 'installed' }
  | { kind: 'progress'; pct: number; photo?: number; of?: number; step?: string };

const STEP_LABEL: Record<string, string> = { ampliar: 'ampliando', luz: 'luz y color', ruido: 'quitando ruido', caras: 'caras', nitidez: 'nitidez' };

/** El avance en palabras: «Foto 2 de 3 · quitando ruido 40 %». */
export function progressText(ev: { pct: number; photo?: number; of?: number; step?: string }): string {
  const step = ev.step ? `${STEP_LABEL[ev.step] ?? ev.step} ` : '';
  const photo = ev.photo && ev.of ? `Foto ${ev.photo} de ${ev.of} · ` : '';
  return `${photo}${step}${ev.pct} %`.replace(/^./, (c) => c.toUpperCase());
}

/** Interpreta las marcas `@@…` que imprimen los scripts. */
export function fotoLine(line: string): FotoEvent | null {
  const text = line.trim();
  if (text.startsWith('@@instalando ')) return { kind: 'installing', what: text.slice(13) };
  if (text.startsWith('@@equipo ')) return { kind: 'device', device: text.slice(9) };
  if (text.startsWith('@@listo ')) return { kind: 'ready', url: text.slice(8) };
  if (text.startsWith('@@procesando ')) return { kind: 'working', folder: text.slice(13) };
  if (text.startsWith('@@aviso ')) return { kind: 'warning', text: text.slice(8) };
  if (text === '@@instalado') return { kind: 'installed' };
  const p = /^@@progreso (\d+) (\d+) (\w+) (\d+)$/.exec(text);
  if (p) return { kind: 'progress', photo: Number(p[1]), of: Number(p[2]), step: p[3], pct: Math.min(100, Number(p[4])) };
  // WatermarkRemover-AI: «input_path:…, output_path:…, overall_progress:40%».
  const w = /overall_progress:(\d+)%/.exec(text);
  if (w) return { kind: 'progress', pct: Math.min(100, Number(w[1])) };
  return null;
}

/** El mensaje de error para la persona: lo de stderr (traceback, git…) y, si no hay, las últimas líneas útiles de la salida. */
export function errorLines(stderr: string | undefined, tail: string[]): string {
  const clean = (text: string) => text.split('\n').map((l) => l.replace(/\u001b\[[0-9;]*m/g, '').trimEnd()).filter((l) => l.trim() && !l.startsWith('@@'));
  const err = clean(stderr ?? '');
  const lines = err.length ? err : clean(tail.join('\n'));
  return lines.slice(-8).join('\n');
}

/**
 * Cómo queda la pantalla cuando termina una herramienta y qué dice el aviso «terminó» (sin nombres de fotos: el aviso nunca lleva
 * textos de la persona). `fotos`: cuántas dejó en la carpeta de la app, o null si procesó la carpeta del teléfono.
 */
export function fotoEnd(e: { exit?: number; why: string; serves: boolean; salida: string; fotos: number | null }): {
  status: string;
  error: string;
  info: { failed?: boolean; text?: string; skip?: boolean };
} {
  if (e.exit && e.exit !== 130) return { status: '', error: `${e.why || 'Sin detalle.'}\n(código ${e.exit})`, info: { failed: true, text: `Código ${e.exit}.` } };
  if (e.exit === 130 || e.serves) return { status: '', error: '', info: { skip: true } };
  if (e.fotos === null) return { status: `Listo. Revisa ${e.salida}`, error: '', info: {} };
  if (!e.fotos) return { status: 'Terminó sin fotos nuevas (mira los avisos).', error: '', info: { text: 'Sin fotos nuevas: mira los avisos.' } };
  const s = e.fotos === 1 ? '' : 's';
  return { status: `Listo: ${e.fotos} foto${s}. Tócala para verla, guardarla en la galería o compartirla.`, error: '', info: { text: `${e.fotos} foto${s} lista${s}.` } };
}
