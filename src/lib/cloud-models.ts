/**
 * Modelos reales de cada proveedor (pedido del 2026-12-13: Gemini, OpenRouter y NVIDIA «habilitados»): la lista del catálogo se generó una vez y
 * los nombres cambian; con la llave guardada se le pregunta al proveedor cuáles ofrece hoy (`GET …/models`) y se suman al selector.
 * Puro: dirección, lectura de la respuesta y qué se deja.
 */
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';

export interface LiveModel {
  apiModel: string;
  name: string;
}

/** La dirección de la lista de modelos, a partir de la de chat (todas son «compatibles con OpenAI»). */
export const modelsUrl = (chatUrl: string): string => chatUrl.replace(/\/chat\/completions\/?$/, '/models');

const SKIP = /embed|embedding|aqa|imagen|veo|tts|whisper|rerank|guard|moderation|vision-preview|image-generation|lyria|audio-generation|safety|parse|clip|retriev|nv-embed|bge|e5-/i;

/** «models/gemini-2.5-flash» → «gemini-2.5-flash». */
const clean = (id: string) => id.replace(/^models\//, '');

/** Nombre legible: «nvidia/nemotron-3-super» → «nemotron 3 super». */
export function niceName(id: string): string {
  const base = clean(id).split('/').pop()!.replace(/:free$/, ' (free)');
  return base.replace(/[-_]+/g, ' ').trim();
}

interface Raw {
  data?: { id?: string; name?: string }[];
  models?: { name?: string; id?: string }[];
}

/**
 * Lee la respuesta y deja solo lo que sirve para conversar. En OpenRouter se dejan los «:free»; en Gemini, los gemini y gemma;
 * en NVIDIA, todos los de chat. Orden: A–Z. Sin repetir.
 */
export function parseLive(provider: string, body: unknown, max = 120): LiveModel[] {
  const raw = body as Raw | null;
  const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const ids = [...list<{ id?: string }>(raw?.data).map((m) => m?.id), ...list<{ id?: string; name?: string }>(raw?.models).map((m) => m?.id ?? m?.name)].filter((x): x is string => typeof x === 'string' && x.length > 0);
  const out = new Map<string, LiveModel>();
  for (const id of ids) {
    const api = clean(id);
    if (SKIP.test(api)) continue;
    if (provider === 'openrouter' && !api.endsWith(':free')) continue;
    if (provider === 'google' && !/gemini|gemma/i.test(api)) continue;
    if (!out.has(api)) out.set(api, { apiModel: api, name: niceName(api) });
  }
  return [...out.values()].sort((a, b) => a.apiModel.localeCompare(b.apiModel)).slice(0, max);
}

/** Los que ya trae el catálogo, para no repetirlos al sumar los nuevos. */
export function newOnes(provider: string, live: LiveModel[]): LiveModel[] {
  const known = new Set((CLOUD_COMPANIES.find((c) => c.id === provider)?.models ?? []).map((m) => m.apiModel));
  return live.filter((m) => !known.has(m.apiModel));
}
