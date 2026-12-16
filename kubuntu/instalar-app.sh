#!/bin/sh
# Instala o actualiza PyroHorns en Kubuntu con el paquete .deb de la última compilación correcta.
# Necesita la sesión de GitHub CLI iniciada (gh auth login). Uso: sh kubuntu/instalar-app.sh
set -e
REPO=JoytaHkN/PyroHorns

# Instalar gh si no está disponible.
if ! command -v gh >/dev/null 2>&1; then
  echo "Instalando GitHub CLI…"
  sudo apt-get install -y gh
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

echo "Compilación encontrada: $run. Descargando el paquete…"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
chmod 755 "$TMP"

gh run download "$run" --repo "$REPO" --dir "$TMP/paquete"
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
