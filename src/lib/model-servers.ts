/**
 * Servidores de modelos locales (dentro del Debian de la app, solo 127.0.0.1): llama.cpp `llama-server` (MIT) y Ollama (MIT).
 * Hablan el protocolo de OpenAI, así que cualquier agente (DeepSeek Harness, OpenCode…) puede usar el mismo modelo.
 * Descartados por licencia: koboldcpp (AGPL-3.0) y llamafile (licencia sin declarar en GitHub).
 */
export type ServerKind = 'llama' | 'ollama';

export const LLAMA = {
  build: 'b13604',
  url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13604/llama-b13604-bin-ubuntu-arm64.tar.gz',
  sha256: 'caa9179d780f9f4fd2929691932b6db68e987056422945ebb2b7d4d2bf343b5a',
  megabytes: 20,
  port: 8088,
} as const;

export const OLLAMA = {
  version: 'v0.40.25',
  url: 'https://github.com/ollama/ollama/releases/download/v0.40.25/ollama-linux-arm64.tar.zst',
  sha256: 'cdc2e8b70f6550fc42979eafc2dc1b8d1d2ed9343f430660696bb0a81027c373',
  megabytes: 1822,
  port: 11434,
} as const;

export const SERVER_INFO: Record<ServerKind, { title: string; what: string; megabytes: number; port: number }> = {
  llama: { title: 'llama.cpp (llama-server)', what: 'Sirve uno de tus modelos GGUF ya descargados. Ligero (20 MB).', megabytes: LLAMA.megabytes, port: LLAMA.port },
  ollama: { title: 'Ollama', what: 'Catálogo propio de modelos (se bajan con su nombre, p. ej. qwen2.5:3b). Instalación grande (≈ 1,8 GB).', megabytes: OLLAMA.megabytes, port: OLLAMA.port },
};

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const MODEL_NAME = /^[\w.:/@+-]{1,100}$/;
const DIR = '$HOME/servidores-modelos';

export const serverBase = (kind: ServerKind): string => `http://127.0.0.1:${SERVER_INFO[kind].port}/v1`;

/** La ruta del GGUF como la ve Debian: el almacenamiento compartido aparece en /sdcard; lo privado de la app no se ve. */
export function debianModelPath(hostPath: string): string | null {
  if (hostPath.startsWith('/storage/emulated/0/')) return `/sdcard/${hostPath.slice('/storage/emulated/0/'.length)}`;
  if (hostPath.startsWith('/sdcard/')) return hostPath;
  return null;
}

const fetchVerified = (file: string, url: string, sha: string) =>
  `[ -f "${file}" ] || curl -fL --retry 8 -C - -o "${file}" ${url}\necho "${sha}  ${file}" | sha256sum -c - || { rm -f "${file}"; exit 1; }`;

export function llamaInstallScript(): string {
  return [
    'set -e',
    `D="${DIR}/llama"`,
    'mkdir -p "$D"',
    `[ "$(cat "$D/.version" 2>/dev/null)" = "${LLAMA.build}" ] && [ -x "$D/llama-server" ] && exit 0`,
    'command -v curl >/dev/null || { apt-get update -qq && apt-get install -y curl ca-certificates; }',
    fetchVerified('$D/llama.tgz', LLAMA.url, LLAMA.sha256),
    `tar -xzf "$D/llama.tgz" -C "$D" --strip-components=1`,
    'rm -f "$D/llama.tgz"',
    // Prueba de humo: el binario trae sus librerías al lado; si no arranca aquí, se dice el motivo y no se marca como instalado.
    'LD_LIBRARY_PATH="$D" "$D/llama-server" --version >/dev/null 2>&1 || { LD_LIBRARY_PATH="$D" "$D/llama-server" --version; echo "llama-server no arranca en este Linux."; rm -f "$D/.version"; exit 1; }',
    `echo "${LLAMA.build}" > "$D/.version"`,
  ].join('\n');
}

export interface LlamaServe {
  /** Ruta del GGUF dentro de Debian. */
  model: string;
  /** Nombre con el que se anuncia el modelo. */
  alias: string;
  context?: number;
  threads?: number;
}

/** Enciende `llama-server` solo en 127.0.0.1 e imprime `@@listo <url>` cuando responde. */
export function llamaServeScript(o: LlamaServe): string {
  const ctx = Math.max(512, Math.min(131072, Math.round(o.context ?? 8192)));
  const threads = Math.max(1, Math.min(32, Math.round(o.threads ?? 4)));
  return [
    `D="${DIR}/llama"`,
    'export LD_LIBRARY_PATH="$D:$LD_LIBRARY_PATH"',
    `"$D/llama-server" -m ${quote(o.model)} --alias ${quote(MODEL_NAME.test(o.alias) ? o.alias : 'modelo')} --host 127.0.0.1 --port ${LLAMA.port} -c ${ctx} -t ${threads} --jinja &`,
    'PID=$!',
    'trap "kill $PID 2>/dev/null" EXIT TERM INT',
    `for i in $(seq 1 180); do curl -fs http://127.0.0.1:${LLAMA.port}/health >/dev/null 2>&1 && { echo "@@listo ${serverBase('llama')}"; break; }; kill -0 $PID 2>/dev/null || exit 1; sleep 1; done`,
    'wait $PID',
  ].join('\n');
}

export function ollamaInstallScript(): string {
  return [
    'set -e',
    `D="${DIR}/ollama"`,
    'mkdir -p "$D"',
    `[ "$(cat "$D/.version" 2>/dev/null)" = "${OLLAMA.version}" ] && [ -x "$D/bin/ollama" ] && exit 0`,
    'command -v zstd >/dev/null && command -v curl >/dev/null || { apt-get update -qq && apt-get install -y zstd curl ca-certificates; }',
    fetchVerified('$D/ollama.tar.zst', OLLAMA.url, OLLAMA.sha256),
    'zstd -dc "$D/ollama.tar.zst" | tar -x -C "$D"',
    'rm -f "$D/ollama.tar.zst"',
    '"$D/bin/ollama" --version >/dev/null 2>&1 || { "$D/bin/ollama" --version; echo "Ollama no arranca en este Linux."; rm -f "$D/.version"; exit 1; }',
    `echo "${OLLAMA.version}" > "$D/.version"`,
  ].join('\n');
}

const OLLAMA_ENV = `export OLLAMA_HOST=127.0.0.1:${OLLAMA.port} OLLAMA_MODELS="${DIR}/ollama/modelos"`;

export const ollamaServeScript = (): string =>
  [
    `D="${DIR}/ollama"`,
    OLLAMA_ENV,
    '"$D/bin/ollama" serve &',
    'PID=$!',
    'trap "kill $PID 2>/dev/null" EXIT TERM INT',
    `for i in $(seq 1 120); do curl -fs http://127.0.0.1:${OLLAMA.port}/api/version >/dev/null 2>&1 && { echo "@@listo ${serverBase('ollama')}"; break; }; kill -0 $PID 2>/dev/null || exit 1; sleep 1; done`,
    'wait $PID',
  ].join('\n');

/** Baja un modelo del catálogo de Ollama (con el servidor ya encendido). */
export function ollamaPullScript(name: string): string {
  if (!MODEL_NAME.test(name)) throw new Error('Nombre de modelo no válido.');
  return [`D="${DIR}/ollama"`, OLLAMA_ENV, `"$D/bin/ollama" pull ${quote(name)}`].join('\n');
}

export const isModelName = (name: string): boolean => MODEL_NAME.test(name);

/** Las marcas `@@listo <url>` de los scripts. */
export function serverLine(line: string): { ready: string } | null {
  const t = line.trim();
  return t.startsWith('@@listo ') ? { ready: t.slice(8) } : null;
}
