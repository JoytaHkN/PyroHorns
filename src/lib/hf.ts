/**
 * Explorar Hugging Face (pedido del 2026-12-13): buscar modelos GGUF por categoría, con su versión original o «sin restricciones», ordenados
 * del más rápido (menos parámetros) al más lento, y bajar su archivo Q4_K_M. Puro: direcciones, lectura de las respuestas y orden.
 * No se copia nada de nadie: el teléfono baja el archivo de Hugging Face y comprueba su huella SHA-256 (la da el propio repositorio).
 */
export type Category = 'chat' | 'vision' | 'imagen' | 'audio';

export const CATEGORIES: { id: Category; label: string; emoji: string; pipelines: string[]; note: string }[] = [
  { id: 'chat', label: 'Chat', emoji: '💬', pipelines: ['text-generation'], note: 'Modelos de texto para conversar.' },
  { id: 'vision', label: 'Imágenes → texto', emoji: '👁️', pipelines: ['image-text-to-text'], note: 'Ven fotos y contestan. Se baja también su archivo mmproj.' },
  { id: 'imagen', label: 'Crear imágenes', emoji: '🎨', pipelines: ['text-to-image'], note: 'Algunos pueden no ser compatibles con el motor de imágenes de la app.' },
  { id: 'audio', label: 'Audio', emoji: '🎧', pipelines: ['automatic-speech-recognition', 'text-to-speech', 'audio-text-to-text'], note: 'Voz a texto y texto a voz. Hay pocos en GGUF.' },
];

export type Variant = 'original' | 'libre' | 'todos';

/** Palabras con que se reconocen las versiones sin restricciones. */
export const FREE_WORDS = ['abliterated', 'uncensored', 'unfiltered', 'heretic', 'josiefied', 'dolphin', 'nsfw', 'toxic', 'lexi'];
const FREE = new RegExp(FREE_WORDS.join('|'), 'i');

export const isFree = (id: string, tags: readonly string[] = []): boolean => FREE.test(id) || tags.some((t) => FREE.test(t));

export interface Found {
  id: string;
  downloads: number;
  /** Parámetros (la mitad de lo que pesa y tarda): 0 si el repositorio no lo dice. */
  params: number;
  free: boolean;
  updated: string;
}

const API = 'https://huggingface.co/api/models';

/** Las direcciones de búsqueda de una categoría y variante (una por tipo de modelo y, en «sin restricciones», por palabra clave). */
export function searchUrls(category: Category, variant: Variant, query: string, limit = 60): string[] {
  const cat = CATEGORIES.find((c) => c.id === category)!;
  const words = variant === 'libre' ? FREE_WORDS.slice(0, 3) : [''];
  const urls: string[] = [];
  for (const pipeline of cat.pipelines) {
    for (const word of words) {
      const search = [query.trim(), word].filter(Boolean).join(' ');
      const params = new URLSearchParams({ filter: 'gguf', pipeline_tag: pipeline, sort: 'downloads', direction: '-1', limit: String(limit) });
      if (search) params.set('search', search);
      urls.push(`${API}?${params.toString()}&expand[]=gguf&expand[]=downloads&expand[]=tags&expand[]=lastModified`);
    }
  }
  return urls;
}

interface Raw {
  id?: string;
  modelId?: string;
  downloads?: number;
  tags?: string[];
  lastModified?: string;
  gguf?: { total?: number };
}

/** Junta las respuestas, quita repetidos y deja solo lo de la variante pedida. */
export function collect(responses: unknown[], variant: Variant): Found[] {
  const seen = new Map<string, Found>();
  for (const response of responses) {
    if (!Array.isArray(response)) continue;
    for (const r of response as Raw[]) {
      const id = r.id ?? r.modelId;
      if (!id || seen.has(id)) continue;
      const free = isFree(id, r.tags ?? []);
      if ((variant === 'original' && free) || (variant === 'libre' && !free)) continue;
      seen.set(id, { id, downloads: r.downloads ?? 0, params: r.gguf?.total ?? 0, free, updated: (r.lastModified ?? '').slice(0, 10) });
    }
  }
  return [...seen.values()];
}

export type Order = 'rapido' | 'lento' | 'populares' | 'alfabetico';

/** Más rápido = menos parámetros; los que no dicen cuántos tienen van al final (en vez de colarse como «los más rápidos»). */
export function order(list: Found[], by: Order): Found[] {
  const known = (f: Found) => (f.params > 0 ? f.params : Number.POSITIVE_INFINITY);
  const sorted = [...list];
  if (by === 'rapido') sorted.sort((a, b) => known(a) - known(b) || b.downloads - a.downloads);
  else if (by === 'lento') sorted.sort((a, b) => (b.params || -1) - (a.params || -1) || b.downloads - a.downloads);
  else if (by === 'populares') sorted.sort((a, b) => b.downloads - a.downloads);
  else sorted.sort((a, b) => a.id.localeCompare(b.id));
  return sorted;
}

/** «1,7 B» / «350 M» / «—». */
export function paramsText(n: number): string {
  if (!n) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',')} B`;
  return `${Math.round(n / 1e6)} M`;
}

/** Lo que pesa un Q4_K_M: unos 0,6 GB por cada mil millones de parámetros (4,85 bits por peso). */
export const estimateGB = (params: number): number => (params * 0.606) / 1e9;

export const treeUrl = (repo: string) => `${API}/${repo}/tree/main?recursive=true`;
export const fileUrl = (repo: string, path: string) => `https://huggingface.co/${repo}/resolve/main/${path.split('/').map(encodeURIComponent).join('/')}`;

interface Entry {
  type?: string;
  path?: string;
  size?: number;
  lfs?: { oid?: string; size?: number };
}

export interface HubFile {
  path: string;
  name: string;
  bytes: number;
  sha256: string;
}

const toFile = (e: Entry): HubFile | null =>
  e.type === 'file' && e.path && e.lfs?.oid && /^[0-9a-f]{64}$/i.test(e.lfs.oid) ? { path: e.path, name: e.path.split('/').pop()!, bytes: e.lfs.size ?? e.size ?? 0, sha256: e.lfs.oid.toLowerCase() } : null;

/** El archivo Q4_K_M de un repositorio (uno solo, no partido) y, para visión, su mmproj más liviano. null si no hay Q4_K_M. */
export function pickFiles(tree: unknown, wantMmproj: boolean): { model: HubFile; mmproj?: HubFile; split: boolean } | null {
  if (!Array.isArray(tree)) return null;
  const files = (tree as Entry[]).map(toFile).filter((f): f is HubFile => !!f && /\.gguf$/i.test(f.name));
  const q4 = files.filter((f) => /q4_k_m/i.test(f.name) && !/mmproj/i.test(f.name));
  if (!q4.length) return null;
  const whole = q4.filter((f) => !/-\d{5}-of-\d{5}/.test(f.name));
  // Preferir el que no es «imatrix» ni experimental si hay varios, y el menor.
  const model = [...(whole.length ? whole : q4)].sort((a, b) => Number(/imat|experimental/i.test(a.path)) - Number(/imat|experimental/i.test(b.path)) || a.bytes - b.bytes)[0]!;
  const mmproj = wantMmproj ? files.filter((f) => /mmproj/i.test(f.name)).sort((a, b) => a.bytes - b.bytes)[0] : undefined;
  return { model, ...(mmproj ? { mmproj } : {}), split: !whole.length };
}

export const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(bytes >= 1e10 ? 0 : 1).replace('.', ',')} GB`;

// ---- Consultas a Hugging Face sin pasarse del límite (error 429) ----

/** Cuántos segundos esperar: lo que pide el servidor (`Retry-After`) o 2, 4 y 8 si no dice. Puro. */
export function waitSeconds(retryAfter: string | null | undefined, attempt: number): number {
  const asked = Number(retryAfter);
  if (Number.isFinite(asked) && asked > 0) return Math.min(30, Math.ceil(asked));
  return Math.min(30, 2 ** (attempt + 1));
}

export class HubError extends Error {
  override name = 'HubError';
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Lo que se le dice al usuario según el error. */
export function hubMessage(status: number): string {
  if (status === 429) return 'Hugging Face pidió esperar un momento: hay un límite de consultas por minuto. Espera unos 30 segundos y toca de nuevo, o guarda tu llave de Hugging Face en Ajustes → Nube para que el límite sea mayor.';
  if (status === 401 || status === 403) return 'Hugging Face no deja ver ese modelo (necesita aceptar condiciones o iniciar sesión).';
  if (status === 404) return 'Ese modelo ya no existe en Hugging Face.';
  return `Hugging Face respondió ${status}.`;
}

type Fetcher = (url: string, init: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown> }>;

/**
 * Pide un JSON a Hugging Face: de a una consulta por vez, con reintentos si contesta 429 o 5xx, y recordando lo ya pedido
 * (el mismo repositorio no se vuelve a consultar). `token` es opcional y solo sube el límite.
 */
export function makeHub(fetcher: Fetcher, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), token?: () => Promise<string | null>) {
  const cache = new Map<string, unknown>();
  let chain: Promise<unknown> = Promise.resolve();
  const run = async (url: string, signal?: AbortSignal): Promise<unknown> => {
    if (cache.has(url)) return cache.get(url);
    const key = await token?.().catch(() => null);
    for (let attempt = 0; ; attempt++) {
      const res = await fetcher(url, { ...(signal ? { signal } : {}), headers: key ? { Authorization: `Bearer ${key}` } : {} });
      if (res.ok) {
        const data = await res.json();
        cache.set(url, data);
        return data;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await sleep(waitSeconds(res.headers.get('retry-after'), attempt) * 1000);
        continue;
      }
      throw new HubError(hubMessage(res.status), res.status);
    }
  };
  return {
    /** Una a la vez: varias pantallas o toques seguidos no disparan 429. */
    get: (url: string, signal?: AbortSignal): Promise<unknown> => {
      const next = chain.then(() => run(url, signal));
      chain = next.catch(() => undefined);
      return next;
    },
    clear: () => cache.clear(),
  };
}
