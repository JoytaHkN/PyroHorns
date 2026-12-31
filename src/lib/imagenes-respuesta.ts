/**
 * P053: las imágenes que un agente crea o menciona salen en el mismo chat, no como una ruta para ir a buscar (la guía de
 * presentación de ChatGPT: lo visual se muestra donde se habla de ello). Puro: encuentra las rutas de imagen de una respuesta y
 * las posibles rutas del teléfono donde puede estar cada una; la pantalla mira cuál existe.
 */

const EXT = 'png|jpe?g|webp|gif|bmp|heic';
/** Una ruta que termina en una imagen: entre comillas invertidas, entre paréntesis (Markdown) o suelta en el texto. */
const RUTA = new RegExp(`(?:\`([^\`\\n]+\\.(?:${EXT}))\`|\\]\\(([^)\\s]+\\.(?:${EXT}))\\)|((?:~|\\.{1,2}|/)?[\\p{L}\\p{N}_@+.-]*(?:/[\\p{L}\\p{N}_@+. -]*[\\p{L}\\p{N}_@+.-])*\\.(?:${EXT})))(?![\\p{L}\\p{N}])`, 'giu');

/**
 * Las rutas de imagen en el orden en que aparecen, sin repetir. Un nombre suelto («opciones-2.png») tras una ruta con carpeta se
 * toma de esa misma carpeta, como lo lee una persona («están en …/mosaico/opciones.png y opciones-2.png»).
 */
export function rutasDeImagenes(texto: string): string[] {
  const out: string[] = [];
  let carpeta = '';
  for (const m of texto.matchAll(RUTA)) {
    let r = (m[1] ?? m[2] ?? m[3] ?? '').trim().replace(/^file:\/\//, '');
    // Direcciones de internet («https://…/a.png»): no son archivos del teléfono.
    if (!r || /^[a-z]+:/i.test(r) || r.startsWith('//') || texto[(m.index ?? 0) - 1] === ':' || r.length > 300) continue;
    if (r.includes('/')) carpeta = r.slice(0, r.lastIndexOf('/'));
    else if (carpeta) r = `${carpeta}/${r}`;
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

export interface Raices {
  /** La carpeta del proyecto en el teléfono. */
  proyecto: string;
  /** Dónde está `/workspace` de Debian en el teléfono (si Debian está instalado). */
  workspace?: string | null | undefined;
  /** Otras carpetas desde las que el agente suele dar rutas relativas (la carpeta de proyectos del usuario). */
  otras?: readonly string[];
}

const ancestros = (p: string): string[] => {
  const partes = p.replace(/\/+$/, '').split('/');
  const out: string[] = [];
  for (let i = partes.length; i > 1; i--) out.push(partes.slice(0, i).join('/'));
  return out;
};

const limpia = (p: string): string | null => {
  const partes: string[] = [];
  for (const s of p.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') {
      if (!partes.length) return null;
      partes.pop();
    } else partes.push(s);
  }
  return `/${partes.join('/')}`;
};

/** Dónde puede estar una ruta en el teléfono, de la más probable a la menos, sin repetir. */
export function candidatas(ruta: string, raices: Raices): string[] {
  const ws = raices.workspace?.replace(/\/+$/, '') || null;
  const out: string[] = [];
  const add = (p: string | null) => {
    if (p && !out.includes(p)) out.push(p);
  };
  const r = ruta.replace(/^~\//, '/root/');
  if (r.startsWith('/')) {
    // El agente trabaja en Debian: `/workspace/…` es la carpeta compartida del teléfono.
    if (ws && (r === '/workspace' || r.startsWith('/workspace/'))) add(limpia(`${ws}${r.slice('/workspace'.length)}`));
    if (r.startsWith('/storage/emulated/0/')) add(limpia(`/sdcard/${r.slice('/storage/emulated/0/'.length)}`));
    add(limpia(r));
    // La misma ruta vista desde la otra cara (teléfono ↔ Debian): por el nombre de la carpeta del proyecto.
    const nombre = raices.proyecto.replace(/\/+$/, '').split('/').pop();
    const k = nombre ? r.lastIndexOf(`/${nombre}/`) : -1;
    if (k >= 0) add(limpia(`${raices.proyecto.replace(/\/+$/, '')}/${r.slice(k + nombre!.length + 2)}`));
    return out;
  }
  for (const base of [...ancestros(raices.proyecto), ...(ws ? [ws] : []), ...(raices.otras ?? []).flatMap(ancestros)]) add(limpia(`${base}/${r}`));
  return out;
}

/** Las imágenes de una respuesta que existen en el teléfono (`existe` mira el disco), como `file://`. Como mucho `max`. */
export function imagenesDeRespuesta(texto: string, raices: Raices, existe: (ruta: string) => boolean, max = 8): { ruta: string; uri: string; nombre: string }[] {
  const out: { ruta: string; uri: string; nombre: string }[] = [];
  for (const ruta of rutasDeImagenes(texto)) {
    const hallada = candidatas(ruta, raices).find((p) => {
      try {
        return existe(p);
      } catch {
        return false;
      }
    });
    if (hallada && !out.some((x) => x.ruta === hallada)) out.push({ ruta: hallada, uri: `file://${encodeURI(hallada)}`, nombre: hallada.split('/').pop() ?? hallada });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * P055: imágenes de internet que el modelo nombra como dirección suelta (https://…/foto.jpg). Las que ya vienen como imagen de
 * Markdown (`![…](…)`) las dibuja el propio Markdown; estas se muestran igual, sin descargarse hasta tocarlas (S10-B).
 */
export function imagenesDeInternet(texto: string, max = 6): string[] {
  const enMarkdown = new Set([...texto.matchAll(/!\[[^\]\n]*\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]!));
  const out: string[] = [];
  for (const m of texto.matchAll(new RegExp(`https?:\\/\\/[^\\s<>()"'\\]\\[]+\\.(?:${EXT})(?:\\?[^\\s<>()"'\\]\\[]*)?`, 'gi'))) {
    const url = m[0].replace(/[.,;:!?]+$/, '');
    if (enMarkdown.has(url) || out.includes(url)) continue;
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

/** Lo que se pide a los modelos de la nube del chat general. */
export const GUIA_IMAGENES_CHAT =
  'Si una imagen ayuda a entender (un lugar, un objeto, un esquema que ya existe en internet), pon su dirección directa como ' +
  '![descripción](https://…): la app la muestra en el mismo chat. Si hablas de una imagen del teléfono, escribe su ruta completa.';

/** Lo que se pide a los agentes del Taller. */
export const GUIA_IMAGENES =
  'Si creas, cambias o quieres enseñar imágenes (png, jpg, webp o gif), escribe la ruta completa de cada una entre comillas invertidas: ' +
  'la app las muestra en el mismo chat, así que no hace falta pedir que las abran. Para comparar opciones visuales, genera las imágenes y nómbralas junto a su letra.';
