#!/bin/bash
# «Fotos pro» en tu Linux (con o sin GPU NVIDIA): lo mismo que la pantalla del teléfono, con las mismas versiones fijadas.
# Uso: bash kubuntu/fotos-pro.sh [instalar] todo|marcas|orientacion|ampliar [carpeta-entrada] [carpeta-salida]
#   todo         IOPaint: abre http://127.0.0.1:8081/ (editor con pincel, LaMa)
#   marcas       WatermarkRemover-AI: quita las marcas de todas las fotos de la carpeta de entrada
#   orientacion  Image Extender: abre http://127.0.0.1:3081/ (necesita tu llave de OpenRouter; las fotos van a Gemini)
#   ampliar      Real-ESRGAN: agranda ×4 todas las fotos de la carpeta de entrada
#   «instalar» solo prepara la herramienta, sin ejecutarla.
set -e
SOLO_INSTALAR=0
if [ "${1:-}" = instalar ]; then SOLO_INSTALAR=1; shift; fi
TOOL=${1:?Uso: bash kubuntu/fotos-pro.sh [instalar] todo|marcas|orientacion|ampliar [entrada] [salida]}
ENTRADA=${2:-$HOME/FotosPro/entrada}
SALIDA=${3:-$HOME/FotosPro/salida}
BASE="$HOME/.local/share/pyrohorns/fotos-pro"
IOPAINT_VERSION=1.6.0
WMR_COMMIT=127108a5bff1b880ad34ba26ac8b60710b69bb3b
EXT_COMMIT=4a8d674cf887b9ab53733cc88f29c5a123f5cbe7
SPANDREL_VERSION=0.4.2
ESRGAN_URL=https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth
ESRGAN_SHA256=4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1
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
  *) echo "Herramienta desconocida: $TOOL"; exit 1 ;;
esac
