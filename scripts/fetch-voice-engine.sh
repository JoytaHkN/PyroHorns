#!/bin/sh
# P47: descarga lo que no va en el repositorio y entra en el APK, con huella fijada: la biblioteca de sherpa-onnx (v1.13.8,
# la última con espeak-ng, que necesitan las voces Piper) y la voz incluida. Uso: sh scripts/fetch-voice-engine.sh
set -eu
cd "$(dirname "$0")/.."
MAIN=modules/pyrohorns-llama/android/src/main
BASE=https://github.com/k2-fsa/sherpa-onnx/releases/download
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

fetch() { # url huella destino
  curl -fsSL --retry 3 -o "$3" "$1"
  echo "$2  $3" | sha256sum -c -
}

fetch "$BASE/v1.13.8/sherpa-onnx-v1.13.8-android-static-link-onnxruntime.tar.bz2" \
  7583ca385ae7d981e65468455c2ea2c9f2da383921dccfc5658d0dc19d309e6f "$TMP/engine.tar.bz2"
# El teléfono usa arm64-v8a; la variante para PC pide x86_64 con PYROHORNS_ABI.
ABI=${PYROHORNS_ABI:-arm64-v8a}
tar -xjf "$TMP/engine.tar.bz2" -C "$TMP" "./jniLibs/$ABI/libsherpa-onnx-jni.so"
mkdir -p "$MAIN/jniLibs/$ABI" "$MAIN/assets/voices"
cp "$TMP/jniLibs/$ABI/libsherpa-onnx-jni.so" "$MAIN/jniLibs/$ABI/"

# La misma huella que «davefx» en src/data/voices.ts.
fetch "$BASE/tts-models/vits-piper-es_ES-davefx-medium.tar.bz2" \
  a3f6beb54a9cb893279f72978a22f807a4d9fc9c7848157b524d5cc7b7f58b22 "$TMP/voice.tar.bz2"
cp "$TMP/voice.tar.bz2" "$MAIN/assets/voices/davefx.tar.bz2"
echo "✓ Motor de voz y voz incluida preparados"
