#!/bin/bash
# «Fotos pro» en tu Linux (con o sin GPU NVIDIA): lo mismo que la pantalla del teléfono, con las mismas versiones fijadas.
# Uso: bash kubuntu/fotos-pro.sh todo|marcas|orientacion [carpeta-entrada] [carpeta-salida]
#   todo         IOPaint: abre http://127.0.0.1:8081/ (editor con pincel, LaMa)
#   marcas       WatermarkRemover-AI: quita las marcas de todas las fotos de la carpeta de entrada
#   orientacion  Image Extender: abre http://127.0.0.1:3081/ (necesita tu llave de OpenRouter; las fotos van a Gemini)
set -e
TOOL=${1:?Uso: bash kubuntu/fotos-pro.sh todo|marcas|orientacion [entrada] [salida]}
ENTRADA=${2:-$HOME/FotosPro/entrada}
SALIDA=${3:-$HOME/FotosPro/salida}
BASE="$HOME/.local/share/pyrohorns/fotos-pro"
IOPAINT_VERSION=1.6.0
WMR_COMMIT=127108a5bff1b880ad34ba26ac8b60710b69bb3b
EXT_COMMIT=4a8d674cf887b9ab53733cc88f29c5a123f5cbe7
mkdir -p "$BASE" "$ENTRADA" "$SALIDA"
need() { command -v "$1" >/dev/null 2>&1 || { echo "Instalando $1 (pide tu contraseña de sudo)…"; sudo apt-get update -qq && sudo apt-get install -y --no-install-recommends "${@:2}"; }; }
need git git ca-certificates
need python3 python3 python3-venv python3-pip
if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi >/dev/null 2>&1; then DEV=cuda; TORCH="torch torchvision"
else DEV=cpu; TORCH="torch torchvision --index-url https://download.pytorch.org/whl/cpu"; fi
echo "Equipo: $DEV"
uvenv() { [ -x "$BASE/uv/bin/uv" ] || { python3 -m venv "$BASE/uv" && "$BASE/uv/bin/pip" install -q uv; }; [ -x "$BASE/$1/bin/python" ] || "$BASE/uv/bin/uv" venv --python 3.11 "$BASE/$1"; }
upip() { "$BASE/uv/bin/uv" pip install --python "$BASE/$1/bin/python" "${@:2}"; }
case "$TOOL" in
  todo)
    [ -x "$BASE/iopaint/bin/iopaint" ] || { uvenv iopaint; upip iopaint $TORCH; upip iopaint "iopaint==$IOPAINT_VERSION"; }
    echo "Abre http://127.0.0.1:8081/"
    exec "$BASE/iopaint/bin/iopaint" start --model lama --device "$DEV" --host 127.0.0.1 --port 8081 --model-dir "$BASE/modelos" --output-dir "$SALIDA" ;;
  marcas)
    if [ ! -f "$BASE/wmr/.listo" ]; then
      [ -d "$BASE/wmr/.git" ] || git clone https://github.com/D-Ogi/WatermarkRemover-AI "$BASE/wmr"
      git -C "$BASE/wmr" checkout -q "$WMR_COMMIT"
      uvenv wmr-env; upip wmr-env $TORCH; upip wmr-env -r "$BASE/wmr/requirements-core.txt"; touch "$BASE/wmr/.listo"
    fi
    cd "$BASE/wmr" && exec "$BASE/wmr-env/bin/python" remwm.py "$ENTRADA" "$SALIDA" --overwrite --max-bbox-percent=15 ;;
  orientacion)
    need npm nodejs npm
    if [ ! -f "$BASE/ext/.listo" ]; then
      [ -d "$BASE/ext/.git" ] || git clone https://github.com/boona13/image-extender "$BASE/ext"
      git -C "$BASE/ext" checkout -q "$EXT_COMMIT"
      (cd "$BASE/ext" && npm install && npm run build) && touch "$BASE/ext/.listo"
    fi
    echo "Abre http://127.0.0.1:3081/"
    cd "$BASE/ext" && exec npx next start -H 127.0.0.1 -p 3081 ;;
  *) echo "Herramienta desconocida: $TOOL"; exit 1 ;;
esac
