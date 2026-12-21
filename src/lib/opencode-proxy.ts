/**
 * Proxy gratuito para OpenCode (plan de metodología, F3; decidido el 2026-12-21): se le añade a OpenCode un proveedor propio
 * («pyrohorns-proxy») que apunta a un servidor compatible con OpenAI (p. ej. FreeLLMAPI en tu PC). Va por la variable
 * OPENCODE_CONFIG_CONTENT del servidor, solo en memoria: no se escribe ningún archivo con la clave. Codex y Antigravity no lo admiten.
 * Puro.
 */
export const PROXY_PROVIDER = 'pyrohorns-proxy';

/** La configuración JSON, o '' si falta la dirección o el modelo o la dirección no es válida. */
export function opencodeProxyConfig(url: string, model: string, key: string): string {
  const base = url.trim().replace(/\/+$/, '');
  const id = model.trim();
  if (!/^https?:\/\/[^\s"']+$/.test(base) || !/^[\w./:@+-]{1,120}$/.test(id)) return '';
  return JSON.stringify({
    provider: {
      [PROXY_PROVIDER]: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Proxy gratuito (PyroHorns)',
        options: { baseURL: /\/v1$/.test(base) ? base : `${base}/v1`, ...(key.trim() ? { apiKey: key.trim() } : {}) },
        models: { [id]: { name: id } },
      },
    },
  });
}
