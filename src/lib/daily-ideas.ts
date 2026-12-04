/**
 * «¿En qué trabajamos hoy?» con lo nuevo del día (P91, decidido por el usuario el 2026-12-04: (a) solo una vez al día al abrir
 * y (c) con «Actualizar ideas»). Lee la portada de Hacker News (API pública de Algolia, sin clave ni cuenta), elige tres
 * noticias de programación, informática o IA y las presenta como hito del día con una propuesta («¿lo replicamos?»).
 * El modelo del teléfono las reescribe en español si está a mano; si no, se ve el titular original.
 * A internet solo sale la petición de la portada: nada del usuario.
 */
export interface DailyIdea {
  title: string;
  url: string;
  points: number;
  /** Texto en español (del modelo) o, si no, la propuesta con el titular original. */
  text: string;
  /** Lo que se envía al chat al tocarla. */
  prompt: string;
}

export interface DailyIdeas {
  day: string;
  ideas: DailyIdea[];
}

export const HN_FRONT = 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40';

/** Palabras de programación, informática e IA (en minúsculas; se buscan como palabra o comienzo de palabra). */
const TECH = [
  'ai', 'llm', 'gpt', 'model', 'neural', 'agent', 'open source', 'open-source', 'code', 'coding', 'program', 'compiler', 'rust', 'python',
  'javascript', 'typescript', 'go ', 'linux', 'kernel', 'android', 'gpu', 'cpu', 'chip', 'quantum', 'security', 'vulnerab', 'exploit',
  'crypto', 'database', 'sqlite', 'postgres', 'git', 'api', 'browser', 'web', 'cloud', 'robot', 'algorithm', 'software', 'hardware',
  'framework', 'release', 'launch', 'open-weight', 'inference', 'transformer', 'dataset', 'benchmark',
];

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const isTech = (title: string) => {
  const t = ` ${title.toLowerCase()} `;
  return TECH.some((w) => t.includes(` ${w}`) || t.includes(`${w} `) || t.includes(`-${w}`));
};

/** Las tres noticias técnicas con más puntos de la portada (sin «Ask/Show HN» de ayuda ni ofertas de empleo). */
export function pickIdeas(json: unknown): DailyIdea[] {
  const hits = (json as { hits?: { title?: string; url?: string; points?: number; objectID?: string }[] })?.hits ?? [];
  return hits
    .filter((h) => h.title && !/^(ask hn|tell hn)\b|hiring|who is hiring/i.test(h.title))
    .map((h) => ({ title: h.title!.trim(), url: h.url || `https://news.ycombinator.com/item?id=${h.objectID ?? ''}`, points: h.points ?? 0 }))
    .filter((h) => isTech(h.title))
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((h) => ({ ...h, text: `Hoy en tecnología: «${h.title}». ¿Construimos algo parecido?`, prompt: promptFor(h.title, h.url) }));
}

/** Lo que se pregunta al tocar una idea: explicar el hito y proponer cómo replicarlo o aprovecharlo. */
export function promptFor(title: string, url: string): string {
  return `Hoy es noticia: «${title}» (${url}). Explícame en pocas frases qué es y por qué importa, y propón cómo podría replicarlo o construir algo relacionado, con los primeros pasos.`;
}

/** Orden al modelo del teléfono para pasar el titular a una propuesta corta en español. */
export function rewritePrompt(title: string): string {
  return (
    `Titular de hoy (en inglés): «${title}».\n` +
    'Escribe UNA sola frase en español, de menos de 22 palabras, que cuente la novedad y termine preguntando si lo replicamos o ' +
    'construimos algo parecido. Sin comillas, sin listas, sin explicar nada más.'
  );
}

/** Lo que devuelve el modelo, limpio; null si no sirve (vacío, muy largo o sin pregunta). */
export function cleanIdea(raw: string): string | null {
  const t = raw
    .replace(/<\/?think>/g, '')
    .replace(/^["«“\s-]+|["»”\s]+$/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)[0];
  if (!t || t.length < 20 || t.length > 200 || !t.includes('?')) return null;
  return t;
}
