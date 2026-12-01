#!/bin/sh
# P55-E: localidades para decir «estás cerca de X, a N km» sin internet. GeoNames cities5000 (CC BY 4.0, ver
# THIRD_PARTY_NOTICES.md): se descarga con la huella fijada y se convierte a un TSV compacto (nombre, país, lat, lon, población).
set -eu
cd "$(dirname "$0")/.."
OUT=modules/pyrohorns-llama/android/src/main/assets/places
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 3 -o "$TMP/cities5000.zip" https://download.geonames.org/export/dump/cities5000.zip
echo "14ff6de7293f62baf0290e14dc33a840226ba24b2502a4e54a0e91cb7b33113c  $TMP/cities5000.zip" | sha256sum -c -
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
