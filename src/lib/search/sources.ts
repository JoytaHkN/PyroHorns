/**
 * Buscadores que devuelven resultados (los resume el modelo del teléfono): DuckDuckGo, Exa y Wikipedia, y la cadena
 * «Automática» (P53, añadida el 2026-11-30). Del teléfono solo sale la consulta. Sin clave. Lógica sin el móvil.
 */
import { SearchError, searchDuckDuckGo, type SearchResult } from '@/lib/web-search';
import type { SearchEngine } from './engines';

export type Fetcher = (
  url: string,
  init: { method?: string; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<{ status: number; text: () => Promise<string> }>;

const MAX_RESULTS = 4;
const TIMEOUT = 10_000;
const defaultFetch: Fetcher = (url, init) => fetch(url, init);

/** Pide la página con plazo; los errores no llevan la consulta (S9). */
async function get(name: string, url: string, init: Omit<Parameters<Fetcher>[1], 'signal'>, fetcher: Fetcher, signal?: AbortSignal): Promise<string> {
  const abort = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });
  if (signal?.aborted) throw abort();
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  signal?.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, TIMEOUT);
  try {
    const res = await fetcher(url, { ...init, signal: ctrl.signal });
    if (res.status === 429) throw new SearchError(`${name} llegó a su límite de consultas por ahora.`);
    if (res.status !== 200) throw new SearchError(`${name} respondió con el error ${res.status}.`);
    return await res.text();
  } catch (e) {
    if (signal?.aborted) throw abort();
    if (e instanceof SearchError) throw e;
    throw new SearchError(ctrl.signal.aborted ? `${name} no respondió a tiempo.` : `No se pudo conectar con ${name}. Revisa la conexión.`);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Respuesta de Exa: un mensaje SSE cuyo texto trae bloques «Title / URL / Highlights» separados por «---». */
export function parseExa(body: string): SearchResult[] {
  const line = body.split('\n').find((l) => l.startsWith('data:'));
  let text = '';
  try {
    const data = JSON.parse(line ? line.slice(5) : body) as { result?: { content?: { text?: string }[]; isError?: boolean } };
    if (data.result?.isError) return [];
    text = (data.result?.content ?? []).map((c) => c.text ?? '').join('\n---\n');
  } catch {
    return [];
  }
  const out: SearchResult[] = [];
  for (const block of text.split(/\n---\n/)) {
    const title = block.match(/^Title: (.+)$/m)?.[1]?.trim();
    const url = block.match(/^URL: (https?:\/\/\S+)$/m)?.[1];
    if (!url) continue;
    const date = block.match(/^Published: (\d{4}-\d{2}-\d{2})/m)?.[1];
    const body_ = block.split(/^(?:Highlights|Text):/m)[1] ?? '';
    const snippet = body_.replace(/[#*[\]|]+/g, ' ').replace(/\s+/g, ' ').trim();
    out.push({ title: title || url, url, snippet: `${date ? `(${date}) ` : ''}${snippet}`.slice(0, 600) });
    if (out.length === MAX_RESULTS) break;
  }
  return out;
}

export async function searchExa(query: string, signal?: AbortSignal, fetcher: Fetcher = defaultFetch): Promise<SearchResult[]> {
  const body = await get(
    'Exa',
    'https://mcp.exa.ai/mcp',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'web_search_exa', arguments: { query: query.slice(0, 300), numResults: MAX_RESULTS } },
      }),
    },
    fetcher,
    signal,
  );
  const results = parseExa(body);
  if (!results.length) throw new SearchError('Exa no devolvió resultados.');
  return results;
}

export async function searchWikipedia(query: string, signal?: AbortSignal, fetcher: Fetcher = defaultFetch): Promise<SearchResult[]> {
  const body = await get(
    'Wikipedia',
    `https://es.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=${MAX_RESULTS}&srsearch=${encodeURIComponent(query.slice(0, 300))}`,
    { headers: { 'User-Agent': 'PyroHorns', Accept: 'application/json' } },
    fetcher,
    signal,
  );
  let found: { title: string; snippet?: string }[] = [];
  try {
    found = (JSON.parse(body) as { query?: { search?: typeof found } }).query?.search ?? [];
  } catch {
    // respuesta que no es JSON: sin resultados
  }
  if (!found.length) throw new SearchError('Wikipedia no encontró nada.');
  return found.map((r) => ({
    title: r.title,
    url: `https://es.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, '_'))}`,
    snippet: (r.snippet ?? '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
  }));
}

type Search = (query: string, signal?: AbortSignal) => Promise<SearchResult[]>;
export interface Searchers {
  Exa: Search;
  DuckDuckGo: Search;
  Wikipedia: Search;
}
const SEARCHERS: Searchers = { Exa: searchExa, DuckDuckGo: searchDuckDuckGo, Wikipedia: searchWikipedia };

/** Con «Automática», el primero que responda; con un buscador elegido, solo ese. */
export async function searchResults(
  engine: SearchEngine,
  query: string,
  signal?: AbortSignal,
  searchers: Searchers = SEARCHERS,
): Promise<{ via: keyof Searchers; results: SearchResult[] }> {
  const chain: (keyof Searchers)[] = engine === 'exa' ? ['Exa'] : engine === 'ddg' ? ['DuckDuckGo'] : ['Exa', 'DuckDuckGo', 'Wikipedia'];
  let last: unknown;
  for (const via of chain) {
    try {
      return { via, results: await searchers[via](query, signal) };
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
    }
  }
  throw last;
}
