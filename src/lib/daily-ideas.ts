/**
 * «¿En qué trabajamos hoy?» con lo nuevo del día (P91; fuente cambiada el 2026-12-11 por pedido del usuario: Xataka, que ya viene en
 * español, así que no hace falta ningún modelo para traducir). Una vez al día al abrir y con «Actualizar ideas». Lee el RSS público
 * de Xataka (https://www.xataka.com/feedburner.xml), toma las tres noticias más recientes y las presenta como hito del día con una
 * propuesta («¿lo exploramos?»). A internet solo sale la petición del RSS: nada del usuario.
 */
export interface DailyIdea {
  title: string;
  url: string;
  /** Texto que se ve en la tarjeta. */
  text: string;
  /** Lo que se envía al chat al tocarla. */
  prompt: string;
}

export interface DailyIdeas {
  day: string;
  ideas: DailyIdea[];
}

export const NEWS_FEED = 'https://www.xataka.com/feedburner.xml';

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();

/** Las tres noticias más recientes del RSS (en el orden del feed). Sin datos o con texto que no es RSS: vacío. */
export function pickIdeas(xml: unknown): DailyIdea[] {
  if (typeof xml !== 'string') return [];
  const out: DailyIdea[] = [];
  for (const item of xml.split(/<item[\s>]/).slice(1)) {
    const title = decode(/<title>([\s\S]*?)<\/title>/.exec(item)?.[1] ?? '');
    const url = decode(/<link>([\s\S]*?)<\/link>/.exec(item)?.[1] ?? '');
    if (!title || !/^https:\/\//.test(url)) continue;
    out.push({ title, url, text: `Hoy en tecnología: «${title}». ¿Lo exploramos?`, prompt: promptFor(title, url) });
    if (out.length === 3) break;
  }
  return out;
}

/** Lo que se pregunta al tocar una idea: explicar el hito y proponer cómo aprovecharlo. */
export function promptFor(title: string, url: string): string {
  return `Hoy es noticia: «${title}» (${url}). Explícame en pocas frases qué es y por qué importa, y propón cómo podría aprovecharlo o construir algo relacionado, con los primeros pasos.`;
}
