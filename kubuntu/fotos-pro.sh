#!/bin/bash
# «Fotos pro» en tu Linux (con o sin GPU NVIDIA): lo mismo que la pantalla del teléfono, con las mismas versiones fijadas.
# Uso: bash kubuntu/fotos-pro.sh [instalar] todo|marcas|orientacion|ampliar|mejorar [carpeta-entrada] [carpeta-salida]
#   todo         IOPaint: abre http://127.0.0.1:8081/ (editor con pincel, LaMa)
#   marcas       WatermarkRemover-AI: quita las marcas de todas las fotos de la carpeta de entrada
#                (variable BUSCA=watermark|text|logo: qué buscar; si no la borra, prueba BUSCA=text)
#   orientacion  Image Extender: abre http://127.0.0.1:3081/ (necesita tu llave de OpenRouter; las fotos van a Gemini)
#   ampliar      Real-ESRGAN: agranda ×4 todas las fotos de la carpeta de entrada (sin GPU: hasta 2048 px por lado)
#   mejorar      Luz/color, ruido (SCUNet), nitidez (Real-ESRGAN) y caras (GFPGAN) de las fotos de la carpeta de entrada
#                (variable PASOS=luz,ruido,nitidez,caras para elegir cuáles)
#   «instalar» solo prepara la herramienta, sin ejecutarla.
set -e
SOLO_INSTALAR=0
if [ "${1:-}" = instalar ]; then SOLO_INSTALAR=1; shift; fi
TOOL=${1:?Uso: bash kubuntu/fotos-pro.sh [instalar] todo|marcas|orientacion|ampliar|mejorar [entrada] [salida]}
ENTRADA=${2:-$HOME/FotosPro/entrada}
SALIDA=${3:-$HOME/FotosPro/salida}
BASE="$HOME/.local/share/pyrohorns/fotos-pro"
IOPAINT_VERSION=1.6.0
WMR_COMMIT=127108a5bff1b880ad34ba26ac8b60710b69bb3b
EXT_COMMIT=4a8d674cf887b9ab53733cc88f29c5a123f5cbe7
SPANDREL_VERSION=0.4.2
# torch 2.16 quitó torch.jit.load, con el que IOPaint y WatermarkRemover-AI cargan LaMa.
TORCH_SPEC="torch>=2.14,<2.16 torchvision"
ESRGAN_URL=https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth
ESRGAN_SHA256=4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1
# Sin GPU, el Real-ESRGAN compacto (mismo proyecto): mucho más rápido en el procesador.
ESRGAN_FAST_URL=https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth
ESRGAN_FAST_SHA256=8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292
SCUNET_URL=https://github.com/cszn/KAIR/releases/download/v1.0/scunet_color_real_psnr.pth
SCUNET_SHA256=fa78899ba2caec9d235a900e91d96c689da71c42029230c2028b00f09f809c2e
GFPGAN_URL=https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth
GFPGAN_SHA256=e2cd4703ab14f4d01fd1383a8a8b266f9a5833dacee8e6a79d3bf21a1b6be5ad
FACEXLIB_VERSION=0.3.0
mkdir -p "$BASE" "$ENTRADA" "$SALIDA"
need() { command -v "$1" >/dev/null 2>&1 || { echo "Instalando $1 (pide tu contraseña de sudo)…"; sudo apt-get update -qq && sudo apt-get install -y --no-install-recommends "${@:2}"; }; }
need git git ca-certificates
need python3 python3 python3-venv python3-pip
need curl curl ca-certificates
# Clona con reintentos a una carpeta temporal (un clon cortado a medias no deja el proyecto roto).
clonar() { if ! { [ -d "$2/.git" ] && git -C "$2" cat-file -e "$3^{commit}" 2>/dev/null; }; then rm -rf "$2" "$2.tmp"; n=0; until git clone -q "$1" "$2.tmp"; do n=$((n+1)); [ "$n" -ge 3 ] && { echo "No se pudo clonar $1 (revisa la conexión)" >&2; exit 1; }; rm -rf "$2.tmp"; sleep 3; done; mv "$2.tmp" "$2"; fi; git -C "$2" checkout -q "$3"; }
if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi >/dev/null 2>&1; then DEV=cuda; TORCH="$TORCH_SPEC"
else DEV=cpu; TORCH="$TORCH_SPEC --index-url https://download.pytorch.org/whl/cpu"; fi
echo "Equipo: $DEV"
# En un Linux normal uv instala bien (en el Debian del teléfono, bajo PRoot, la app usa pip).
uvenv() { [ -x "$BASE/uv/bin/uv" ] || { python3 -m venv "$BASE/uv" && "$BASE/uv/bin/pip" install -q uv; }; [ -x "$BASE/$1/bin/python" ] || "$BASE/uv/bin/uv" venv --python 3.11 "$BASE/$1"; }
upip() { "$BASE/uv/bin/uv" pip install --python "$BASE/$1/bin/python" "${@:2}"; }
# Pesos de modelos: la descarga se reanuda si se corta y se comprueba con SHA-256.
bajar() { mkdir -p "$BASE/modelos"; [ -f "$BASE/modelos/$1" ] || { curl -fL --retry 8 -C - -o "$BASE/modelos/$1.part" "$2" && mv "$BASE/modelos/$1.part" "$BASE/modelos/$1"; }; echo "$3  $BASE/modelos/$1" | sha256sum -c - || { rm -f "$BASE/modelos/$1"; exit 1; }; }
esrgan() { if [ "$DEV" = cuda ]; then ESRGAN_PESO=RealESRGAN_x4plus.pth; bajar "$ESRGAN_PESO" "$ESRGAN_URL" "$ESRGAN_SHA256"; else ESRGAN_PESO=realesr-general-x4v3.pth; bajar "$ESRGAN_PESO" "$ESRGAN_FAST_URL" "$ESRGAN_FAST_SHA256"; fi; }
case "$TOOL" in
  todo)
    if [ ! -f "$BASE/iopaint/.listo" ]; then uvenv iopaint; upip iopaint $TORCH; upip iopaint "iopaint==$IOPAINT_VERSION" "pydantic<2.11"; "$BASE/iopaint/bin/python" -c "import iopaint.api" || { echo "IOPaint no arranca: dependencias incompatibles (ver arriba)" >&2; exit 1; }; touch "$BASE/iopaint/.listo"; fi
    # LaMa (≈ 200 MB) se baja al instalar, no al abrir la página.
    [ -f "$BASE/modelos/torch/hub/checkpoints/big-lama.pt" ] || "$BASE/iopaint/bin/iopaint" download --model lama --model-dir "$BASE/modelos"
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    echo "Abre http://127.0.0.1:8081/"
    exec "$BASE/iopaint/bin/iopaint" start --model lama --device "$DEV" --host 127.0.0.1 --port 8081 --model-dir "$BASE/modelos" --output-dir "$SALIDA" ;;
  marcas)
    if [ ! -f "$BASE/wmr/.listo" ]; then
      clonar https://github.com/D-Ogi/WatermarkRemover-AI "$BASE/wmr" "$WMR_COMMIT"
      uvenv wmr-env; upip wmr-env $TORCH; upip wmr-env -r "$BASE/wmr/requirements-core.txt"; touch "$BASE/wmr/.listo"
    fi
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    # Las fotos se enderezan antes según su EXIF (WatermarkRemover-AI no lo lee y las de cámara saldrían giradas).
    cat > "$BASE/enderezar.py" <<'PYEOF'
import sys, os, glob, shutil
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
PYEOF
    "$BASE/wmr-env/bin/python" "$BASE/enderezar.py" "$ENTRADA" "$BASE/marcas-entrada"
    cd "$BASE/wmr" && exec "$BASE/wmr-env/bin/python" remwm.py "$BASE/marcas-entrada" "$SALIDA" --overwrite --max-bbox-percent=15 --detection-prompt="${BUSCA:-watermark}" ;;
  orientacion)
    need npm nodejs npm
    if [ ! -f "$BASE/ext/.listo" ]; then
      clonar https://github.com/boona13/image-extender "$BASE/ext" "$EXT_COMMIT"
      (cd "$BASE/ext" && npm install && npm run build) && touch "$BASE/ext/.listo"
    fi
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    echo "Abre http://127.0.0.1:3081/"
    cd "$BASE/ext" && exec npx next start -H 127.0.0.1 -p 3081 ;;
  ampliar)
    if [ ! -f "$BASE/ampliar/.listo" ]; then
      uvenv ampliar-env; upip ampliar-env $TORCH; upip ampliar-env "spandrel==$SPANDREL_VERSION" pillow numpy
      mkdir -p "$BASE/ampliar"; touch "$BASE/ampliar/.listo"
    fi
    esrgan
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    cat > "$BASE/ampliar/ampliar.py" <<'PYEOF'
import sys, os, glob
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
PYEOF
    exec "$BASE/ampliar-env/bin/python" "$BASE/ampliar/ampliar.py" "$ENTRADA" "$SALIDA" "$BASE/modelos/$ESRGAN_PESO" ;;
  mejorar)
    if [ ! -f "$BASE/mejorar/.listo" ]; then
      uvenv mejorar-env; upip mejorar-env $TORCH; upip mejorar-env "spandrel==$SPANDREL_VERSION" pillow numpy
      upip mejorar-env opencv-python-headless "facexlib==$FACEXLIB_VERSION" || echo "Aviso: facexlib no se instaló: sin restaurar caras"
      mkdir -p "$BASE/mejorar"; touch "$BASE/mejorar/.listo"
    fi
    bajar scunet_color_real_psnr.pth "$SCUNET_URL" "$SCUNET_SHA256"
    bajar GFPGANv1.4.pth "$GFPGAN_URL" "$GFPGAN_SHA256"
    esrgan
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    cat > "$BASE/mejorar/mejorar.py" <<'PYEOF'
import sys, os, glob
import numpy as np
from PIL import Image, ImageOps

src, dst, w_scunet, w_esrgan, w_gfpgan, pasos = sys.argv[1:7]
pasos = set(p for p in pasos.split(',') if p)
TILE, PAD = 256, 16
MAX_CPU = 2048
_models = {}
_torch = None
_n, _total = 0, 0


def progreso(etapa, pct):
    print('@@progreso %d %d %s %d' % (_n, _total, etapa, pct), flush=True)


def torch_():
    global _torch
    if _torch is None:
        import torch
        _torch = torch
    return _torch


def device():
    return 'cuda' if torch_().cuda.is_available() else 'cpu'


def model_of(path):
    if path not in _models:
        from spandrel import ModelLoader
        _models[path] = ModelLoader().load_from_file(path).to(device()).eval()
    return _models[path]


def luz(img):
    a = np.asarray(img.convert('RGB'), dtype=np.float32)
    lo = np.percentile(a, 0.5, axis=(0, 1))
    hi = np.percentile(a, 99.5, axis=(0, 1))
    stretched = (a - lo) / np.maximum(hi - lo, 1) * 255
    a = np.clip(a * 0.3 + stretched * 0.7, 0, 255)
    mean = a.reshape(-1, 3).mean(0)
    a = np.clip(a * np.clip(mean.mean() / np.maximum(mean, 1), 0.92, 1.08), 0, 255)
    bright = max(float(a.mean()) / 255, 0.05)
    gamma = min(1.0, max(0.7, float(np.log(0.45) / np.log(bright))))
    a = 255 * (a / 255) ** gamma
    return Image.fromarray(a.round().astype(np.uint8))


def tiled(model, img, etapa, back=False):
    """Pasa la foto por el modelo por teselas. Con back=True, cada tesela vuelve al tamaño original (nitidez sin agrandar)."""
    torch = torch_()
    dev = device()
    scale = int(model.scale)
    x = torch.from_numpy(np.asarray(img.convert('RGB'), dtype=np.float32) / 255).permute(2, 0, 1)[None].to(dev)
    h, w = x.shape[2], x.shape[3]
    k = 1 if back else scale
    out = torch.zeros(1, 3, h * k, w * k, dtype=torch.uint8)
    tiles = [(y, xx) for y in range(0, h, TILE) for xx in range(0, w, TILE)]
    with torch.no_grad():
        for i, (y, xx) in enumerate(tiles):
            y0, x0 = max(y - PAD, 0), max(xx - PAD, 0)
            y1, x1 = min(y + TILE + PAD, h), min(xx + TILE + PAD, w)
            t = model(x[:, :, y0:y1, x0:x1]).clamp(0, 1)
            if back and scale > 1:
                t = torch.nn.functional.interpolate(t, size=(y1 - y0, x1 - x0), mode='area')
            t = (t * 255).round().to(torch.uint8).cpu()
            cy, cx = (y - y0) * k, (xx - x0) * k
            ch, cw = min(TILE, h - y) * k, min(TILE, w - xx) * k
            out[:, :, y * k:y * k + ch, xx * k:xx * k + cw] = t[:, :, cy:cy + ch, cx:cx + cw]
            progreso(etapa, (i + 1) * 100 // len(tiles))
    return Image.fromarray(out[0].permute(1, 2, 0).contiguous().numpy())


_helper = None


def caras(img):
    """Restaura las caras con GFPGAN (facexlib las detecta, alinea y pega de vuelta). Sin caras, la foto queda igual."""
    global _helper
    torch = torch_()
    dev = device()
    from facexlib.utils.face_restoration_helper import FaceRestoreHelper
    if _helper is None:
        _helper = FaceRestoreHelper(1, face_size=512, crop_ratio=(1, 1), det_model='retinaface_resnet50', save_ext='png', use_parse=True, device=dev)
    model = model_of(w_gfpgan)
    bgr = np.asarray(img.convert('RGB'))[:, :, ::-1].copy()
    _helper.clean_all()
    _helper.read_image(bgr)
    if _helper.get_face_landmarks_5(only_center_face=False, eye_dist_threshold=5) == 0:
        return img
    _helper.align_warp_face()
    with torch.no_grad():
        for face in _helper.cropped_faces:
            t = torch.from_numpy(face[:, :, ::-1].copy()).float().div(255).permute(2, 0, 1)[None].to(dev)
            out = model(t).clamp(0, 1)[0].permute(1, 2, 0).cpu().numpy()
            _helper.add_restored_face((out * 255).round().astype(np.uint8)[:, :, ::-1].copy())
    _helper.get_inverse_affine(None)
    res = _helper.paste_faces_to_input_image()
    return Image.fromarray(res[:, :, ::-1].copy())


os.makedirs(dst, exist_ok=True)
photos = [p for p in sorted(glob.glob(os.path.join(src, '*'))) if p.lower().endswith(('.png', '.jpg', '.jpeg', '.webp'))]
_total = len(photos)
for _n, path in enumerate(photos, 1):
    img = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    if pasos & {'ruido', 'nitidez', 'caras'} and device() == 'cpu' and max(img.size) > MAX_CPU:
        k = MAX_CPU / max(img.size)
        print('@@aviso %s se mejoró a %d px por lado (medía %dx%d): sin GPU, más grande tardaría horas.' % (os.path.basename(path), MAX_CPU, img.width, img.height), flush=True)
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    if 'luz' in pasos:
        img = luz(img)
        progreso('luz', 100)
    if 'ruido' in pasos:
        img = tiled(model_of(w_scunet), img, 'ruido')
    if 'caras' in pasos:
        try:
            img = caras(img)
        except Exception as e:
            print('@@aviso No se pudieron restaurar las caras: %s' % e, flush=True)
        progreso('caras', 100)
    if 'nitidez' in pasos:
        img = tiled(model_of(w_esrgan), img, 'nitidez', back=True)
    name = os.path.splitext(os.path.basename(path))[0]
    img.save(os.path.join(dst, '%s_mejorada.png' % name))
    print('hecha', path, flush=True)
PYEOF
    cd "$BASE/mejorar" && exec "$BASE/mejorar-env/bin/python" "$BASE/mejorar/mejorar.py" "$ENTRADA" "$SALIDA" "$BASE/modelos/scunet_color_real_psnr.pth" "$BASE/modelos/$ESRGAN_PESO" "$BASE/modelos/GFPGANv1.4.pth" "${PASOS:-luz,ruido,nitidez,caras}" ;;
  *) echo "Herramienta desconocida: $TOOL"; exit 1 ;;
esac
