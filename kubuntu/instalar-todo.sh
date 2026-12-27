#!/bin/bash
# «Instalar todo» en tu Linux (Debian/Ubuntu/Kubuntu, con o sin GPU NVIDIA): lo mismo que la pantalla del teléfono, por lotes.
# Uso: bash kubuntu/instalar-todo.sh minimo|basico|vision|intermedio|completo
#   Cada lote incluye los anteriores. Lo ya instalado se salta; si un paso falla, sigue con el resto y lo cuenta al final.
#   Los modelos de chat, voces y dictado son del teléfono: en el PC el motor es «Mi PC» (kubuntu/motor.sh).
set -u
LOTE=${1:?Uso: bash kubuntu/instalar-todo.sh minimo|basico|vision|intermedio|completo}
case "$LOTE" in minimo) R=0;; basico) R=1;; vision) R=2;; intermedio) R=3;; completo) R=4;; *) echo "Lote desconocido: $LOTE"; exit 1;; esac
HERE=$(cd "$(dirname "$0")" && pwd)
MARK="$HOME/.pyrohorns-instalado"
mkdir -p "$MARK"
GRAPHIFY_VERSION=0.9.131
CODEX_VERSION=0.175.0
CODEX_SHA256=9ed2110b4f0a2792faa7ee5a6bec2c56c14204470affbdef0f03c4c184299c42
OPENCODE_VERSION=2.4.6
OPENCODE_SHA256=fea03236fe825c9fcdebe879dc227d88031580656769fb38742ccdd7cce90fa9
AGY_VERSION=1.5.27
AGY_SHA256=7265b9b1ce68fce4e5b29e12bcfbb2c67a04c675d5b1f7698ed6d693e93422d2
SYNCTHING_VERSION=v2.2.0
SYNCTHING_SHA256=7482a95771c7ac7adf1b59dd1c471ca11ab54387c35557a209d09a7b363dcda4
COPYPARTY_VERSION=1.20.29
GHUNT_VERSION=2.3.4
GALLERY_DL_VERSION=1.32.22
GEO_SLEUTH_COMMIT=4f62919e0df45241148ccdd681bf51521a644534
FRIGATE_IMAGE=ghcr.io/blakeblackshear/frigate:0.18.4
FALLOS=()

apt_() { sudo apt-get update -qq && sudo apt-get install -y --no-install-recommends "$@"; }
fetch() { # url sha256 destino
  curl -fL --retry 8 -C - -o "$3" "$1" && echo "$2  $3" | sha256sum -c -
}
bin_tgz() { # nombre url sha256 binario-dentro
  local d; d=$(mktemp -d); fetch "$2" "$3" "$d/p.tgz" && tar -xzf "$d/p.tgz" -C "$d" && sudo install -m 0755 "$(find "$d" -type f -name "$4" | head -1)" "/usr/local/bin/$1"; local r=$?; rm -rf "$d"; return $r
}
pipx_() { command -v pipx >/dev/null 2>&1 || apt_ pipx; pipx install "$1"; }

s_apt-base()  { apt_ git python3 python3-venv python3-pip pipx curl ca-certificates openssh-client tmux nano; }
s_claude()    {
  command -v claude >/dev/null 2>&1 && return 0
  apt_ curl gnupg ca-certificates && sudo install -d -m 0755 /etc/apt/keyrings &&
  sudo curl -fsSL https://downloads.claude.ai/keys/claude-code.asc -o /etc/apt/keyrings/claude-code.asc &&
  gpg --show-keys --with-colons /etc/apt/keyrings/claude-code.asc | grep -q ':31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE:' &&
  echo "deb [signed-by=/etc/apt/keyrings/claude-code.asc] https://downloads.claude.ai/claude-code/apt/stable stable main" | sudo tee /etc/apt/sources.list.d/claude-code.list >/dev/null &&
  apt_ claude-code
}
s_codex()     { command -v codex >/dev/null 2>&1 || bin_tgz codex "https://github.com/openai/codex/releases/download/rust-v$CODEX_VERSION/codex-x86_64-unknown-linux-musl.tar.gz" "$CODEX_SHA256" codex-x86_64-unknown-linux-musl; }
s_opencode()  { command -v opencode >/dev/null 2>&1 || bin_tgz opencode "https://github.com/anomalyco/opencode/releases/download/v$OPENCODE_VERSION/opencode-linux-x64.tar.gz" "$OPENCODE_SHA256" opencode; }
s_agy()       { command -v agy >/dev/null 2>&1 || bin_tgz agy "https://github.com/google-antigravity/antigravity-cli/releases/download/$AGY_VERSION/agy_cli_linux_x64.tar.gz" "$AGY_SHA256" antigravity; }
s_graphify()  { command -v graphify >/dev/null 2>&1 || pipx_ "graphifyy==$GRAPHIFY_VERSION"; }
s_ffmpeg()    { apt_ ffmpeg; }
s_seg-basicas() { apt_ nmap ncat bind9-dnsutils whois traceroute socat lynis chkrootkit rkhunter clamav; }
s_geo-sleuth() {
  local d="$MARK/geo-sleuth-src"; rm -rf "$d"
  git clone https://github.com/Oldcircle/geo-sleuth "$d" && git -C "$d" checkout -q "$GEO_SLEUTH_COMMIT" &&
  for t in "$HOME/.claude/skills" "$HOME/.agents/skills"; do mkdir -p "$t" && rm -rf "$t/geo-sleuth" && cp -r "$d/skills/geo-sleuth" "$t/geo-sleuth"; done
}
s_fotos-marcas()      { bash "$HERE/fotos-pro.sh" instalar marcas; }
s_fotos-todo()        { bash "$HERE/fotos-pro.sh" instalar todo; }
s_fotos-orientacion() { bash "$HERE/fotos-pro.sh" instalar orientacion; }
s_fotos-ampliar()     { bash "$HERE/fotos-pro.sh" instalar ampliar; }
s_fotos-mejorar()     { bash "$HERE/fotos-pro.sh" instalar mejorar; }
s_syncthing() { command -v syncthing >/dev/null 2>&1 || bin_tgz syncthing "https://github.com/syncthing/syncthing/releases/download/$SYNCTHING_VERSION/syncthing-linux-amd64-$SYNCTHING_VERSION.tar.gz" "$SYNCTHING_SHA256" syncthing; }
s_copyparty() { command -v copyparty >/dev/null 2>&1 || pipx_ "copyparty==$COPYPARTY_VERSION"; }
s_gallery-dl() { command -v gallery-dl >/dev/null 2>&1 || pipx_ "gallery-dl==$GALLERY_DL_VERSION"; }
s_ghunt()     { command -v ghunt >/dev/null 2>&1 || pipx_ "ghunt==$GHUNT_VERSION"; }
s_frigate()   {
  apt_ podman && mkdir -p "$HOME/frigate/config" "$HOME/frigate/media" &&
  printf 'services:\n  frigate:\n    image: %s\n    volumes:\n      - ./config:/config\n      - ./media:/media/frigate\n    ports:\n      - "127.0.0.1:8971:8971"\n' "$FRIGATE_IMAGE" > "$HOME/frigate/compose.yml"
}

# id:rango del lote en el que entra (0 mínimo … 4 completo)
PASOS=(claude:0 codex:0 opencode:0 agy:0 apt-base:1 ffmpeg:1 graphify:1 seg-basicas:3 geo-sleuth:3 gallery-dl:3 fotos-marcas:3 fotos-todo:4 fotos-orientacion:4 fotos-ampliar:4 fotos-mejorar:4 syncthing:4 copyparty:4 ghunt:4 frigate:4)
# apt-base antes que lo que necesita git/pipx
ORDEN=(apt-base claude codex opencode agy ffmpeg graphify seg-basicas geo-sleuth gallery-dl fotos-marcas fotos-todo fotos-orientacion fotos-ampliar fotos-mejorar syncthing copyparty ghunt frigate)
rango() { for p in "${PASOS[@]}"; do [ "${p%%:*}" = "$1" ] && echo "${p##*:}"; done; }

for id in "${ORDEN[@]}"; do
  [ "$(rango "$id")" -le "$R" ] || continue
  if [ -f "$MARK/$id" ]; then echo "✓ $id (ya estaba)"; continue; fi
  echo "→ $id"
  if "s_$id"; then touch "$MARK/$id"; echo "✓ $id"; else FALLOS+=("$id"); echo "✕ $id"; fi
done
if [ ${#FALLOS[@]} -gt 0 ]; then echo; echo "Fallaron: ${FALLOS[*]}. Vuelve a ejecutar el mismo comando para reintentar."; exit 1; fi
echo; echo "Listo: lote $LOTE."
