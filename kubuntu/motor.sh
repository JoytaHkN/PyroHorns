#!/bin/sh
# El motor de «Mi PC»: compila llama.cpp una vez y deja llama-server como servicio de tu usuario, solo en 127.0.0.1.
# Uso: sh kubuntu/motor.sh /ruta/al/modelo.gguf
set -eu
MODEL=${1:?Uso: sh kubuntu/motor.sh /ruta/al/modelo.gguf}
MODEL=$(realpath "$MODEL")
[ -f "$MODEL" ] || { echo "No existe: $MODEL"; exit 1; }
BASE="$HOME/.local/share/pyrohorns"
SRC="$BASE/llama.cpp"
BIN="$SRC/build/bin/llama-server"

if [ ! -x "$BIN" ]; then
  echo "Instalando lo necesario para compilar (pide tu contraseña de sudo)…"
  sudo apt-get update
  sudo apt-get install -y git cmake g++ libcurl4-openssl-dev
  FLAGS=""
  if lspci | grep -qi nvidia && command -v nvcc >/dev/null; then
    FLAGS="-DGGML_CUDA=ON"
  elif sudo apt-get install -y libvulkan-dev glslc; then
    FLAGS="-DGGML_VULKAN=ON"
  fi
  mkdir -p "$BASE"
  [ -d "$SRC" ] || git clone --depth 1 https://github.com/ggml-org/llama.cpp "$SRC"
  cmake -S "$SRC" -B "$SRC/build" -DCMAKE_BUILD_TYPE=Release $FLAGS
  cmake --build "$SRC/build" --target llama-server -j "$(nproc)"
fi

mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/pyrohorns-motor.service" <<SERVICE
[Unit]
Description=Motor de PyroHorns (Mi PC)

[Service]
ExecStart="$BIN" -m "$MODEL" --host 127.0.0.1 --port 8808 -c 16384 -ngl 999 --jinja
Restart=on-failure

[Install]
WantedBy=default.target
SERVICE
systemctl --user daemon-reload
systemctl --user enable pyrohorns-motor.service
systemctl --user restart pyrohorns-motor.service
echo "Motor en marcha en 127.0.0.1:8808 (puede tardar en cargar). Estado: systemctl --user status pyrohorns-motor"
