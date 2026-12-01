#!/bin/sh
# P55-E: localidades para decir «estás cerca de X, a N km» sin internet. GeoNames cities5000 (CC BY 4.0, ver
# THIRD_PARTY_NOTICES.md): se descarga con la huella fijada y se convierte a un TSV compacto (nombre, país, lat, lon, población).
# GeoNames publica el archivo de nuevo cada día, así que se usa una copia fija, sin modificar, publicada en este repositorio.
# Para actualizarla: publicar otra copia con su fecha y cambiar aquí la etiqueta y la huella.
set -eu
cd "$(dirname "$0")/.."
OUT=modules/pyrohorns-llama/android/src/main/assets/places
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 3 -o "$TMP/cities5000.zip" https://github.com/JoytaHkN/PyroHorns/releases/download/datos-geonames-2026-12-01/geonames-cities5000-2026-12-01.zip
echo "114d1d6ae7a6d13ede721b26c561644692ad56dd3341585fab3d380f1e741777  $TMP/cities5000.zip" | sha256sum -c -
mkdir -p "$OUT"
python3 -I - "$TMP/cities5000.zip" "$OUT/cities.tsv" <<'PY'
import sys, zipfile
rows = []
with zipfile.ZipFile(sys.argv[1]) as z:
    for line in z.read('cities5000.txt').decode('utf-8').splitlines():
        f = line.split('\t')
        if len(f) < 15 or f[6] != 'P':  # solo lugares habitados
            continue
        name = f[1].replace('\t', ' ').replace('\n', ' ')
        rows.append(f"{name}\t{f[8]}\t{f[4]}\t{f[5]}\t{f[14]}")
open(sys.argv[2], 'w', encoding='utf-8').write('\n'.join(rows) + '\n')
PY
echo "✓ localidades preparadas: $(wc -l < "$OUT/cities.tsv") lugares"
