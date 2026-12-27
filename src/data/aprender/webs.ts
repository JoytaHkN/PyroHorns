import { LEVEL_COUNT } from '@/lib/bandit';

/**
 * Las webs para practicar (P103, parte A). Se abren tal cual dentro de la app, con su autor a la vista: no se copia ni se guarda nada
 * de ellas. Revisado el 2026-12-26: ninguna publica su código ni da licencia de reutilización, por eso los cursos de la parte B son
 * propios y solo siguen los mismos temas.
 */
export interface LearnWeb {
  id: string;
  name: string;
  url: string;
  /** Curso propio que trata lo mismo. */
  course: string;
  author: string;
  /** «parcial»: una parte gratis y el resto de pago. */
  access: 'gratis' | 'parcial';
  /** Si tiene la opción de verse en español. */
  es: boolean;
  about: string;
}

export const WEBS: LearnWeb[] = [
  {
    id: 'secretos',
    name: 'Well-Kept Secrets',
    url: 'https://well-kept-secrets.vercel.app/',
    course: 'cripto',
    author: 'Dilum Sanjaya',
    access: 'gratis',
    es: true,
    about: 'Criptografía con animaciones: de los cifrados antiguos a las claves públicas, las firmas y HTTPS.',
  },
  {
    id: 'os',
    name: 'OS Visualized',
    url: 'https://os-visualized.vercel.app/',
    course: 'so',
    author: 'sin autor indicado en el sitio',
    access: 'gratis',
    es: true,
    about: 'Más de 50 lecciones animadas de sistemas operativos: procesos, planificación, memoria, archivos y concurrencia.',
  },
  {
    id: 'aiatlas',
    name: 'AI Atlas',
    url: 'https://aiatlas.codefirsttech.ai/',
    course: 'ia',
    author: 'Code First Technologies',
    access: 'gratis',
    es: false,
    about: 'Un mapa visual de la inteligencia artificial: modelos de lenguaje, tokens, embeddings, RAG y agentes. En inglés.',
  },
  {
    id: 'protocol',
    name: 'Protocol Explorer',
    url: 'https://protocol-explorer-alpha.vercel.app/',
    course: 'redes',
    author: 'Dilum Sanjaya',
    access: 'gratis',
    es: true,
    about: 'Cómo viajan los datos: capas, IP, DNS, TCP, HTTP y TLS, paquete por paquete.',
  },
  {
    id: 'dts-curso',
    name: 'Designed to Scale (vista previa)',
    url: 'https://designed-to-scale.vercel.app/',
    course: 'diseno',
    author: 'Dilum Sanjaya',
    access: 'gratis',
    es: true,
    about: 'Diseño de sistemas animado: balanceadores, cachés, bases de datos, colas y cómo crecer sin caerse.',
  },
  {
    id: 'dts',
    name: 'Designed to Scale',
    url: 'https://designedtoscale.app/',
    course: 'arquitectura',
    author: 'Dilum Sanjaya',
    access: 'parcial',
    es: false,
    about: 'El curso completo de diseño de sistemas. Los fundamentos son gratis; el resto es de pago en su sitio.',
  },
];

/**
 * Juegos que se abren desde su propia pantalla y no salen en la lista de «Webs para practicar». Bandit (P110) es de la comunidad
 * OverTheWire: sus reglas (https://overthewire.org/rules/) reservan todos los derechos y piden no publicar claves, así que no se
 * copia nada; se abre su sitio tal cual y se juega en su servidor.
 */
export const JUEGOS: LearnWeb[] = [
  {
    id: 'bandit',
    name: 'OverTheWire · Bandit',
    url: 'https://overthewire.org/wargames/bandit/',
    course: 'so',
    author: 'Comunidad OverTheWire',
    access: 'gratis',
    es: false,
    about: `Juego gratis para aprender la terminal de Linux: ${LEVEL_COUNT} niveles, y la clave de cada uno abre el siguiente. Sus textos están en inglés.`,
  },
];

export const webById = (id: string) => WEBS.find((w) => w.id === id) ?? JUEGOS.find((w) => w.id === id);

/** Dominio de una dirección (sin «www.»), para saber si un enlace sigue dentro de la misma web. */
export function hostOf(url: string): string {
  const authority = url.match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i)?.[1] ?? '';
  // Lo de antes de la última «@» es usuario y clave, no el sitio: «https://overthewire.org:x@otro.cl» va a otro.cl.
  const host = authority.slice(authority.lastIndexOf('@') + 1).replace(/:\d*$/, '');
  return host.toLowerCase().replace(/^www\./, '');
}

/** Un enlace sigue dentro de la web (mismo dominio o subdominio suyo). */
export function sameSite(base: string, url: string): boolean {
  const a = hostOf(base);
  const b = hostOf(url);
  return !!a && !!b && (a === b || b.endsWith(`.${a}`));
}

/**
 * La página con la que se abre una web: la que se pidió (solo si es https y de la misma web), si no la última que se vio
 * (también de la misma web) y, si no, el inicio. Así una dirección que llega por fuera nunca saca la pantalla de su sitio.
 */
export function startUrl(webUrl: string, requested?: string | null, last?: string | null): string {
  // Sin espacios, controles ni «\»: el visor lee «https://otro.cl\@sitio.cl» como otro.cl y lo de antes de la «@» parecería el sitio.
  const plain = (u: string) => !/[\\\s\u0000-\u001f]/.test(u);
  if (requested && plain(requested) && /^https:\/\//i.test(requested) && sameSite(webUrl, requested)) return requested;
  if (last && plain(last) && sameSite(webUrl, last)) return last;
  return webUrl;
}
