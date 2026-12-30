#!/bin/sh
# Instala o actualiza PyroHorns en el PC con la última compilación correcta del escritorio:
# - Debian, Ubuntu, Kubuntu, Mint, Pop!_OS (apt): el paquete .deb.
# - CachyOS, Arch, Manjaro, EndeavourOS, Fedora, openSUSE y demás: el AppImage, en ~/.local/share/pyrohorns (sin sudo).
# Al final instala y enciende Tailscale si falta (para usar el PC desde el teléfono en cualquier red).
# Necesita la sesión de GitHub CLI iniciada (gh auth login). Uso: sh kubuntu/instalar-app.sh
set -e
REPO=JoytaHkN/PyroHorns

# Qué familia de Linux es (por /etc/os-release).
ID=""; ID_LIKE=""
[ -r /etc/os-release ] && . /etc/os-release
familia() {
  for x in $ID $ID_LIKE; do
    case "$x" in
      debian|ubuntu) echo apt; return ;;
      arch|cachyos|manjaro|endeavouros) echo pacman; return ;;
      fedora|rhel|centos) echo dnf; return ;;
      opensuse|opensuse-tumbleweed|opensuse-leap|suse|sles) echo zypper; return ;;
    esac
  done
  echo otra
}
FAM=$(familia)
echo "Sistema: ${PRETTY_NAME:-desconocido} (familia: $FAM)"

# Instalar gh si no está disponible.
if ! command -v gh >/dev/null 2>&1; then
  echo "Instalando GitHub CLI…"
  case "$FAM" in
    apt) sudo apt-get install -y gh ;;
    pacman) sudo pacman -S --needed --noconfirm github-cli ;;
    dnf) sudo dnf install -y gh ;;
    zypper) sudo zypper --non-interactive install gh ;;
    *) echo "ERROR: instala GitHub CLI (gh) con el gestor de paquetes de tu sistema y vuelve a ejecutar este script."; exit 1 ;;
  esac
fi

# Comprobar que hay sesión activa antes de continuar.
if ! gh auth status >/dev/null 2>&1; then
  echo ""
  echo "ERROR: No hay sesión de GitHub activa."
  echo "Ejecuta primero:  gh auth login"
  echo "Cuando termine, vuelve a ejecutar este mismo script."
  exit 1
fi

echo "Buscando la última compilación correcta…"
run=$(gh run list --repo "$REPO" --workflow "Escritorio" --status success --limit 1 --json databaseId -q '.[0].databaseId' 2>/dev/null || true)

if [ -z "$run" ]; then
  echo ""
  echo "ERROR: Todavía no hay ninguna compilación correcta del escritorio en GitHub Actions."
  echo "Puede que el primer paquete esté en camino. Vuelve a intentarlo en unos minutos."
  exit 1
fi

# Tailscale: la red privada para usar el PC desde el teléfono en cualquier red (sin abrir puertos). Se instala si falta y,
# si aún no tiene sesión, se enciende: muestra un enlace para entrar con tu cuenta. Si algo falla, la app ya quedó instalada.
tailscale_listo() {
  echo ""
  if ! command -v tailscale >/dev/null 2>&1; then
    echo "Instalando Tailscale…"
    case "$FAM" in
      pacman) sudo pacman -S --needed --noconfirm tailscale ;;
      *) curl -fsSL https://tailscale.com/install.sh | sh ;;
    esac || { echo "  No se pudo instalar Tailscale: hazlo con el paso 1-C de Mi PC."; return 0; }
  fi
  sudo systemctl enable --now tailscaled >/dev/null 2>&1 || true
  if tailscale status >/dev/null 2>&1; then
    echo "✓ Tailscale ya está encendido ($(tailscale ip -4 2>/dev/null | head -1))."
  else
    echo "Encendiendo Tailscale: abre el enlace que aparece para entrar con tu cuenta (la misma del celular)."
    sudo tailscale up || echo "  Tailscale quedó instalado; enciéndelo después con: sudo tailscale up"
  fi
}

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
chmod 755 "$TMP"

if [ "$FAM" = apt ]; then
  echo "Compilación encontrada: $run. Descargando el paquete .deb…"
  gh run download "$run" --repo "$REPO" --pattern 'pyrohorns-deb-*' --dir "$TMP/paquete"
  chmod -R a+rX "$TMP/paquete"
  DEB=$(find "$TMP/paquete" -name '*.deb' | head -1)
  if [ -z "$DEB" ]; then
    echo ""
    echo "ERROR: La compilación no tiene un archivo .deb. Puede ser una compilación sin paquete de escritorio."
    exit 1
  fi
  echo "Instalando: $(basename "$DEB")…"
  sudo apt-get install -y "$DEB"
  echo ""
  echo "✓ PyroHorns instalada o actualizada correctamente."
  echo "  Ábrela desde el menú de aplicaciones o escribe: pyrohorns"
  tailscale_listo
  exit 0
fi

echo "Compilación encontrada: $run. Descargando el AppImage…"
if ! gh run download "$run" --repo "$REPO" --pattern 'pyrohorns-appimage-*' --dir "$TMP/paquete"; then
  echo ""
  echo "ERROR: Esa compilación todavía no trae el AppImage (llegó con la versión del 30/12/2026). Vuelve a intentarlo cuando termine la siguiente."
  exit 1
fi
IMG=$(find "$TMP/paquete" -name '*.AppImage' | head -1)
if [ -z "$IMG" ]; then
  echo ""
  echo "ERROR: La compilación no tiene un AppImage."
  exit 1
fi

# Se desempaqueta en tu carpeta: no hace falta FUSE ni sudo.
DEST="$HOME/.local/share/pyrohorns"
BIN="$HOME/.local/bin"
APPS="$HOME/.local/share/applications"
echo "Instalando: $(basename "$IMG") en $DEST…"
chmod +x "$IMG"
(cd "$TMP" && "$IMG" --appimage-extract >/dev/null)
rm -rf "$DEST.nuevo"
mv "$TMP/squashfs-root" "$DEST.nuevo"
rm -rf "$DEST"
mv "$DEST.nuevo" "$DEST"
mkdir -p "$BIN" "$APPS"
cat > "$BIN/pyrohorns" <<EOF
#!/bin/sh
exec "$DEST/AppRun" "\$@"
EOF
chmod +x "$BIN/pyrohorns"
ICON=$(find "$DEST" -maxdepth 1 -name '*.png' | head -1)
cat > "$APPS/pyrohorns.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=PyroHorns
Comment=Asistente de IA local
Exec=$BIN/pyrohorns %U
Icon=${ICON:-pyrohorns}
Categories=Utility;
Terminal=false
EOF
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS" >/dev/null 2>&1 || true

echo ""
echo "✓ PyroHorns instalada o actualizada correctamente."
echo "  Ábrela desde el menú de aplicaciones o escribe: pyrohorns"
case ":$PATH:" in
  *":$BIN:"*) ;;
  *) echo "  (Si «pyrohorns» no se encuentra, cierra y abre la terminal, o usa: $BIN/pyrohorns)" ;;
esac
# Lo que el motor necesita para usar la tarjeta gráfica (Vulkan) y OpenMP; si falta, sigue funcionando con el procesador.
case "$FAM" in
  pacman) echo "  Para la tarjeta gráfica: sudo pacman -S --needed vulkan-icd-loader" ;;
  dnf) echo "  Para la tarjeta gráfica: sudo dnf install -y vulkan-loader libgomp" ;;
  zypper) echo "  Para la tarjeta gráfica: sudo zypper install libvulkan1 libgomp1" ;;
esac
tailscale_listo
