/**
 * P058 A: el Arsenal OSINT (rawfilejson/awesome-osint-arsenal, licencia MIT): 753 herramientas de investigación en fuentes abiertas y
 * seguridad. Decidido por el usuario: la lista se descarga la primera vez con su huella comprobada y se actualiza con un botón; para
 * instalar, «A la terminal» deja el comando escrito y el usuario lo revisa y pulsa Enter.
 *
 * Como la lista viene de internet y puede cambiar, solo se escriben en la terminal comandos con forma estricta (un `apt install`, un
 * `pip3 install`, un `go install` o un `git clone https://…` sin `;`, `&&`, `|`, `$`…). Lo demás queda con su enlace. Puro.
 */

export const ARSENAL_REPO = 'rawfilejson/awesome-osint-arsenal';
/** La versión revisada el 2026-12-31 (753 herramientas, 26 categorías). */
export const ARSENAL_COMMIT = '2c6475a1d5b941cc598b3612419ef22e6d903ce8';
export const ARSENAL_SHA256 = '8ef972203fa9241fa714009421b6fae742402df0af9ce72450c5f80838afc98a';
export const arsenalUrl = (commit: string) => `https://raw.githubusercontent.com/${ARSENAL_REPO}/${commit}/tools.json`;
export const ARSENAL_HEAD_API = `https://api.github.com/repos/${ARSENAL_REPO}/commits/HEAD`;

export type Metodo = 'apt' | 'pip' | 'go' | 'git' | 'docker' | 'web' | 'manual';

export interface HerramientaOsint {
  id: string;
  name: string;
  description: string;
  category: string;
  url: string;
  metodo: Metodo;
  /** El comando de instalación tal como lo da la lista, solo si tiene forma segura; si no, null. */
  comando: string | null;
  tags: string[];
}

const METODOS = new Set<Metodo>(['apt', 'pip', 'go', 'git', 'docker', 'web', 'manual']);

/** La forma permitida de cada comando (sin nada que encadene, redirija o expanda). */
const FORMAS: Partial<Record<Metodo, RegExp>> = {
  apt: /^(?:sudo )?apt(?:-get)? install(?: -y)?(?: [a-z0-9][a-z0-9.+-]*){1,6}$/,
  pip: /^(?:sudo )?pip3? install(?: --user)? (?:git\+https:\/\/[\w./-]+\.git|[A-Za-z0-9][\w.-]*(?:\[[\w,-]+\])?(?:[=<>~]=?[\w.]+)?)$/,
  go: /^go install [\w.-]+(?:\/[\w.-]+)+(?:\/\.\.\.)?@[\w.-]+$/,
  git: /^git clone https:\/\/(?:github\.com|gitlab\.com|codeberg\.org|bitbucket\.org)\/[\w.-]+\/[\w.-]+?(?:\.git)?\/?$/,
  docker: /^docker pull [\w./:-]+$/,
};

/** Quita solo las comillas invertidas de Markdown que envuelven el comando entero (otras dentro hacen que se rechace). */
const limpiar = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/^`([^`]*)`$/, '$1');

/** El comando si tiene forma segura para su método; si no, null. */
export function comandoSeguro(metodo: Metodo, texto: string): string | null {
  const forma = FORMAS[metodo];
  const c = limpiar(texto);
  return forma && c.length <= 200 && forma.test(c) ? c.replace(/^sudo /, '') : null;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const urlSegura = (u: string) => (/^https:\/\/[^\s"'<>]+$/.test(u) ? u : '');

/** Lee y valida la lista; null si no tiene la forma esperada (así una descarga rota nunca reemplaza a la buena). */
export function leerArsenal(json: unknown): HerramientaOsint[] | null {
  if (!Array.isArray(json) || json.length < 50) return null;
  const out: HerramientaOsint[] = [];
  const vistos = new Set<string>();
  for (const x of json) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const id = str(o.id, 80);
    const name = str(o.name, 80);
    if (!id || !name || vistos.has(id)) continue;
    const install = (o.install && typeof o.install === 'object' ? o.install : {}) as Record<string, unknown>;
    const metodo = (METODOS.has(install.method as Metodo) ? install.method : 'manual') as Metodo;
    const comando = comandoSeguro(metodo, str(install.kali, 300) || str(install.raw, 300));
    let url = urlSegura(str(o.url, 300));
    // Las «web» traen la dirección en el texto en Markdown («[sitio](https://…)»).
    if (!url) url = urlSegura(/\((https:\/\/[^)\s]+)\)/.exec(str(install.raw, 300))?.[1] ?? '');
    if (!url && metodo === 'git' && comando) url = comando.replace(/^git clone /, '').replace(/\.git$/, '');
    vistos.add(id);
    out.push({
      id,
      name,
      description: str(o.description, 300),
      category: str(o.category, 60) || 'misc',
      url,
      metodo,
      comando,
      tags: Array.isArray(o.tags) ? o.tags.filter((t): t is string => typeof t === 'string').slice(0, 8) : [],
    });
  }
  return out.length >= 50 ? out : null;
}

/** ¿Se puede instalar dentro del Debian de la app? (Docker no corre en el teléfono.) */
export const enTelefono = (h: HerramientaOsint): boolean => h.comando !== null && h.metodo !== 'docker';

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Lo que se escribe en la terminal de Debian (sin pulsar Enter: lo revisa el usuario). Prepara lo que falte (pip, Go, git) y deja
 * los repositorios clonados en ~/osint.
 */
export function comandoTerminal(h: HerramientaOsint): string | null {
  if (!enTelefono(h) || !h.comando) return null;
  const c = h.comando;
  switch (h.metodo) {
    case 'apt':
      return `apt-get update && ${c.replace(/^apt(?:-get)? install(?: -y)?/, 'apt-get install -y')}`;
    case 'pip':
      return `{ command -v pip3 >/dev/null || { apt-get update && apt-get install -y python3-pip; }; } && ${c.replace(/^pip3? install/, 'pip3 install --break-system-packages')}`;
    case 'go':
      return `{ command -v go >/dev/null || { apt-get update && apt-get install -y golang; }; } && ${c} && echo "Queda en ~/go/bin"`;
    case 'git':
      return `{ command -v git >/dev/null || { apt-get update && apt-get install -y git; }; } && mkdir -p ~/osint && cd ~/osint && ${c} && cd ${q(c.replace(/^.*\//, '').replace(/\.git\/?$/, '').replace(/\/$/, ''))}`;
    default:
      return null;
  }
}

/** Las categorías de la lista, en español, con su icono. */
export const CATEGORIAS: Record<string, { label: string; icono: string }> = {
  'domain-ip-network': { label: 'Dominios, IP y redes', icono: '🌐' },
  'username-social': { label: 'Usuarios y redes sociales', icono: '👤' },
  'data-breach': { label: 'Filtraciones de datos', icono: '💧' },
  'people-identity': { label: 'Personas e identidad', icono: '🪪' },
  'image-facial': { label: 'Imágenes y rostros', icono: '🖼️' },
  'red-team-offensive': { label: 'Equipo rojo (ataque)', icono: '🗡️' },
  'email-phone': { label: 'Correos y teléfonos', icono: '📧' },
  'malware-threat-intel': { label: 'Malware y amenazas', icono: '🦠' },
  'search-dorking': { label: 'Búsqueda avanzada', icono: '🔎' },
  'vpn-privacy': { label: 'VPN y privacidad', icono: '🕶️' },
  geolocation: { label: 'Geolocalización', icono: '🗺️' },
  'document-metadata': { label: 'Documentos y metadatos', icono: '📄' },
  'blue-team-defensive': { label: 'Equipo azul (defensa)', icono: '🛡️' },
  misc: { label: 'Otras', icono: '🧰' },
  'training-ctf': { label: 'Práctica y CTF', icono: '🏁' },
  'learning-resources': { label: 'Para aprender', icono: '📚' },
  'vehicle-aviation-maritime': { label: 'Vehículos, aviones y barcos', icono: '✈️' },
  'crypto-blockchain': { label: 'Criptomonedas', icono: '🪙' },
  'iot-devices': { label: 'Dispositivos IoT', icono: '📡' },
  'hardware-hacking': { label: 'Hardware', icono: '🔧' },
  'digital-forensics': { label: 'Informática forense', icono: '🧪' },
  'dark-web': { label: 'Web oscura', icono: '🌑' },
  'threat-intel-platforms': { label: 'Plataformas de inteligencia', icono: '🛰️' },
  frameworks: { label: 'Marcos de trabajo', icono: '🏗️' },
  'company-business': { label: 'Empresas', icono: '🏢' },
  'bug-bounty': { label: 'Recompensas por fallos', icono: '🐞' },
};

export const categoria = (id: string) => CATEGORIAS[id] ?? { label: id.replace(/-/g, ' '), icono: '🧰' };

export const METODO_TEXTO: Record<Metodo, string> = {
  apt: 'apt',
  pip: 'pip',
  go: 'Go',
  git: 'git',
  docker: 'Docker (solo PC)',
  web: 'Página web',
  manual: 'Ver en su página',
};

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface Filtro {
  texto: string;
  categoria: string | null;
  soloTelefono: boolean;
  favoritas: readonly string[] | null;
}

/** Busca por nombre, descripción, etiquetas y categoría (sin importar tildes ni mayúsculas); lo del nombre va primero. */
export function filtrar(lista: readonly HerramientaOsint[], f: Filtro): HerramientaOsint[] {
  const palabras = sinTildes(f.texto).split(/\s+/).filter(Boolean);
  const res = lista.filter(
    (h) =>
      (!f.categoria || h.category === f.categoria) &&
      (!f.soloTelefono || enTelefono(h)) &&
      (!f.favoritas || f.favoritas.includes(h.id)) &&
      palabras.every((p) => sinTildes(`${h.name} ${h.description} ${h.tags.join(' ')} ${categoria(h.category).label}`).includes(p)),
  );
  if (!palabras.length) return res;
  const enNombre = (h: HerramientaOsint) => (palabras.every((p) => sinTildes(h.name).includes(p)) ? 0 : 1);
  return [...res].sort((a, b) => enNombre(a) - enNombre(b));
}

/** Cuántas hay en cada categoría (para las fichas), de la más grande a la más chica. */
export function conteoCategorias(lista: readonly HerramientaOsint[]): { id: string; n: number }[] {
  const m = new Map<string, number>();
  for (const h of lista) m.set(h.category, (m.get(h.category) ?? 0) + 1);
  return [...m].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n);
}
