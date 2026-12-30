/**
 * Varios chats en un solo PDF (P041): portada, índice y un capítulo por conversación, de dos formas.
 *  - «Tal cual» (sin IA): las preguntas en un recuadro y las respuestas con sus tablas, tarjetas, gráficos y diagramas (`cuerpoHtml`).
 *  - «Apunte didáctico» (con IA): un modelo reescribe cada conversación como apunte de estudio (en pocas palabras, conceptos clave,
 *    pasos, ojo, qué hacer ahora y preguntas de repaso) con los bloques que la app ya dibuja. Las conversaciones largas se resumen
 *    por partes según el contexto del modelo; si un chat falla, su capítulo sale «tal cual» con una nota y el resto sigue.
 * Puro: quien llama da la función que escribe con el modelo (`longAnswer`) y convierte el HTML en PDF (`exportArtifactPdf`).
 */
import type { Message } from '@/types/chat';
import { FORMATOS_RICOS } from './bloques-ricos';
import { CSS_RESPUESTA, cuerpoHtml, esc } from './respuesta-pdf';

export type FormaPdf = 'apunte' | 'tal-cual';

export type MensajePdf = Pick<Message, 'role' | 'content'> & Partial<Pick<Message, 'id' | 'status' | 'web'>>;

export interface ChatPdf {
  titulo: string;
  /** Cuándo empezó (milisegundos). */
  fecha: number;
  mensajes: MensajePdf[];
}

export interface Capitulo {
  titulo: string;
  fecha: number;
  preguntas: number;
  /** Cómo salió de verdad: un apunte que falló sale «tal cual». */
  forma: FormaPdf;
  html: string;
  /** Aviso sobre el capítulo (falló el apunte, se resumió por partes…). */
  nota?: string;
}

/** Lo que vale la pena llevar al PDF: con texto, sin los errores ni las respuestas que no llegaron a escribirse. */
export const mensajesUtiles = <M extends MensajePdf>(ms: readonly M[]): M[] => ms.filter((m) => m.content.trim() && m.status !== 'error' && m.status !== 'thinking');

export const fechaLarga = (ms: number): string => new Date(ms).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/* ---------- Tal cual ---------- */

function fuentes(m: MensajePdf): string {
  const s = m.web?.sources ?? [];
  return s.length ? `<div class="fuentes"><strong>Fuentes:</strong> ${s.map((f) => `<a href="${esc(f.url)}">${esc(f.title || f.url)}</a>`).join(' · ')}</div>` : '';
}

/** Un chat tal cual: cada pregunta en su recuadro y debajo la respuesta con sus bloques dibujados. */
export function capituloTalCual(chat: ChatPdf, nota?: string): Capitulo {
  const ms = mensajesUtiles(chat.mensajes);
  const html = ms.length
    ? ms
        .map((m) =>
          m.role === 'user'
            ? `<div class="pregunta"><div class="quien">❓ Pregunta</div>${cuerpoHtml(m.content.trim())}</div>`
            : `<div class="respuesta">${cuerpoHtml(m.content.trim())}${fuentes(m)}</div>`,
        )
        .join('\n')
    : '<p class="sub">Esta conversación no tiene mensajes con texto.</p>';
  return { titulo: chat.titulo, fecha: chat.fecha, preguntas: ms.filter((m) => m.role === 'user').length, forma: 'tal-cual', html, ...(nota ? { nota } : {}) };
}

/* ---------- Apunte didáctico: lo que se le pide al modelo ---------- */

/** Las secciones del apunte, en orden (los títulos que se le piden al modelo y que el PDF reconoce para sus recuadros). */
export const SECCIONES_APUNTE = ['En pocas palabras', 'Conceptos clave', 'Paso a paso', 'Ojo', 'Qué hacer ahora', 'Preguntas de repaso'] as const;

/** La regla que no se negocia: nada que no esté en la conversación. */
export const REGLA_NO_INVENTAR =
  'Usa SOLO lo que está en la conversación. No inventes datos, cifras, nombres, fechas, enlaces, comandos ni pasos que no aparezcan; si algo quedó sin resolver o sin confirmar, dilo así.';

/** El pedido del apunte de un chat (o de las notas de un chat largo, ya resumido por partes). */
export function promptApunte(o: { titulo: string; material: string; deNotas?: boolean }): string {
  const origen = o.deNotas
    ? `Notas tomadas, en orden, de una conversación larga sobre «${o.titulo}»:`
    : `Conversación sobre «${o.titulo}» (P: lo que preguntó la persona; R: lo que se le respondió):`;
  return (
    `Convierte esto en un apunte de estudio claro, didáctico y práctico, en español y en Markdown.\n\n${origen}\n"""\n${o.material}\n"""\n\n` +
    'Reglas:\n' +
    `- ${REGLA_NO_INVENTAR}\n` +
    '- Sin saludos ni idas y vueltas, sin «como dijiste» ni «en esta conversación»: escribe el contenido directo, como un buen apunte. Si algo se corrigió en el camino, deja solo la versión final.\n' +
    '- Frases cortas, **negrita** en las palabras clave y explica cada término técnico la primera vez que aparece.\n\n' +
    'Estructura (usa estos títulos con «## », en este orden; omite una sección solo si no hay nada para ella):\n' +
    `## ${SECCIONES_APUNTE[0]}\n2 a 4 frases con lo esencial.\n` +
    `## ${SECCIONES_APUNTE[1]}\nLista «- **Concepto:** explicación breve».\n` +
    `## ${SECCIONES_APUNTE[2]}\nSi hubo un procedimiento, pasos numerados (o un bloque \`\`\`lista\`\`\` para ir marcando).\n` +
    `## ${SECCIONES_APUNTE[3]}\nErrores comunes, límites o advertencias que salieron.\n` +
    `## ${SECCIONES_APUNTE[4]}\n3 a 5 próximos pasos concretos y accionables que se desprendan de lo conversado (proactivo: qué haría la persona mañana).\n` +
    `## ${SECCIONES_APUNTE[5]}\n3 a 5 preguntas numeradas para comprobar lo aprendido; después, un bloque \`\`\`detalles\`\`\` cuya primera línea sea «Respuestas» y debajo las respuestas numeradas.\n\n` +
    'Donde ayude a entender (no por adorno), usa diagramas, gráficos (solo con cifras que aparecen), líneas de tiempo o tablas comparativas.' +
    FORMATOS_RICOS +
    '\nPara destacar una idea suelta usa una cita que empiece con «> 💡» (idea clave) o «> ⚠️» (cuidado).\n' +
    'Responde solo con el apunte, sin introducción ni comentario final.'
  );
}

/** El pedido de notas de una parte de un chat largo (se juntan después en un solo apunte). */
export function promptNotas(o: { titulo: string; material: string; parte: number; partes: number; palabras: number }): string {
  return (
    `Parte ${o.parte} de ${o.partes} de una conversación larga sobre «${o.titulo}» (P: lo que preguntó la persona; R: lo que se le respondió):\n"""\n${o.material}\n"""\n\n` +
    `Saca notas de estudio en Markdown, en orden: lista de explicaciones, pasos, cifras, comandos, nombres y advertencias que aparecen, sin perder los datos concretos. ${REGLA_NO_INVENTAR} ` +
    `Sin saludos ni introducción. Máximo unas ${o.palabras} palabras.`
  );
}

/* ---------- Cuánto cabe ---------- */

/** Cuánto texto de la conversación (caracteres) cabe en cada pedido y cuánto se deja escribir al modelo, según su contexto en tokens. */
export function presupuestoApunte(contextoTokens: number): { material: number; salida: number } {
  const ctx = Math.max(2048, contextoTokens);
  const salida = Math.min(2600, Math.floor(ctx * 0.35));
  // 1300 tokens para las instrucciones (el pedido sin la conversación mide ≈ 2800 caracteres); 3,2 caracteres por token en español (`context.ts`). Tope para no mandar libros enteros.
  const material = Math.min(40_000, Math.max(2000, Math.floor((ctx - salida - 1300) * 3.2)));
  return { material, salida: Math.round(salida * 3.2) };
}

/** El mayor largo por mensaje con el que todos juntos no pasan de `total` (recorta primero los más largos). */
export function limiteParejo(largos: readonly number[], total: number): number {
  if (largos.reduce((a, b) => a + b, 0) <= total) return Math.max(0, ...largos);
  let bajo = 0;
  let alto = Math.max(...largos);
  while (bajo < alto) {
    const medio = Math.ceil((bajo + alto) / 2);
    if (largos.reduce((a, b) => a + Math.min(b, medio), 0) <= total) bajo = medio;
    else alto = medio - 1;
  }
  return bajo;
}

const recortar = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, Math.max(0, max - 4)).trimEnd()} […]`);

/** Junta piezas en partes que no pasan de `tope`; una pieza más larga que el tope se parte. */
export function partir(piezas: readonly string[], tope: number): string[] {
  const out: string[] = [];
  let actual = '';
  for (const p of piezas) {
    const trozos = p.length <= tope ? [p] : Array.from({ length: Math.ceil(p.length / tope) }, (_, i) => p.slice(i * tope, (i + 1) * tope));
    for (const trozo of trozos) {
      if (actual && actual.length + 2 + trozo.length > tope) {
        out.push(actual);
        actual = '';
      }
      actual = actual ? `${actual}\n\n${trozo}` : trozo;
    }
  }
  if (actual) out.push(actual);
  return out;
}

/**
 * Cómo se manda un chat al modelo: en un solo pedido si cabe; si no, en partes (como mucho `maxPartes`, recortando antes lo más largo
 * de cada mensaje si hace falta).
 */
export function planApunte(mensajes: readonly MensajePdf[], presupuesto: number, maxPartes = 6): { partes: string[]; recortado: boolean } {
  const piezas = mensajesUtiles(mensajes).map((m) => `${m.role === 'user' ? 'P' : 'R'}: ${m.content.trim()}`);
  const total = piezas.reduce((n, p) => n + p.length + 2, 0);
  if (total <= presupuesto) return { partes: piezas.length ? [piezas.join('\n\n')] : [], recortado: false };
  if (total <= presupuesto * maxPartes * 0.8) return { partes: partir(piezas, presupuesto), recortado: false };
  const tope = limiteParejo(piezas.map((p) => p.length), Math.floor(presupuesto * maxPartes * 0.8) - piezas.length * 8);
  return { partes: partir(piezas.map((p) => recortar(p, Math.max(200, tope))), presupuesto), recortado: true };
}

/** Lo que escribió el modelo, sin su razonamiento, sin el bloque que a veces lo envuelve y sin la frase de presentación. '' si no sirve. */
export function limpiarApunte(raw: string | null | undefined): string {
  let t = (raw ?? '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
  const envuelto = t.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (envuelto) t = envuelto[1]!.trim();
  t = t.replace(/^(aqu[ií] (tienes|est[aá])|claro[,!.]|por supuesto)[^\n]*\n+/i, '').trim();
  return t.length >= 80 ? t : '';
}

/* ---------- Apunte didáctico: cómo se dibuja ---------- */

const TIPOS_SECCION: readonly { re: RegExp; clase: string; icono: string }[] = [
  { re: /^(en pocas palabras|resumen)/, clase: 'resumen', icono: '💡' },
  { re: /^(conceptos? clave|ideas? clave)/, clase: 'clave', icono: '🔑' },
  { re: /^(paso a paso|pasos)/, clase: 'pasos', icono: '🪜' },
  { re: /^(ojo|cuidado|errores|advertencias)/, clase: 'ojo', icono: '⚠️' },
  { re: /^(que hacer ahora|proximos pasos)/, clase: 'accion', icono: '✅' },
  { re: /^(preguntas de repaso|repaso|autoevaluacion)/, clase: 'repaso', icono: '❓' },
];

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .toLowerCase();

/** El tipo de recuadro de una sección del apunte por su título; null si es una sección normal. */
export function tipoDeSeccion(titulo: string): { clase: string; icono: string } | null {
  const t = plano(titulo);
  return TIPOS_SECCION.find((s) => s.re.test(t)) ?? null;
}

/** El apunte en HTML: cada sección conocida («## En pocas palabras», «## Ojo»…) en su recuadro; lo demás, como una respuesta. */
export function apunteHtml(markdown: string): string {
  const secciones: { titulo: string | null; lineas: string[] }[] = [{ titulo: null, lineas: [] }];
  let enCodigo = false;
  for (const linea of markdown.split('\n')) {
    if (/^\s*```/.test(linea)) enCodigo = !enCodigo;
    const h = !enCodigo && linea.match(/^##\s+(.+?)\s*#*\s*$/);
    if (h) secciones.push({ titulo: h[1]!.replace(/[*_`]/g, '').trim(), lineas: [] });
    else secciones[secciones.length - 1]!.lineas.push(linea);
  }
  return secciones
    .map(({ titulo, lineas }) => {
      const cuerpo = cuerpoHtml(lineas.join('\n').trim());
      if (titulo === null) return cuerpo;
      const tipo = tipoDeSeccion(titulo);
      const limpio = titulo.replace(/^[^\p{L}\p{N}]+/u, '');
      return tipo
        ? `<section class="caja caja-${tipo.clase}"><h3 class="caja-t">${tipo.icono} ${esc(limpio)}</h3>${cuerpo}</section>`
        : `<h3>${esc(limpio)}</h3>${cuerpo}`;
    })
    .join('\n');
}

/* ---------- Apunte didáctico: el recorrido ---------- */

export interface OpcionesApunte {
  /** Escribe con el modelo (en la app, `longAnswer`); null o '' cuenta como fallo de ese capítulo. */
  escribir: (prompt: string, maxCaracteres: number) => Promise<string | null>;
  /** Contexto del modelo, en tokens. */
  contexto: number;
  signal?: AbortSignal;
  progreso?: (texto: string) => void;
}

export class Cancelado extends Error {
  constructor() {
    super('Cancelado');
    this.name = 'Cancelado';
  }
}

const motivo = (e: unknown) => {
  const t = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').trim();
  return t.length > 120 ? `${t.slice(0, 117)}…` : t || 'error desconocido';
};

async function apunteDeUnChat(chat: ChatPdf, o: OpcionesApunte, etiqueta: string): Promise<Capitulo> {
  const { material, salida } = presupuestoApunte(o.contexto);
  const plan = planApunte(chat.mensajes, material);
  if (!plan.partes.length) return capituloTalCual(chat);
  const escribir = async (prompt: string, max: number) => {
    const out = await o.escribir(prompt, max);
    if (o.signal?.aborted) throw new Cancelado();
    return out;
  };
  let texto: string;
  if (plan.partes.length === 1) texto = plan.partes[0]!;
  else {
    const notas: string[] = [];
    // Las notas de todas las partes juntas tienen que caber después en un solo pedido.
    const porParte = Math.min(salida, Math.floor(material / plan.partes.length));
    for (const [k, parte] of plan.partes.entries()) {
      o.progreso?.(`${etiqueta} · parte ${k + 1} de ${plan.partes.length}…`);
      const nota = (await escribir(promptNotas({ titulo: chat.titulo, material: parte, parte: k + 1, partes: plan.partes.length, palabras: Math.max(80, Math.round(porParte / 6.5)) }), porParte))?.replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
      if (!nota) throw new Error(`el modelo no devolvió notas de la parte ${k + 1}`);
      notas.push(recortar(nota, porParte));
    }
    texto = notas.join('\n\n');
    o.progreso?.(`${etiqueta} · juntando las partes…`);
  }
  const md = limpiarApunte(await escribir(promptApunte({ titulo: chat.titulo, material: texto, deNotas: plan.partes.length > 1 }), salida));
  if (!md) throw new Error('el modelo no devolvió un apunte');
  const avisos = [plan.partes.length > 1 ? `conversación larga: se resumió en ${plan.partes.length} partes` : '', plan.recortado ? 'se recortaron los mensajes más largos' : ''].filter(Boolean);
  const preguntas = mensajesUtiles(chat.mensajes).filter((m) => m.role === 'user').length;
  return { titulo: chat.titulo, fecha: chat.fecha, preguntas, forma: 'apunte', html: apunteHtml(md), ...(avisos.length ? { nota: `Apunte hecho con IA (${avisos.join('; ')}).` } : {}) };
}

/** Un capítulo de apunte por chat; el que falla sale «tal cual» con una nota. Cancelar lanza `Cancelado` (no se arma el PDF). */
export async function capitulosApunte(chats: readonly ChatPdf[], o: OpcionesApunte): Promise<Capitulo[]> {
  const out: Capitulo[] = [];
  for (const [i, chat] of chats.entries()) {
    if (o.signal?.aborted) throw new Cancelado();
    const etiqueta = `Preparando ${i + 1} de ${chats.length}`;
    o.progreso?.(`${etiqueta}…`);
    try {
      out.push(await apunteDeUnChat(chat, o, etiqueta));
    } catch (e) {
      if (e instanceof Cancelado || o.signal?.aborted) throw new Cancelado();
      out.push(capituloTalCual(chat, `No se pudo preparar el apunte (${motivo(e)}); este capítulo va tal cual.`));
    }
  }
  return out;
}

/* ---------- El documento ---------- */

const CSS_DOCUMENTO = `
    .portada { padding-top: 60px; page-break-after: always; }
    .portada .tag { color: #E8590C; font-weight: 700; letter-spacing: 2px; font-size: 11px; text-transform: uppercase; }
    .portada h1 { font-family: Georgia, 'Times New Roman', serif; font-size: 30px; line-height: 1.2; margin: 14px 0 8px; }
    .portada .meta { color: #6b6b6b; font-size: 12.5px; } .portada .barra { height: 5px; background: #E8590C; margin-top: 18px; border-radius: 3px; }
    .portada .forma { margin-top: 26px; font-size: 12px; color: #555; }
    .indice { page-break-after: always; } .indice h2 { font-family: Georgia, serif; font-size: 22px; }
    .indice ol { padding-left: 20px; } .indice li { margin: 8px 0; font-size: 13.5px; } .indice a { color: #1d1c1a; text-decoration: none; }
    .capitulo { page-break-before: always; } .capitulo:first-of-type { page-break-before: auto; }
    .cap-num { color: #E8590C; font-weight: 700; letter-spacing: 1.5px; font-size: 10.5px; text-transform: uppercase; }
    .cap-t { font-family: Georgia, 'Times New Roman', serif; font-size: 22px; margin: 4px 0 2px; border-bottom: 2px solid #f0e6df; padding-bottom: 6px; }
    .aviso { background: #f6f3f0; border-radius: 6px; padding: 6px 10px; font-size: 11px; color: #666; margin: 8px 0; }
    .pregunta { background: #fff4ec; border: 1px solid #f6d3bd; border-left: 4px solid #E8590C; border-radius: 8px; padding: 6px 12px; margin: 16px 0 8px; page-break-inside: avoid; }
    .pregunta p { margin: 4px 0; font-weight: 600; } .quien { font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: #E8590C; font-weight: 700; }
    .respuesta { margin: 0 0 10px; } .fuentes { font-size: 10.5px; color: #777; margin-top: 4px; }
    .caja { border-radius: 10px; padding: 8px 14px; margin: 14px 0; border: 1px solid #e6e1dc; page-break-inside: avoid; }
    .caja-t { margin: 2px 0 6px; font-size: 14px; } .caja p { margin: 5px 0; }
    .caja-resumen { background: #fff6e0; border-color: #f2d48a; } .caja-clave { background: #f4f1ee; }
    .caja-pasos { background: #eef6ff; border-color: #c7defa; } .caja-ojo { background: #fdecea; border-color: #f3c0bb; }
    .caja-accion { background: #e8f6ee; border-color: #b9e3cb; } .caja-repaso { background: #eef2fd; border-color: #c9d5f7; page-break-inside: auto; }
`;

/** El documento entero: portada, índice (con dos o más capítulos) y un capítulo por chat. */
export function documentoPdfHtml(o: { titulo: string; fecha: string; forma: FormaPdf; capitulos: readonly Capitulo[] }): string {
  const n = o.capitulos.length;
  const forma = o.forma === 'apunte' ? '📘 Apunte didáctico, preparado con IA a partir de tus conversaciones' : '📄 Las conversaciones tal cual';
  const indice =
    n > 1
      ? `<nav class="indice"><h2>Índice</h2><ol>${o.capitulos
          .map((c, i) => `<li><a href="#cap-${i + 1}">${esc(c.titulo)}</a> <span class="sub">· ${fechaLarga(c.fecha)} · ${plural(c.preguntas, 'pregunta', 'preguntas')}</span></li>`)
          .join('')}</ol></nav>`
      : '';
  const capitulos = o.capitulos
    .map(
      (c, i) =>
        `<section class="capitulo" id="cap-${i + 1}"><div class="cap-num">Capítulo ${i + 1}</div><h2 class="cap-t">${esc(c.titulo)}</h2>` +
        `<div class="sub">${fechaLarga(c.fecha)} · ${plural(c.preguntas, 'pregunta', 'preguntas')}</div>${c.nota ? `<div class="aviso">${esc(c.nota)}</div>` : ''}\n${c.html}</section>`,
    )
    .join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS_RESPUESTA}${CSS_DOCUMENTO}</style></head><body>
    <div class="portada"><div class="tag">PyroHorns · ${o.forma === 'apunte' ? 'Apuntes' : 'Conversaciones'}</div><h1>${esc(o.titulo)}</h1>
      <div class="meta">${esc(o.fecha)} · ${plural(n, 'conversación', 'conversaciones')}</div><div class="barra"></div><div class="forma">${forma}</div></div>
    ${indice}
    ${capitulos}
    <div class="pie">PyroHorns</div>
  </body></html>`;
}

/** Nombre del archivo que se propone: el título del chat, o «Apuntes · N conversaciones · fecha». */
export function nombreSugerido(titulos: readonly string[], forma: FormaPdf, ahora: number): string {
  if (titulos.length === 1) return `${forma === 'apunte' ? 'Apunte - ' : ''}${titulos[0]!.replace(/[\\/:*?"<>|]+/g, ' ').trim()}`.slice(0, 80);
  return `${forma === 'apunte' ? 'Apuntes' : 'Conversaciones'} - ${titulos.length} chats - ${fechaLarga(ahora)}`;
}
