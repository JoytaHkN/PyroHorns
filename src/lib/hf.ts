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
  likes: number;
  /** Etiquetas del repositorio (licencia, idiomas, modelo base…). */
  tags: string[];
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
      urls.push(`${API}?${params.toString()}&expand[]=gguf&expand[]=downloads&expand[]=tags&expand[]=lastModified&expand[]=likes`);
    }
  }
  return urls;
}

interface Raw {
  id?: string;
  modelId?: string;
  downloads?: number;
  likes?: number;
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
      seen.set(id, { id, downloads: r.downloads ?? 0, params: r.gguf?.total ?? 0, free, updated: (r.lastModified ?? '').slice(0, 10), likes: r.likes ?? 0, tags: r.tags ?? [] });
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
  if (status === 429) return 'Hugging Face pidió esperar un momento: hay un límite de consultas por minuto. Espera unos 30 segundos y toca de nuevo, o guarda tu llave de Hugging Face en Perfil → Agente en la nube para que el límite sea mayor.';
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

// ---- Resumen «Qué es» de cada repositorio, con datos reales del propio repositorio ----

export type Fit = 'comodo' | 'justo' | 'no' | 'desconocido';

/** ¿Cabe en la RAM del teléfono? El Q4_K_M pesa `estimateGB`; con el contexto y el motor se necesita ≈ 1,3 veces eso más 0,9 GB. */
export function fitOf(params: number, ramGiB: number | null): { level: Fit; label: string; needGB: number } {
  if (!params || !ramGiB) return { level: 'desconocido', label: 'No sé si cabe', needGB: 0 };
  const needGB = estimateGB(params) * 1.3 + 0.9;
  if (needGB <= ramGiB * 0.4) return { level: 'comodo', label: 'Cabe cómodo', needGB };
  if (needGB <= ramGiB * 0.62) return { level: 'justo', label: 'Cabe justo', needGB };
  return { level: 'no', label: 'No cabe bien', needGB };
}

const LICENSES: Record<string, string> = {
  'apache-2.0': 'Apache 2.0 (uso libre, también comercial)',
  mit: 'MIT (uso libre)',
  'cc-by-4.0': 'CC BY 4.0 (libre citando al autor)',
  'cc-by-nc-4.0': 'CC BY-NC 4.0 (solo uso no comercial)',
  'llama2': 'Licencia Llama 2 (con condiciones)',
  'llama3': 'Licencia Llama 3 (con condiciones)',
  'llama3.1': 'Licencia Llama 3.1 (con condiciones)',
  'llama3.2': 'Licencia Llama 3.2 (con condiciones)',
  gemma: 'Licencia Gemma (con condiciones)',
  'openrail': 'OpenRAIL (con restricciones de uso)',
  'other': 'Licencia propia del autor (léela antes de usarlo)',
};

const LANGUAGES: Record<string, string> = { en: 'inglés', es: 'español', zh: 'chino', fr: 'francés', de: 'alemán', pt: 'portugués', ru: 'ruso', ja: 'japonés', ko: 'coreano', it: 'italiano', ar: 'árabe', hi: 'hindi', tr: 'turco', nl: 'neerlandés', pl: 'polaco', multilingual: 'varios idiomas' };

export interface RepoSummary {
  author: string;
  name: string;
  badges: string[];
  lines: string[];
}

const tagValue = (tags: readonly string[], prefix: string): string | undefined => tags.find((t) => t.startsWith(prefix))?.slice(prefix.length);

/** Lo que se sabe de un repositorio sin leer su ficha: quién es, qué tipo de modelo es, de cuál viene, licencia, idiomas y si cabe. */
export function summarize(f: Found, category: Category, ramGiB: number | null): RepoSummary {
  const [author = '', name = f.id] = f.id.includes('/') ? f.id.split('/') : ['', f.id];
  const cat = CATEGORIES.find((c) => c.id === category)!;
  const licenseTag = tagValue(f.tags, 'license:');
  const base = f.tags.find((t) => t.startsWith('base_model:'));
  const relation = base?.split(':')[1] === 'quantized' ? 'quantized' : base?.split(':')[1] === 'finetune' ? 'finetune' : base?.split(':')[1] === 'adapter' ? 'adapter' : 'derived';
  const baseName = base ? base.split(':').slice(relation === 'derived' ? 1 : 2).join(':') : '';
  const languages = [...new Set(f.tags.filter((t) => LANGUAGES[t]).map((t) => LANGUAGES[t]!))];
  const fit = fitOf(f.params, ramGiB);
  const badges = [`${cat.emoji} ${cat.label}`];
  if (f.free) badges.push('🔓 Sin restricciones');
  if (/code|coder/i.test(f.id)) badges.push('⌨️ Código');
  if (/instruct|chat|-it\b/i.test(f.id)) badges.push('💬 Para instrucciones');
  const lines: string[] = [];
  lines.push(`${cat.note}`);
  if (baseName) lines.push(relation === 'quantized' ? `Es una versión comprimida (GGUF) de ${baseName}: pesa mucho menos y cabe en el teléfono.` : relation === 'finetune' ? `Es un ajuste de ${baseName} hecho por ${author || 'su autor'} para otra tarea o estilo.` : `Se basa en ${baseName}.`);
  else lines.push(`Lo publica ${author || 'su autor'}; el repositorio no indica de qué modelo viene.`);
  if (f.free) lines.push('Variante «sin restricciones»: el autor redujo los rechazos del modelo original.');
  lines.push(`Licencia: ${licenseTag ? (LICENSES[licenseTag.toLowerCase()] ?? licenseTag) : 'no la indica (revisa su página)'}.`);
  if (languages.length) lines.push(`Idiomas declarados: ${languages.join(', ')}.`);
  else lines.push('No declara idiomas: si lo quieres en español, pruébalo antes.');
  lines.push(f.params ? `Tamaño: ${paramsText(f.params)} de parámetros ≈ ${gigabytes(estimateGB(f.params) * 1e9)} en disco; necesita ≈ ${fit.needGB.toFixed(1).replace('.', ',')} GB de RAM al usarlo${ramGiB ? ` (tu teléfono tiene ${ramGiB.toFixed(1).replace('.', ',')} GB)` : ''}.` : 'El repositorio no dice cuántos parámetros tiene.');
  lines.push(`${f.downloads.toLocaleString('es-CL')} descargas${f.likes ? ` · ${f.likes.toLocaleString('es-CL')} me gusta` : ''}${f.updated ? ` · actualizado ${f.updated}` : ''}.`);
  return { author, name: name.replace(/-GGUF$/i, ''), badges, lines };
}

export const readmeUrl = (repo: string) => `https://huggingface.co/${repo}/resolve/main/README.md`;

/** Las primeras líneas útiles de la ficha de un repositorio (sin cabecera de metadatos, imágenes, etiquetas HTML ni tablas). */
export function readmeIntro(markdown: string, max = 420): string {
  const body = markdown.replace(/^---[\s\S]*?\n---\s*/, '');
  const paragraphs = body
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^#+\s*/gm, '').replace(/[*_`>]/g, '').replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 50 && !/^\|/.test(p) && !/^(llama\.cpp|quantiz|download|usage|##)/i.test(p));
  const text = paragraphs.slice(0, 2).join(' ');
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

/** ¿Ya hay un archivo descargado que venga de este repositorio? Compara el nombre del repositorio (sin «-GGUF») con los archivos. */
export function installedFrom(repo: string, files: readonly string[]): boolean {
  const key = (repo.split('/').pop() ?? repo).replace(/-GGUF$/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return key.length > 3 && files.some((f) => f.toLowerCase().replace(/[^a-z0-9]/g, '').includes(key));
}

/** Lo mismo que `fitOf`, pero con la RAM que ya se conoce de un modelo instalado. */
export function ramFit(needGiB: number, ramGiB: number | null): { level: Fit; label: string } {
  if (!ramGiB || !needGiB) return { level: 'desconocido', label: 'RAM sin medir' };
  if (needGiB <= ramGiB * 0.4) return { level: 'comodo', label: 'Cabe cómodo' };
  if (needGiB <= ramGiB * 0.62) return { level: 'justo', label: 'Cabe justo' };
  return { level: 'no', label: 'No cabe bien' };
}
