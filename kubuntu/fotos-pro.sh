#!/bin/bash
# «Fotos pro» en tu Linux (con o sin GPU NVIDIA): lo mismo que la pantalla del teléfono, con las mismas versiones fijadas.
# Uso: bash kubuntu/fotos-pro.sh [instalar] todo|marcas|orientacion|ampliar|mejorar [carpeta-entrada] [carpeta-salida]
#   todo         IOPaint: abre http://127.0.0.1:8081/ (editor con pincel, LaMa)
#   marcas       WatermarkRemover-AI: quita las marcas de todas las fotos de la carpeta de entrada
#   orientacion  Image Extender: abre http://127.0.0.1:3081/ (necesita tu llave de OpenRouter; las fotos van a Gemini)
#   ampliar      Real-ESRGAN: agranda ×4 todas las fotos de la carpeta de entrada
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
ESRGAN_URL=https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth
ESRGAN_SHA256=4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1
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
if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi >/dev/null 2>&1; then DEV=cuda; TORCH="torch torchvision"
else DEV=cpu; TORCH="torch torchvision --index-url https://download.pytorch.org/whl/cpu"; fi
echo "Equipo: $DEV"
uvenv() { [ -x "$BASE/uv/bin/uv" ] || { python3 -m venv "$BASE/uv" && "$BASE/uv/bin/pip" install -q uv; }; [ -x "$BASE/$1/bin/python" ] || "$BASE/uv/bin/uv" venv --python 3.11 "$BASE/$1"; }
upip() { "$BASE/uv/bin/uv" pip install --python "$BASE/$1/bin/python" "${@:2}"; }
case "$TOOL" in
  todo)
    if [ ! -f "$BASE/iopaint/.listo" ]; then uvenv iopaint; upip iopaint $TORCH; upip iopaint "iopaint==$IOPAINT_VERSION" "pydantic<2.11"; "$BASE/iopaint/bin/python" -c "import iopaint.api" || { echo "IOPaint no arranca: dependencias incompatibles (ver arriba)" >&2; exit 1; }; touch "$BASE/iopaint/.listo"; fi
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    echo "Abre http://127.0.0.1:8081/"
    exec "$BASE/iopaint/bin/iopaint" start --model lama --device "$DEV" --host 127.0.0.1 --port 8081 --model-dir "$BASE/modelos" --output-dir "$SALIDA" ;;
  marcas)
    if [ ! -f "$BASE/wmr/.listo" ]; then
      clonar https://github.com/D-Ogi/WatermarkRemover-AI "$BASE/wmr" "$WMR_COMMIT"
      uvenv wmr-env; upip wmr-env $TORCH; upip wmr-env -r "$BASE/wmr/requirements-core.txt"; touch "$BASE/wmr/.listo"
    fi
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    cd "$BASE/wmr" && exec "$BASE/wmr-env/bin/python" remwm.py "$ENTRADA" "$SALIDA" --overwrite --max-bbox-percent=15 ;;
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
      mkdir -p "$BASE/ampliar" "$BASE/modelos"
      [ -f "$BASE/modelos/RealESRGAN_x4plus.pth" ] || curl -fL --retry 8 -C - -o "$BASE/modelos/RealESRGAN_x4plus.pth" "$ESRGAN_URL"
      echo "$ESRGAN_SHA256  $BASE/modelos/RealESRGAN_x4plus.pth" | sha256sum -c - || { rm -f "$BASE/modelos/RealESRGAN_x4plus.pth"; exit 1; }
      cat > "$BASE/ampliar/ampliar.py" <<'PYEOF'
import sys, os, glob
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
PYEOF
      touch "$BASE/ampliar/.listo"
    fi
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    exec "$BASE/ampliar-env/bin/python" "$BASE/ampliar/ampliar.py" "$ENTRADA" "$SALIDA" "$BASE/modelos/RealESRGAN_x4plus.pth" ;;
  mejorar)
    if [ ! -f "$BASE/mejorar/.listo" ]; then
      uvenv mejorar-env; upip mejorar-env $TORCH; upip mejorar-env "spandrel==$SPANDREL_VERSION" pillow numpy
      upip mejorar-env opencv-python-headless "facexlib==$FACEXLIB_VERSION" || echo "Aviso: facexlib no se instaló: sin restaurar caras"
      mkdir -p "$BASE/mejorar" "$BASE/modelos"
      bajar() { [ -f "$BASE/modelos/$1" ] || curl -fL --retry 8 -C - -o "$BASE/modelos/$1" "$2"; echo "$3  $BASE/modelos/$1" | sha256sum -c - || { rm -f "$BASE/modelos/$1"; exit 1; }; }
      bajar scunet_color_real_psnr.pth "$SCUNET_URL" "$SCUNET_SHA256"
      bajar RealESRGAN_x4plus.pth "$ESRGAN_URL" "$ESRGAN_SHA256"
      bajar GFPGANv1.4.pth "$GFPGAN_URL" "$GFPGAN_SHA256"
      cat > "$BASE/mejorar/mejorar.py" <<'PYEOF'
import sys, os, glob
import numpy as np
from PIL import Image

src, dst, w_scunet, w_esrgan, w_gfpgan, pasos = sys.argv[1:7]
pasos = set(p for p in pasos.split(',') if p)
TILE, PAD = 256, 16
_models = {}
_torch = None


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


def tiled(model, img, back=False):
    """Pasa la foto por el modelo por teselas. Con back=True, cada tesela vuelve al tamaño original (nitidez sin agrandar)."""
    torch = torch_()
    dev = device()
    scale = int(model.scale)
    x = torch.from_numpy(np.asarray(img.convert('RGB'), dtype=np.float32) / 255).permute(2, 0, 1)[None].to(dev)
    h, w = x.shape[2], x.shape[3]
    k = 1 if back else scale
    out = torch.zeros(1, 3, h * k, w * k)
    with torch.no_grad():
        for y in range(0, h, TILE):
            for xx in range(0, w, TILE):
                y0, x0 = max(y - PAD, 0), max(xx - PAD, 0)
                y1, x1 = min(y + TILE + PAD, h), min(xx + TILE + PAD, w)
                t = model(x[:, :, y0:y1, x0:x1]).clamp(0, 1)
                if back and scale > 1:
                    t = torch.nn.functional.interpolate(t, size=(y1 - y0, x1 - x0), mode='area')
                t = t.cpu()
                cy, cx = (y - y0) * k, (xx - x0) * k
                ch, cw = min(TILE, h - y) * k, min(TILE, w - xx) * k
                out[:, :, y * k:y * k + ch, xx * k:xx * k + cw] = t[:, :, cy:cy + ch, cx:cx + cw]
    arr = (out[0].permute(1, 2, 0).numpy() * 255).round().astype(np.uint8)
    return Image.fromarray(arr)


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
for path in sorted(glob.glob(os.path.join(src, '*'))):
    if not path.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
        continue
    img = Image.open(path).convert('RGB')
    if 'luz' in pasos:
        img = luz(img)
    if 'ruido' in pasos:
        img = tiled(model_of(w_scunet), img)
    if 'caras' in pasos:
        try:
            img = caras(img)
        except Exception as e:
            print('@@aviso No se pudieron restaurar las caras: %s' % e, flush=True)
    if 'nitidez' in pasos:
        img = tiled(model_of(w_esrgan), img, back=True)
    name = os.path.splitext(os.path.basename(path))[0]
    img.save(os.path.join(dst, '%s_mejorada.png' % name))
    print('hecha', path, flush=True)
PYEOF
      touch "$BASE/mejorar/.listo"
    fi
    [ "$SOLO_INSTALAR" = 1 ] && exit 0
    cd "$BASE/mejorar" && exec "$BASE/mejorar-env/bin/python" "$BASE/mejorar/mejorar.py" "$ENTRADA" "$SALIDA" "$BASE/modelos/scunet_color_real_psnr.pth" "$BASE/modelos/RealESRGAN_x4plus.pth" "$BASE/modelos/GFPGANv1.4.pth" "${PASOS:-luz,ruido,nitidez,caras}" ;;
  *) echo "Herramienta desconocida: $TOOL"; exit 1 ;;
esac
