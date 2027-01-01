/**
 * Bloques que los agentes escriben en su respuesta y la app convierte en tarjetas (pedido del 2026-12-30, «como ChatGPT»):
 *
 * - ```preguntas: varias preguntas con sus opciones, una recomendada y ya marcada, para contestar tocando y enviar de una vez.
 * - ```vista-previa: la ruta de una maqueta HTML que el agente dejó en el proyecto, para verla antes de aprobar el cambio.
 *
 * Puro (sin React ni archivos) para probarlo en node. Lo usan el Taller y el chat general; el Método de proyecto pide estos
 * bloques en Idea, Aclarar y Plan.
 */
import { GUIA_IMAGENES } from './imagenes-respuesta';

export interface Pregunta {
  texto: string;
  opciones: string[];
  /** Índice de la opción recomendada (la primera marcada), o -1. */
  recomendada: number;
  /** Admite varias respuestas («(varias)»): casillas en vez de círculos. */
  varias: boolean;
  /** Con «(varias)», las marcadas como recomendadas. */
  recomendadas: number[];
}

const BLOQUE_PREGUNTAS = /```preguntas[ \t]*\n([\s\S]*?)(?:```|$)/i;
const BLOQUE_VISTA = /```(?:vista-previa|vistaprevia|preview)[ \t]*\n([\s\S]*?)(?:```|$)/i;

const PREGUNTA = /^\s*(?:\d{1,2}[.)]|#{1,4})\s*/;
const NUMERADA = /^\s*\d{1,2}[.)]\s+/;
const OPCION = /^\s*(?:[-*•+]|[a-h][.)]|\[[ xX]?\]|\(\s?\))\s+/i;
const RECOMENDADA = /\s*[([]\s*(?:recomendad[ao]s?|sugerid[ao]|recomiendo)\s*[)\]]\s*|\s*[⭐★]\s*/gi;
const VARIAS = /\s*[([]\s*(?:varias|puedes elegir varias|elige varias|una o m[aá]s|m[uú]ltiple)\s*[)\]]\s*/gi;

const limpio = (s: string) => s.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();

export const MAX_PREGUNTAS = 6;
export const MAX_OPCIONES = 8;

/** Lee el bloque ```preguntas. Sin bloque o sin ninguna pregunta con opciones: null. */
export function leerPreguntas(contenido: string): { preguntas: Pregunta[]; resto: string } | null {
  const m = BLOQUE_PREGUNTAS.exec(contenido);
  if (!m) return null;
  const preguntas: Pregunta[] = [];
  let actual: (Pregunta & { numeradas?: boolean }) | null = null;
  for (const linea of m[1]!.split('\n')) {
    if (!linea.trim()) continue;
    if (OPCION.test(linea) && actual) {
      const crudo = linea.replace(OPCION, '');
      const marcada = new RegExp(RECOMENDADA.source, 'i').test(crudo);
      const texto = limpio(crudo.replace(RECOMENDADA, ' '));
      if (!texto || actual.opciones.length >= MAX_OPCIONES) continue;
      if (marcada) {
        if (actual.recomendada < 0) actual.recomendada = actual.opciones.length;
        actual.recomendadas.push(actual.opciones.length);
      }
      actual.opciones.push(texto);
      continue;
    }
    const esPregunta = linea.includes('?') || /^\s*#{1,4}\s/.test(linea);
    if (actual && !esPregunta) {
      // Opciones numeradas («1. SQLite (recomendada)») debajo de una pregunta: también son opciones.
      if (NUMERADA.test(linea) && (actual.opciones.length === 0 || actual.numeradas)) {
        actual.numeradas = true;
        const crudo = linea.replace(NUMERADA, '');
        const marcada = new RegExp(RECOMENDADA.source, 'i').test(crudo);
        const texto = limpio(crudo.replace(RECOMENDADA, ' '));
        if (!texto || actual.opciones.length >= MAX_OPCIONES) continue;
        if (marcada) {
          if (actual.recomendada < 0) actual.recomendada = actual.opciones.length;
          actual.recomendadas.push(actual.opciones.length);
        }
        actual.opciones.push(texto);
        continue;
      }
      // Una explicación entre la pregunta y sus opciones se suma a la pregunta, no la reemplaza.
      if (actual.opciones.length === 0) {
        const extra = limpio(linea);
        if (extra) actual.texto = `${actual.texto} ${extra}`;
        continue;
      }
    }
    // Cualquier otra línea con texto empieza una pregunta (numerada o no).
    const crudo = linea.replace(OPCION, '').replace(PREGUNTA, '');
    const varias = new RegExp(VARIAS.source, 'i').test(crudo);
    const texto = limpio(crudo.replace(VARIAS, ' '));
    if (!texto) continue;
    actual = { texto, opciones: [], recomendada: -1, varias, recomendadas: [] };
    preguntas.push(actual);
  }
  const validas = preguntas
    .filter((p) => p.opciones.length >= 2)
    .slice(0, MAX_PREGUNTAS)
    .map(({ texto, opciones, recomendada, varias, recomendadas }) => ({ texto, opciones, recomendada, varias, recomendadas }));
  if (!validas.length) return null;
  return { preguntas: validas, resto: contenido.replace(m[0], '').replace(/\n{3,}/g, '\n\n').trim() };
}

/** Lo que se marca al abrir la tarjeta: la recomendada de cada pregunta (todas las recomendadas si admite varias). */
export function eleccionInicial(preguntas: readonly Pregunta[]): number[][] {
  return preguntas.map((p) => (p.varias ? [...p.recomendadas] : p.recomendada >= 0 ? [p.recomendada] : []));
}

/** Tocar una opción: en las de una sola respuesta la cambia; en las de varias la pone o la quita. */
export function alternar(eleccion: readonly number[][], pregunta: number, opcion: number, varias: boolean): number[][] {
  return eleccion.map((sel, i) => {
    if (i !== pregunta) return sel;
    if (!varias) return [opcion];
    return sel.includes(opcion) ? sel.filter((x) => x !== opcion) : [...sel, opcion].sort((a, b) => a - b);
  });
}

/** El mensaje que se envía: cada pregunta con lo elegido (y lo escrito en «Otra…», si hay). Null si falta contestar alguna. */
export function textoRespuestas(preguntas: readonly Pregunta[], eleccion: readonly number[][], otras: readonly string[] = []): string | null {
  const lineas: string[] = [];
  for (let i = 0; i < preguntas.length; i++) {
    const p = preguntas[i]!;
    const elegidas = (eleccion[i] ?? []).map((k) => p.opciones[k]).filter((x): x is string => !!x);
    const otra = (otras[i] ?? '').trim();
    // En las de una sola respuesta, lo escrito en «Otra…» reemplaza a la marcada (no se envían las dos).
    if (otra && !p.varias) elegidas.splice(0, elegidas.length, otra);
    else if (otra) elegidas.push(otra);
    if (!elegidas.length) return null;
    lineas.push(`${i + 1}. ${p.texto} → ${elegidas.join(', ')}`);
  }
  return `Mis respuestas:\n${lineas.join('\n')}`;
}

/** Las preguntas como texto (respuestas anteriores, o donde no se puede contestar tocando). */
export function preguntasComoTexto(preguntas: readonly Pregunta[]): string {
  return preguntas
    .map((p, i) => `**${i + 1}. ${p.texto}**${p.varias ? ' (varias)' : ''}\n${p.opciones.map((o, k) => `- ${o}${p.recomendadas.includes(k) || k === p.recomendada ? ' ⭐ recomendada' : ''}`).join('\n')}`)
    .join('\n\n');
}

/* ---------- Vista previa ---------- */

/**
 * La maqueta de un bloque ```vista-previa: una ruta .html dentro del proyecto (relativa, o absoluta bajo `raiz`). Sin «..» ni
 * rutas fuera del proyecto. Null si no hay bloque o la ruta no vale.
 */
export function leerVistaPrevia(contenido: string, raiz: string): { archivo: string; resto: string } | null {
  const m = BLOQUE_VISTA.exec(contenido);
  if (!m) return null;
  const linea = (m[1] ?? '').split('\n').map((l) => l.trim().replace(/^[-*]\s+/, '').replace(/^`|`$/g, '')).find(Boolean);
  const archivo = linea ? rutaVistaPrevia(linea, raiz) : null;
  if (!archivo) return null;
  return { archivo, resto: contenido.replace(m[0], '').replace(/\n{3,}/g, '\n\n').trim() };
}

/** Ruta relativa y segura de una maqueta, o null. */
export function rutaVistaPrevia(ruta: string, raiz: string): string | null {
  let r = ruta.trim();
  const base = raiz.replace(/\/+$/, '');
  if (r.startsWith('/')) {
    if (base && r.startsWith(`${base}/`)) r = r.slice(base.length + 1);
    else {
      // El agente ve el proyecto en Debian (`/workspace/…/<proyecto>/…`) y la app en la ruta del teléfono: vale si está bajo
      // una carpeta con el mismo nombre que el proyecto.
      const nombre = base.split('/').pop();
      const k = nombre ? r.lastIndexOf(`/${nombre}/`) : -1;
      if (k < 0) return null;
      r = r.slice(k + nombre!.length + 2);
    }
  }
  r = r.replace(/^\.\//, '');
  // Letras con tilde y espacios valen (el agente elige el nombre); nada de «..» ni barras invertidas.
  if (!/^[\p{L}\p{N}_.@+ -]+(?:\/[\p{L}\p{N}_.@+ -]+)*\.html?$/iu.test(r)) return null;
  if (r.split('/').some((p) => p === '..' || p === '.')) return null;
  return r;
}

/** La maqueta del Método de proyecto, junto a su spec y su plan. */
export const vistaPreviaDe = (carpeta: string): string => `${carpeta}/vista-previa.html`;

/* ---------- Lo que se les pide a los agentes ---------- */

/** Cómo preguntar (va en el Taller a todos los agentes y en el chat general a los modelos de la nube). */
export const GUIA_PREGUNTAS =
  'Si necesitas que el usuario decida algo, no lo preguntes en texto suelto: pon las preguntas al final, en un bloque ```preguntas```, ' +
  'cada una en su línea («1. ¿…?», y «(varias)» si admite más de una) con sus opciones debajo («- …») y la que recomiendas marcada «(recomendada)». ' +
  'La app las muestra para contestar tocando.';

/** Cómo enseñar un cambio antes de hacerlo (Taller). */
export const GUIA_VISTA_PREVIA =
  'Si propones un cambio que se ve (pantallas, diseño, una página) y esperas la aprobación del usuario antes de hacerlo, crea una maqueta: ' +
  'una sola página HTML con su CSS dentro, sin recursos de internet y con datos de ejemplo, que muestre cómo se verá el resultado final, en ' +
  '`.pyrohorns/vista-previa/<nombre>.html`, y añade un bloque ```vista-previa``` con esa ruta. La app la abre con un toque. ' +
  // P068: lo que hacen las habilidades de animación (teardown, anatomy, factory, seecode, anima) también se ve en la app.
  'Si creas una página HTML para ver (una animación, un simulador 3D, un diagrama animado o una figura interactiva), déjala dentro del proyecto ' +
  'en un solo archivo .html que funcione sin internet y añade también un bloque ```vista-previa``` con su ruta.';

/** Lo que se suma a la instrucción de los agentes del Taller. */
/** Que todos cuenten lo que hacen, como Claude Code (pedido del 2026-12-28 que se había perdido). */
export const GUIA_TRAYECTO =
  'Mientras trabajas, antes de cada paso o grupo de pasos escribe en el chat una frase corta en español con lo que vas a hacer y por qué ' +
  '(por ejemplo: «Reviso cómo se guarda el consumo para ver por qué es igual en todos los proyectos»), y al terminar, qué cambiaste.';

/** Presentación en el Taller (P029): lo justo para que las tarjetas de la app sirvan también aquí, sin la guía larga del chat. */
export const GUIA_PRESENTACION_TALLER =
  'Para comparar alternativas usa un bloque ```comparar``` (tabla Markdown y debajo «recomendada: …» y «conclusión: …») y, al terminar un trabajo, ' +
  'resume lo que cambiaste en un bloque ```lista``` con «- [x] …» por cada cambio y «- [ ] …» por lo que falte o el usuario deba probar.';

/**
 * P094 (pedido del usuario): las peticiones que se entienden mejor viéndolas se representan con una figura de la habilidad «anatomy».
 * En el Taller la hace el propio agente; en el chat general, que no puede usar habilidades, está «Ver como figura isométrica» en el menú ⋮.
 */
export const GUIA_FIGURAS =
  'Cuando la petición se entienda mejor viéndola (cómo funciona un sistema o un aparato, cómo se relacionan las partes de algo, un flujo, ' +
  'una estructura o el estado de un proyecto), arma además una figura isométrica interactiva con la habilidad «anatomy» (está en ' +
  '~/.claude/skills/anatomy; lee su SKILL.md): un objeto físico bien hecho cuyo funcionamiento sea la idea, con cifras y nombres reales del ' +
  'proyecto, textos en español y una sola página .html que funcione sin internet; déjala dentro del proyecto y añade un bloque ```vista-previa``` ' +
  'con su ruta. No la hagas para peticiones simples (un cambio pequeño, una pregunta corta, un arreglo).';

export const GUIA_TALLER = `${GUIA_TRAYECTO} ${GUIA_PREGUNTAS} ${GUIA_VISTA_PREVIA} ${GUIA_FIGURAS} ${GUIA_IMAGENES} ${GUIA_PRESENTACION_TALLER}`;
