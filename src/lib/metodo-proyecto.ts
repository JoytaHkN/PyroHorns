/**
 * «Método de proyecto» (P109, etapa 1: el Taller). Un método propio, en español, para CREAR algo nuevo por fases:
 * Idea → Aclarar → Plan → Tareas → Hacer. Usa las mismas carpetas que Spec Kit (`specs/NNN-nombre/{spec,plan,tasks}.md` y la
 * constitución en `.specify/memory/constitution.md`), pero los textos son nuestros: Spec Kit no se copia.
 *
 * La app lleva la fase y arma el mensaje de cada turno (la instrucción de la fase + lo que escribió el usuario) por los canales
 * de siempre; el agente escribe los archivos y la app solo los lee (el avance «3/12 tareas» sale de las casillas de tasks.md).
 * La fase va en el MENSAJE del turno, nunca en el prompt del sistema: así Claude Code no se reinicia al cambiar de fase y el
 * relevo (P104) la recibe igual que cualquier otro agente.
 *
 * No es la «Metodología» (F0–F5, `metodologia.ts`: mapa, Understand y proxy para todos los agentes): ésta es por proyecto y
 * solo para crear algo nuevo.
 *
 * Aquí todo es puro (sin React ni archivos) para probarlo en node. Etapa 2 (el chat general) y etapa 3 (un agente por fase)
 * reutilizan estas funciones: nada de esto depende del Taller.
 */

import { vistaPreviaDe } from './bloques-chat';

/* ---------- Fases ---------- */

export type Fase = 'idea' | 'aclarar' | 'plan' | 'tareas' | 'hacer' | 'hecho';
/** Las cinco fases de trabajo, en orden («hecho» es el final, no una fase). */
export const FASES: readonly Exclude<Fase, 'hecho'>[] = ['idea', 'aclarar', 'plan', 'tareas', 'hacer'];
export const FASE_NOMBRE: Record<Fase, string> = { idea: 'Idea', aclarar: 'Aclarar', plan: 'Plan', tareas: 'Tareas', hacer: 'Hacer', hecho: 'Terminado' };

export const esFase = (x: unknown): x is Fase => typeof x === 'string' && (x === 'hecho' || (FASES as readonly string[]).includes(x));

/* ---------- Ajustes globales ---------- */

/** «Cuándo se usa». */
export type Cuando = 'al-crear' | 'siempre' | 'donde-active' | 'apagado';
/** «Paradas»: esperar la aprobación tras Aclarar, tras el Plan y tras Tareas, o correr seguido y avisar al terminar. */
export type Paradas = 'esperar' | 'seguido';

export interface MetodoConfig {
  cuando: Cuando;
  paradas: Paradas;
  /** Un agente por fase (P109 etapa 3): sin clave = se queda con el del proyecto. */
  porFase: Partial<Record<Fase, string>>;
}
export const METODO_PREDETERMINADO: MetodoConfig = { cuando: 'al-crear', paradas: 'esperar', porFase: {} };
export const AGENTES_DE_FASE = ['claude', 'codex', 'opencode', 'agy', 'dsh', 'cloud', 'local'] as const;
/** El agente que se pidió para esta fase, o undefined. */
export const agenteDeFase = (config: MetodoConfig, fase: Fase): string | undefined => config.porFase[fase];

export const CUANDO_OPCIONES: { id: Cuando; label: string; hint: string }[] = [
  { id: 'al-crear', label: 'Al pedir crear algo nuevo', hint: 'Empieza cuando pides crear algo (una app, una pantalla, un juego…). Con «Saltar al código» vas directo.' },
  { id: 'siempre', label: 'Siempre', hint: 'Empieza al pedir algo nuevo: un proyecto o una función (una pantalla, un módulo, una opción…). Mejoras, cambios, preguntas y arreglos van directo.' },
  { id: 'donde-active', label: 'Solo donde lo active', hint: 'Como «Siempre», pero solo en los proyectos donde enciendas el interruptor.' },
  { id: 'apagado', label: 'Apagado', hint: 'Nunca. Los archivos que ya escribió el agente se quedan en el proyecto.' },
];
export const PARADAS_OPCIONES: { id: Paradas; label: string; hint: string }[] = [
  { id: 'esperar', label: 'Esperar mi aprobación', hint: 'Se detiene tras Aclarar (para que contestes sus preguntas), tras el Plan y tras Tareas (para ver la lista antes del código); Hacer sigue solo.' },
  { id: 'seguido', label: 'Seguido y avisar', hint: 'Corre todas las fases sin preguntar (las dudas las resuelve el agente y las anota) y avisa al terminar.' },
];

const CUANDOS = CUANDO_OPCIONES.map((c) => c.id) as string[];
const PARADAS = PARADAS_OPCIONES.map((p) => p.id) as string[];

function limpiarPorFase(x: unknown): Partial<Record<Fase, string>> {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const out: Partial<Record<Fase, string>> = {};
  for (const f of FASES) {
    const v = o[f];
    if (typeof v === 'string' && (AGENTES_DE_FASE as readonly string[]).includes(v)) out[f] = v;
  }
  return out;
}

/** Lo guardado puede venir viejo o dañado: se limpia al leerlo. */
export function limpiarConfig(x: unknown): MetodoConfig {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return {
    cuando: typeof o.cuando === 'string' && CUANDOS.includes(o.cuando) ? (o.cuando as Cuando) : METODO_PREDETERMINADO.cuando,
    paradas: typeof o.paradas === 'string' && PARADAS.includes(o.paradas) ? (o.paradas as Paradas) : METODO_PREDETERMINADO.paradas,
    porFase: limpiarPorFase(o.porFase),
  };
}

/** ¿El método puede actuar en este proyecto? (`activo` es el interruptor del proyecto, solo cuenta con «Solo donde lo active»). */
export const actua = (cuando: Cuando, activo: boolean | undefined): boolean => (cuando === 'apagado' ? false : cuando === 'donde-active' ? !!activo : true);

/* ---------- ¿Este mensaje empieza un método? (criterio simple, sin llamar a ningún modelo) ---------- */

const plano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Verbos de crear, seguidos (cerca) de «un/una» y de algo que se construye. */
const CREAR =
  /\b(?:crea|creame|crear|haz|hazme|hacer|construye|construyeme|construir|desarrolla|desarrollame|desarrollar|programa|programame|programar|disena|disename|disenar|implementa|implementar|genera|generame|generar|monta|montame|arma|armame|anade|anademe|anadir|agrega|agregame|agregar|escribe|escribeme|quiero|quisiera|necesito|me gustaria|empecemos|empieza|empezar)\b.{0,40}?\b(?:un|una|unos|unas)\b/;
const NUEVO = /\b(?:nuev[oa]s?|desde cero)\b/;
const OBJETO =
  /\b(?:apps?|aplicacion(?:es)?|juegos?|web|webs|paginas?|sitios?|landing|pantallas?|funcion(?:es)?|funcionalidad(?:es)?|caracteristicas?|modulos?|programas?|bots?|sistemas?|herramientas?|scripts?|proyectos?|api|apis|servicios?|plugins?|extensiones?|componentes?|formularios?|tiendas?|dashboards?|backend|frontend|interfaz|calculadoras?|cli|videojuegos?|librerias?|bibliotecas?|widgets?|seccion(?:es)?|reproductor(?:es)?|chatbots?|asistentes?|blogs?|portafolios?|inventarios?)\b/;

/** «Crea una app de notas», «quiero una página nueva», «hazme un juego»… (sin acentos ni mayúsculas que importen). */
export function pideCrear(texto: string): boolean {
  const t = plano(texto);
  if (!OBJETO.test(t)) return false;
  const verbo = CREAR.exec(t);
  // El objeto tiene que ir después del verbo (no vale «en la app, crea un botón»… salvo que diga «nuevo»).
  if (verbo && OBJETO.test(t.slice(verbo.index))) return true;
  return NUEVO.test(t) && CREAR.test(t.replace(NUEVO, 'un'));
}

/** Preguntas, consultas y arreglos cortos: con «Siempre» van directo, sin el método. */
const PEQUENO =
  /^(?:¿|que|como|por que|porque|cual|cuales|cuando|donde|quien|cuanto|cuantos|explica|explicame|revisa|revisame|muestra|muestrame|lista|busca|encuentra|lee|dime|resume|resumeme|analiza|mira|compara|ejecuta|corre|lanza|prueba|testea|instala|sube|publica|commit|haz commit|haz push|actualiza|corrige|arregla|repara|cambia|renombra|borra|elimina|quita|traduce|formatea|ordena|continua|sigue|seguimos|vale|ok|si|no|gracias|perfecto|listo|escribe pruebas|documenta|comenta)\b/;

export function esPequeno(texto: string): boolean {
  const t = plano(texto).trim();
  if (!t) return true;
  if (t.includes('?')) return true;
  if (t.split(/\s+/).length < 4) return true;
  return PEQUENO.test(t);
}

/** Mensajes que pone la app (órdenes con barra, relevos, los propios del método): nunca empiezan un método. */
export const AUTO = '📐';
export const esDeApp = (texto: string): boolean => {
  const t = texto.trimStart();
  return t.startsWith('/') || t.startsWith('Relevo:') || t.startsWith(AUTO);
};

const VERBO_FUNCION = /\b(?:agrega|agregale|anade|anadele|incorpora|integra|implementa|desarrolla|construye|programa|incluye)\s+(?:(?:le|al|a la)\s+\S+\s+)?(?:un|una|unos|unas|otro|otra|nuev[oa]s?)\b/;
const FUNCION = /\b(?:funcion|funciones|funcionalidad|funcionalidades|pantalla|pantallas|modulo|modulos|seccion|apartado|opcion|integracion|herramienta|modo|caracteristica|sistema|panel|menu|pagina|vista)\b/;

/** «Agrega una pantalla de registro», «implementa un módulo de pagos»; no «agrega el botón al menú» (eso cambia lo que hay). */
export function pideFuncionNueva(texto: string): boolean {
  const t = plano(texto);
  const verbo = VERBO_FUNCION.exec(t);
  return !!verbo && FUNCION.test(t.slice(verbo.index));
}

/**
 * Con el método activo en el proyecto y ninguno en curso: ¿este mensaje del usuario empieza uno? Con «Siempre» (decidido el
 * 2026-12-30, P038 6a) solo lo nuevo: un proyecto o una función; las mejoras y cambios de lo que ya existe van directo.
 */
export function debeEmpezar(cuando: Cuando, texto: string): boolean {
  if (cuando === 'apagado' || esDeApp(texto)) return false;
  if (pideCrear(texto)) return true;
  return cuando !== 'al-crear' && !esPequeno(texto) && pideFuncionNueva(texto);
}

/* ---------- Carpetas y archivos ---------- */

const VACIAS = new Set(
  'a al algo alguna alguno con crea creame crear de del desde el en es esta este hacer haz hazme la las lo los me mi mis muy necesito para por porfa favor que quiero quisiera se sea su sus te tu un una unas unos y o construye desarrolla programa disena implementa genera monta arma anade agrega escribe nueva nuevo nuevas nuevos cero gustaria empieza empecemos tipo cosa'.split(' '),
);

/** «Crea una app de notas con recordatorios» → «app-notas-recordatorios» (como mucho 4 palabras y 40 letras). */
export function nombreCarpeta(texto: string): string {
  const palabras = plano(texto)
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .split(/[\s-]+/)
    .filter((p) => p && !VACIAS.has(p) && p.length > 1);
  const slug = palabras.slice(0, 4).join('-').slice(0, 40).replace(/-+$/, '');
  return slug || 'proyecto';
}

/** Siguiente carpeta libre dentro de `specs/`, numerada como en Spec Kit: «specs/003-app-notas». */
export function siguienteCarpeta(existentes: readonly string[], texto: string): string {
  const max = existentes.reduce((m, n) => {
    const k = /^(\d{3,})-/.exec(n);
    return k ? Math.max(m, Number(k[1])) : m;
  }, 0);
  return `specs/${String(max + 1).padStart(3, '0')}-${nombreCarpeta(texto)}`;
}

export const CONSTITUCION = '.specify/memory/constitution.md';
export const rutas = (carpeta: string) => ({ spec: `${carpeta}/spec.md`, plan: `${carpeta}/plan.md`, tareas: `${carpeta}/tasks.md`, constitucion: CONSTITUCION });

/* ---------- Avance (casillas de tasks.md) ---------- */

export interface Avance {
  hechas: number;
  total: number;
  /** La primera tarea sin marcar, sin la casilla (recortada). */
  siguiente: string | null;
}

/** Cuenta las casillas «- [ ]» y «- [x]» (también «*», «+» y «1.»), fuera de los bloques de código. */
export function avanceDeTareas(md: string): Avance {
  let hechas = 0;
  let total = 0;
  let siguiente: string | null = null;
  let codigo = false;
  for (const linea of md.split(/\r?\n/)) {
    if (/^\s*(?:```|~~~)/.test(linea)) {
      codigo = !codigo;
      continue;
    }
    if (codigo) continue;
    const m = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s*(.*)$/.exec(linea);
    if (!m) continue;
    total++;
    if (m[1] !== ' ') hechas++;
    else if (siguiente === null) siguiente = m[2]!.trim().slice(0, 120) || null;
  }
  return { hechas, total, siguiente };
}

export const textoAvance = (a: Avance | null | undefined): string => (a && a.total ? `${a.hechas}/${a.total} tareas` : '');

/* ---------- Textos de cada fase (propios, en español) ---------- */

interface Envolver {
  fase: Fase;
  carpeta: string;
  paradas: Paradas;
  /** Lo que escribió el usuario (o el texto automático de la app). */
  texto: string;
  /** Modelos locales (contexto corto): la versión de ≈ 1 KB. */
  compacto: boolean;
  /** Primera tarea sin marcar, si se sabe. */
  siguiente?: string | null;
}

/** Los modelos de contexto corto reciben la versión compacta: el Agente local (teléfono o Mi PC). */
export const esCompacto = (agente: string): boolean => agente === 'local';

const numero = (fase: Fase) => (fase === 'hecho' ? 5 : FASES.indexOf(fase) + 1);

function faseCompleta(o: Envolver): string {
  const r = rutas(o.carpeta);
  const sig = o.siguiente ? ` (ahora: «${o.siguiente}»)` : '';
  switch (o.fase) {
    case 'idea':
      return [
        `Fase Idea: convierte el pedido en ${r.spec} con estas secciones: Resumen; Para quién; Historias de usuario («como…, quiero…, para…»); Requisitos numerados (R1, R2…) que se puedan comprobar; Criterios de aceptación; Fuera del alcance; Dudas abiertas.`,
        'Describe qué se quiere y por qué, no cómo: no elijas tecnología ni escribas código todavía.',
        o.paradas === 'esperar'
          ? 'Al final, haz hasta 5 preguntas concretas sobre lo que no esté claro, en un bloque ```preguntas``` (cada una «1. ¿…?», con «(varias)» si admite más de una, sus opciones debajo «- …» y la que recomiendas marcada «(recomendada)»): la app las muestra para contestar tocando. Después espera mis respuestas.'
          : 'No me preguntes: donde haya dudas, elige lo más razonable y anótalo en una sección «Suposiciones».',
      ].join('\n');
    case 'aclarar':
      return o.paradas === 'esperar'
        ? `Fase Aclarar: incorpora mis respuestas a ${r.spec} (sección «Aclaraciones») y quita de «Dudas abiertas» lo resuelto. Si aún falta algo importante, haz como mucho 3 preguntas más, en un bloque \`\`\`preguntas\`\`\` con la opción recomendada marcada; si no, dime en una línea que la especificación está lista para el Plan. No escribas código.`
        : `Fase Aclarar: relee ${r.spec}, resuelve tú las dudas abiertas con la opción más razonable y anótalas en «Aclaraciones» como suposiciones. No preguntes ni escribas código.`;
    case 'plan':
      return [
        `Fase Plan: escribe ${r.plan} a partir de ${r.spec}: enfoque técnico y por qué; tecnologías (las que ya usa el proyecto, salvo una razón fuerte); archivos que se crean o cambian; datos y estados; cómo se va a probar; riesgos.`,
        `Además crea ${vistaPreviaDe(o.carpeta)}: una maqueta de cómo se verá el resultado final (las pantallas con datos de ejemplo; si el cambio no se ve, un «antes y después» corto), en una sola página HTML con su CSS dentro y sin recursos de internet.`,
        'Cumple la constitución y, si algo la contradice, dilo. No escribas código todavía. Termina con un resumen del plan de 3 a 5 líneas en el chat y un bloque ```vista-previa``` con la ruta de la maqueta.',
      ].join('\n');
    case 'tareas':
      return [
        `Fase Tareas: escribe ${r.tareas} a partir de ${r.spec} y ${r.plan}: tareas pequeñas y en orden, una por línea con el formato «- [ ] T001 Qué hacer (archivo)», agrupadas en Preparación, Núcleo, Pruebas y Cierre.`,
        'Marca con [P] las que se pueden hacer en paralelo. No escribas código todavía.',
      ].join('\n');
    case 'hacer':
      return [
        `Fase Hacer: implementa las tareas de ${r.tareas} en orden, desde la primera sin marcar${sig}.`,
        'Al terminar cada una, compruébala (pruebas, compilador o ejecutándola) y márcala «- [x]» en ese momento, no al final.',
        `Si una tarea falla o falta información, detente y explica qué pasa. Si no existe ${r.tareas}, trabaja a partir de ${r.spec} y ${r.plan} (o del pedido) y créalo con lo hecho y lo que falte.`,
        'Al final, di cuántas tareas quedan.',
      ].join('\n');
    case 'hecho':
      return `El método terminó: todas las tareas de ${r.tareas} están marcadas. Atiende el mensaje y, si cambia algo de lo construido, actualiza ${r.spec}, ${r.plan} o ${r.tareas}.`;
  }
}

function faseCompacta(o: Envolver): string {
  const r = rutas(o.carpeta);
  switch (o.fase) {
    case 'idea':
      return `Escribe ${r.spec}: resumen, requisitos R1…, criterios de aceptación, fuera del alcance, dudas. Qué y por qué, sin código. ${o.paradas === 'esperar' ? 'Al final haz hasta 3 preguntas en un bloque ```preguntas``` («1. ¿…?», opciones «- …», una «(recomendada)») y espera.' : 'No preguntes: anota tus suposiciones.'}`;
    case 'aclarar':
      return o.paradas === 'esperar'
        ? `Añade mis respuestas a ${r.spec} («Aclaraciones»). Si falta algo, como mucho 2 preguntas; si no, di que está listo. Sin código.`
        : `Resuelve tú las dudas de ${r.spec} y anótalas en «Aclaraciones». Sin preguntas ni código.`;
    case 'plan':
      return `Escribe ${r.plan}: enfoque, tecnologías del proyecto, archivos, pruebas, riesgos. Sin código. Resume en 3 líneas. Crea ${vistaPreviaDe(o.carpeta)}: maqueta HTML simple del resultado, y pon su ruta en un bloque \`\`\`vista-previa.`;
    case 'tareas':
      return `Escribe ${r.tareas}: tareas pequeñas en orden, una por línea: «- [ ] T001 Qué hacer (archivo)». Sin código.`;
    case 'hacer':
      return `Haz las tareas de ${r.tareas} en orden${o.siguiente ? ` (ahora: «${o.siguiente.slice(0, 80)}»)` : ''}. Comprueba cada una y márcala «- [x]» al terminarla. Si algo falla, detente y explica.`;
    case 'hecho':
      return `Método terminado. Si cambias algo, actualiza ${r.spec}, ${r.plan} o ${r.tareas}.`;
  }
}

/** Lo común a todas las fases (versión completa). */
function comun(carpeta: string): string {
  const r = rutas(carpeta);
  return [
    'Trabajas con un método por fases (Idea → Aclarar → Plan → Tareas → Hacer). La app lleva la fase; tú escribes los archivos en español y en Markdown, dentro del proyecto:',
    `- ${r.spec}: qué se quiere y por qué.`,
    `- ${r.plan}: cómo se hará.`,
    `- ${r.tareas}: las tareas, con casillas «- [ ]».`,
    `- ${r.constitucion}: los principios del proyecto. Léela y respétala; si no existe, créala breve (5 a 8 principios sacados del proyecto y del pedido).`,
    'Haz solo lo de esta fase y no te adelantes; si mi mensaje pide otra cosa, atiéndelo sin perder la fase.',
  ].join('\n');
}

/** El texto de la fase sin el mensaje (para mostrarlo o medirlo). */
export function instruccionFase(o: Omit<Envolver, 'texto'>): string {
  if (o.compacto) return `[Método PyroHorns · fase ${FASE_NOMBRE[o.fase]} · ${o.carpeta}] En español. Respeta ${CONSTITUCION} (créala breve si falta). ${faseCompacta({ ...o, texto: '' })}`;
  return `[Método de proyecto de PyroHorns · fase ${numero(o.fase)} de 5: ${FASE_NOMBRE[o.fase]} · carpeta ${o.carpeta}]\n${comun(o.carpeta)}\n\n${faseCompleta({ ...o, texto: '' })}`;
}

/** El mensaje que recibe el agente: la instrucción de la fase y, al final, lo que escribió el usuario (en el chat solo se ve esto último). */
export const envolver = (o: Envolver): string => `${instruccionFase(o)}\n\n[Mensaje del usuario:]\n${o.texto}`;

/** Tope de la versión compacta (sin el mensaje del usuario). */
export const COMPACTO_MAX = 1000;

/* ---------- Transiciones ---------- */

/** Lo que la app escribe en el chat cuando avanza sola o por un botón (el agente recibe además la instrucción de la fase). */
export const mensajeAuto = {
  aprobado: (fase: Fase) => `${AUTO} Aprobado. Sigue con la fase ${FASE_NOMBRE[fase]}.`,
  sigue: (fase: Fase) => `${AUTO} Sigue con la fase ${FASE_NOMBRE[fase]}.`,
  tareas: `${AUTO} Sigue con las tareas que faltan.`,
  saltar: `${AUTO} Salta al código: hazlo ya, sin más fases.`,
};

export interface Paso {
  fase: Fase;
  /** Texto a enviar como siguiente turno (null: se espera al usuario). */
  enviar: string | null;
}

/** «Aprobar y seguir»: la fase siguiente y su mensaje. En Hacer, sigue con las tareas que faltan. Null si ya terminó. */
export function aprobar(fase: Fase): Paso | null {
  if (fase === 'hecho') return null;
  if (fase === 'hacer') return { fase: 'hacer', enviar: mensajeAuto.tareas };
  const next = FASES[FASES.indexOf(fase) + 1]!;
  return { fase: next, enviar: mensajeAuto.aprobado(next) };
}

/** «Volver»: la fase anterior, sin enviar nada (lo siguiente que escribas va con su instrucción). Null en Idea. */
export function volver(fase: Fase): Fase | null {
  if (fase === 'hecho') return 'hacer';
  const i = FASES.indexOf(fase);
  return i > 0 ? FASES[i - 1]! : null;
}

/** «Saltar al código»: directo a Hacer. */
export const saltar = (): Paso => ({ fase: 'hacer', enviar: mensajeAuto.saltar });

/** Cuántas veces seguidas sigue solo con las tareas en Hacer (si cada vez avanza): evita dar vueltas sin fin. */
export const MAX_SEGUIDOS = 8;

export interface FinDeTurno extends Paso {
  seguidos: number;
  /** Con «Seguido y avisar»: avisar al celular que terminó o que se detuvo. */
  aviso: 'hecho' | 'detenido' | null;
}

/**
 * Terminó bien un turno del método en `fase`: qué fase queda y si la app manda sola el siguiente turno. Con «Esperar mi
 * aprobación» se detiene tras Aclarar, tras el Plan y tras Tareas (P038 6b: ver la lista antes del código); Hacer sigue
 * mientras avance.
 */
export function trasTurno(o: { fase: Fase; paradas: Paradas; avance: Avance | null; hechasAntes: number; seguidos: number; archivo?: boolean }): FinDeTurno {
  const seguido = o.paradas === 'seguido';
  const quieto = (fase: Fase, detenido = false): FinDeTurno => ({ fase, enviar: null, seguidos: o.seguidos, aviso: detenido && seguido ? 'detenido' : null });
  const pasa = (fase: Fase): FinDeTurno => ({ fase, enviar: mensajeAuto.sigue(fase), seguidos: 0, aviso: null });
  // Si el agente no escribió el archivo de la fase (spec.md en Idea, plan.md en Plan), no se avanza en falso: se queda y avisa.
  if (o.archivo === false && (o.fase === 'idea' || o.fase === 'plan')) return quieto(o.fase, true);
  switch (o.fase) {
    case 'idea':
      // Las preguntas ya están en el chat: con «Esperar» se pasa a Aclarar y se esperan las respuestas.
      return seguido ? pasa('aclarar') : quieto('aclarar');
    case 'aclarar':
      return seguido ? pasa('plan') : quieto('aclarar');
    case 'plan':
      return seguido ? pasa('tareas') : quieto('plan');
    case 'tareas':
      if (!o.avance || o.avance.total === 0) return quieto('tareas', true);
      return seguido ? pasa('hacer') : quieto('tareas');
    case 'hacer': {
      const a = o.avance;
      if (a && a.total > 0 && a.hechas >= a.total) return { fase: 'hecho', enviar: null, seguidos: 0, aviso: seguido ? 'hecho' : null };
      if (a && a.total > 0 && a.hechas > o.hechasAntes && o.seguidos < MAX_SEGUIDOS) return { fase: 'hacer', enviar: mensajeAuto.tareas, seguidos: o.seguidos + 1, aviso: null };
      return quieto('hacer', true);
    }
    case 'hecho':
      return quieto('hecho');
  }
}

/** Qué hacer ahora, en palabras, para la franja. */
export function pista(fase: Fase, paradas: Paradas, avance: Avance | null, specEscrita: boolean | null = null): string {
  switch (fase) {
    case 'idea':
      // Quieto en Idea: si spec.md ya está (volvió desde Aclarar), se aprueba; si no, falta que el agente lo escriba.
      return specEscrita
        ? 'La especificación (spec.md) está escrita: pide cambios en el chat o pulsa «Aprobar y seguir».'
        : 'No encontré spec.md: pídele al agente que lo escriba, o pulsa «Aprobar y seguir» si ya está.';
    case 'aclarar':
      return paradas === 'esperar' ? 'Contesta sus preguntas en el chat y, cuando esté claro, pulsa «Aprobar y seguir».' : 'El agente resuelve las dudas solo.';
    case 'plan':
      return paradas === 'esperar' ? 'Revisa el plan (plan.md) y su vista previa: pide cambios en el chat o apruébalo. Si no aparece plan.md, pídele que lo escriba.' : 'El agente escribe el plan (plan.md).';
    case 'tareas':
      return avance?.total
        ? paradas === 'esperar'
          ? `Revisa las ${avance.total} tareas (tasks.md): pide cambios en el chat o pulsa «Aprobar y seguir» para empezar a hacerlas.`
          : 'Tareas listas: empieza a hacerlas.'
        : 'El agente divide el plan en tareas (tasks.md).';
    case 'hacer':
      return avance?.total ? `Haciendo las tareas · ${textoAvance(avance)}${avance.siguiente ? ` · ahora: ${avance.siguiente}` : ''}` : 'Haciendo el trabajo.';
    case 'hecho':
      return avance?.total ? `Terminado · ${textoAvance(avance)}.` : 'Terminado.';
  }
}

/** El aviso al celular con «Seguido y avisar». */
export function avisoFin(aviso: 'hecho' | 'detenido', nombre: string, fase: Fase, avance: Avance | null): { title: string; text: string } {
  if (aviso === 'hecho') return { title: `Método terminado · ${nombre}`, text: avance?.total ? `Listas las ${avance.total} tareas.` : 'Todas las fases terminaron.' };
  return {
    title: `El método se detuvo · ${nombre}`,
    text: `Quedó en la fase ${FASE_NOMBRE[fase]}${avance?.total ? ` con ${textoAvance(avance)}` : ''}. Ábrelo para ver qué pasó.`,
  };
}

/* ---------- Spec Kit real (opcional, desde la Terminal) ---------- */

export const SPEC_KIT_VERSION = '1.5.1';

/** La integración de Spec Kit de cada agente del Taller; Nube y Agente local no tienen: solo la estructura común. */
export function integracionSpecKit(agente: string): string {
  return ['claude', 'codex', 'opencode', 'agy', 'dsh'].includes(agente) ? agente : 'none';
}

const cita = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * La línea que se deja escrita (sin Intro) en la terminal de Debian: instala `specify-cli` con pipx si falta y lo inicia en el
 * proyecto. Sin `--force`: si la carpeta tiene archivos, Spec Kit pregunta antes de mezclar.
 */
export function specKitComando(rutaProyecto: string, agente: string): string {
  return (
    `export PATH="$HOME/.local/bin:$PATH"; command -v specify >/dev/null 2>&1 || { command -v pipx >/dev/null 2>&1 || { apt-get update && apt-get install -y pipx; }; pipx install specify-cli==${SPEC_KIT_VERSION}; }; ` +
    `cd ${cita(rutaProyecto)} && specify init --here --integration ${integracionSpecKit(agente)}`
  );
}
