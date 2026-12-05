#!/bin/sh
# P85 — Copia stable-diffusion.cpp (MIT) y su ggml (submódulo, MIT) en modules/pyrohorns-llama/cpp/stable-diffusion.cpp.
# Versiones fijas (la API cambia a menudo): sd.cpp master-1196-2759cb0 (2026-12-05) y su ggml 5db9ef6.
# Fuera: ejemplos, documentación, recursos, pruebas y los submódulos que no se usan (WebP, WebM, CUTLASS).
set -e
SD_COMMIT="2759cb05c1ece1408506bcced0f094af9e823e10"
GGML_COMMIT="5db9ef67837ac4595b7d1470ef8070bf6c69b0f3"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/modules/pyrohorns-llama/cpp/stable-diffusion.cpp"
TMP="$(mktemp -d)"
curl -fsSL "https://codeload.github.com/leejet/stable-diffusion.cpp/tar.gz/$SD_COMMIT" -o "$TMP/sd.tgz"
curl -fsSL "https://codeload.github.com/leejet/ggml/tar.gz/$GGML_COMMIT" -o "$TMP/ggml.tgz"
sha256sum "$TMP/sd.tgz" "$TMP/ggml.tgz"
mkdir -p "$TMP/sd" "$TMP/ggml"
tar -xzf "$TMP/sd.tgz" -C "$TMP/sd" --strip-components=1
tar -xzf "$TMP/ggml.tgz" -C "$TMP/ggml" --strip-components=1
rm -rf "$DEST"
mkdir -p "$DEST"
for d in cmake include src thirdparty CMakeLists.txt LICENSE; do cp -r "$TMP/sd/$d" "$DEST/"; done
rm -rf "$DEST/thirdparty/libwebp" "$DEST/thirdparty/libwebm" "$DEST/thirdparty/cutlass"
mkdir -p "$DEST/ggml"
for d in cmake include src CMakeLists.txt LICENSE; do cp -r "$TMP/ggml/$d" "$DEST/ggml/"; done
# ggml: solo la CPU (Android); fuera los demás motores para no copiar megas que no se compilan.
for b in ggml-cuda ggml-hip ggml-metal ggml-vulkan ggml-sycl ggml-opencl ggml-cann ggml-musa ggml-kompute ggml-rpc ggml-webgpu ggml-zdnn ggml-openvino ggml-hexagon ggml-blas ggml-virtgpu; do rm -rf "$DEST/ggml/src/$b"; done
# Vocabularios: solo el de CLIP (SD 1.5 y SDXL). Los demás (Gemma, UMT5, Mistral, Qwen, T5: ~140 MB) engordarían el repo y el APK;
# sus funciones devuelven vacío, así que esos modelos no cargan (no se usan en PyroHorns).
V="$DEST/src/tokenizers/vocab"
find "$V" -name '*.hpp' ! -name 'clip_merges.hpp' -delete
cat > "$V/vocab.cpp" <<'CPP'
// PyroHorns (P85): solo el vocabulario de CLIP; los demás se quitaron en scripts/vendor-sd.sh (no se usan y pesaban ~140 MB).
#include "vocab.h"
#include "clip_merges.hpp"

std::string load_clip_merges() {
    return std::string(reinterpret_cast<const char*>(clip_merges_utf8_c_str), sizeof(clip_merges_utf8_c_str));
}
std::string load_qwen2_merges() { return {}; }
std::string load_mistral_merges() { return {}; }
std::string load_mistral_vocab_json() { return {}; }
std::string load_t5_tokenizer_json() { return {}; }
std::string load_umt5_tokenizer_json() { return {}; }
std::string load_gemma_merges() { return {}; }
std::string load_gemma_vocab_json() { return {}; }
CPP
echo "$SD_COMMIT stable-diffusion.cpp" > "$DEST/VERSION"
echo "$GGML_COMMIT ggml" >> "$DEST/VERSION"
rm -rf "$TMP"
du -sh "$DEST"
