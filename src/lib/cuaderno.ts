/**
 * Cuadernos como NotebookLM (pedido del 2026-12-12; NotebookLM es cerrado: solo se tomaron ideas): chat con citas numeradas, resumen
 * del cuaderno, guía de cada fuente, informes y audio a dos voces. Puro: prompts y lectura de lo que devuelve el modelo.
 */

export type Style = 'normal' | 'guia' | 'analista' | 'sencillo';
export type Length = 'corta' | 'normal' | 'larga';

export const STYLES: { id: Style; label: string; ask: string }[] = [
  { id: 'normal', label: 'Normal', ask: 'Responde de forma clara y directa.' },
  { id: 'guia', label: 'Guía de estudio', ask: 'Responde como un tutor: explica paso a paso y termina con una pregunta para que el alumno compruebe que entendió.' },
  { id: 'analista', label: 'Analista', ask: 'Responde como un analista: ordena las ideas, señala relaciones, diferencias y vacíos del material.' },
  { id: 'sencillo', label: 'Muy sencillo', ask: 'Responde con palabras simples, como si se lo explicaras a alguien que recién empieza, con un ejemplo corto.' },
];

export const LENGTHS: { id: Length; label: string; ask: string; chars: number }[] = [
  { id: 'corta', label: 'Corta', ask: 'Máximo 3 frases.', chars: 700 },
  { id: 'normal', label: 'Normal', ask: 'Entre 4 y 8 frases.', chars: 1400 },
  { id: 'larga', label: 'Larga', ask: 'Puedes extenderte, con párrafos o puntos.', chars: 2600 },
];

export interface Passage {
  /** Nombre de la fuente. */
  doc: string;
  text: string;
  /** P061: el documento y la página (de un PDF) para abrirla desde la cita. */
  docId?: string;
  page?: number;
}

/**
 * P061 (A): parecido mínimo para que un fragmento entre en la respuesta del cuaderno. Antes se mandaban siempre los 5 más parecidos,
 * aunque no tuvieran que ver, y el modelo inventaba con ellos. Un poco más bajo que el de las bibliotecas (0,54): aquí la pregunta
 * suele ser corta y la materia es la del propio usuario.
 */
export const MIN_CUADERNO = 0.5;
/** Fragmentos que se buscan: un agente o una nube leen hasta 12; el teléfono, 5. */
export const TOP_CUADERNO = 12;
export const TOP_TELEFONO = 5;

/** Lo que responde el cuaderno cuando nada de las fuentes se parece a la pregunta (sin llamar al modelo). */
export const NO_EN_FUENTES = 'No encontré eso en las fuentes de este cuaderno.';

/** El nombre de la fuente con su página, si se sabe. */
export const fuenteConPagina = (p: Passage): string => (p.page ? `${p.doc}, pág. ${p.page}` : p.doc);

/** Cuánto de cada fragmento se le da al modelo: el contexto del teléfono es corto. */
export const PASSAGE_CHARS = 700;

const clip = (text: string, n = PASSAGE_CHARS) => (text.length > n ? `${text.slice(0, n).trimEnd()}…` : text);

/** La orden de una pregunta al cuaderno: fragmentos numerados, cita obligatoria y «no lo encuentro» si no está. */
export function chatPrompt(question: string, passages: Passage[], style: Style, length: Length): string {
  const body = passages.map((p, i) => `[${i + 1}] (${fuenteConPagina(p)}) ${clip(p.text).replace(/\s+/g, ' ')}`).join('\n\n');
  return (
    `Fragmentos de las fuentes del cuaderno:\n${body}\n\n` +
    `Pregunta: ${question}\n\n` +
    'Responde en español usando SOLO los fragmentos de arriba. Después de cada dato pon el número del fragmento entre corchetes, por ejemplo [1] o [2]. ' +
    'Si los fragmentos no contienen la respuesta, di exactamente «No encuentro eso en tus fuentes.» y nada más. ' +
    `${STYLES.find((s) => s.id === style)!.ask} ${LENGTHS.find((l) => l.id === length)!.ask}`
  );
}

/** P061: si el usuario lo pide tras «no está en tus fuentes», una respuesta con conocimiento general, avisando de que no sale de ellas. */
export function generalPrompt(question: string, style: Style, length: Length): string {
  return (
    `Pregunta: ${question}\n\n` +
    'Las fuentes del cuaderno no hablan de esto. Responde en español con conocimiento general, sin citas ni números entre corchetes, ' +
    'y empieza con «Esto no sale de tus fuentes:». Si no lo sabes con seguridad, dilo. ' +
    `${STYLES.find((s) => s.id === style)!.ask} ${LENGTHS.find((l) => l.id === length)!.ask}`
  );
}

/** Los números citados en una respuesta, sin repetir y en orden de aparición. Solo los que existen. */
export function citedNumbers(answer: string, count: number): number[] {
  const out: number[] = [];
  for (const m of answer.matchAll(/\[(\d{1,2})\]/g)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= count && !out.includes(n)) out.push(n);
  }
  return out;
}

/** Pedazos de una respuesta: texto y citas, para dibujar cada cita como botón. */
export type Piece = { kind: 'text'; text: string } | { kind: 'cite'; n: number };

export function pieces(answer: string, count: number): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of answer.matchAll(/\[(\d{1,2})\]/g)) {
    const n = Number(m[1]);
    if (n < 1 || n > count) continue;
    if (m.index! > last) out.push({ kind: 'text', text: answer.slice(last, m.index) });
    out.push({ kind: 'cite', n });
    last = m.index! + m[0].length;
  }
  if (last < answer.length) out.push({ kind: 'text', text: answer.slice(last) });
  return out;
}

export const NOT_FOUND = 'No encuentro eso en tus fuentes.';

/** Lo que cuenta como pregunta con respuesta en las fuentes: el modelo dijo «no encuentro» o no citó nada. */
export const answered = (answer: string) => !answer.includes('No encuentro eso') && !!answer.trim();

/** Preguntas sueltas de la respuesta del modelo (una por línea, con o sin números y viñetas). */
export function parseQuestions(text: string, max = 4): string[] {
  return text
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .split('\n')
    .map((l) => l.replace(/^[\s\-*\d.)]+/, '').replace(/\*\*/g, '').trim())
    .filter((l) => l.length > 8 && l.length < 140 && /[?¿]/.test(l))
    .map((l) => (l.startsWith('¿') ? l : `¿${l.replace(/\?+$/, '')}?`.replace('¿¿', '¿')))
    .slice(0, max);
}

export function followUpPrompt(question: string, answer: string): string {
  return `Pregunta del alumno: ${question}\nRespuesta: ${answer.slice(0, 700)}\n\nEscribe 3 preguntas de seguimiento que el alumno podría hacer a continuación sobre este material. Una por línea, cada una entre signos ¿?. Sin numerar y sin explicar nada.`;
}

/** El resumen de un cuaderno: de qué trata y qué preguntar. El modelo separa con títulos para poder leerlo. */
export function overviewPrompt(context: string, name: string): string {
  return (
    `Material del cuaderno «${name}»:\n"""\n${context}\n"""\n\n` +
    'Escribe en español, sin introducción y usando solo el material:\n' +
    '## Resumen\nUn párrafo de 3 a 5 frases.\n## Temas\n4 a 6 temas clave, uno por línea, con «- ».\n## Preguntas\n4 preguntas que se podrían hacer a este material, una por línea, entre ¿?.'
  );
}

export interface Overview {
  summary: string;
  topics: string[];
  questions: string[];
}

/** Lee el resumen escrito por el modelo; tolera que cambie los títulos o ponga negritas. */
export function parseOverview(raw: string): Overview {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\*\*/g, '');
  const parts = text.split(/^#{1,4}\s*(Resumen|Temas|Preguntas)[^\n]*$/gim);
  const sections: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 2) sections[parts[i]!.toLowerCase()] = (parts[i + 1] ?? '').trim();
  const lines = (s: string | undefined) => (s ?? '').split('\n').map((l) => l.replace(/^[\s\-*\d.)]+/, '').trim()).filter(Boolean);
  return { summary: (sections.resumen ?? (Object.keys(sections).length ? '' : text.trim())).replace(/\s+/g, ' ').trim(), topics: lines(sections.temas).slice(0, 6), questions: parseQuestions(sections.preguntas ?? '', 4) };
}

/** La guía de una sola fuente: resumen y puntos. */
export function guidePrompt(docName: string, context: string): string {
  return `Fuente «${docName}»:\n"""\n${context}\n"""\n\nEscribe en español, sin introducción y usando solo esa fuente:\n## Resumen\nDos o tres frases.\n## Temas\n3 a 5 temas, uno por línea, con «- ».\n## Preguntas\n3 preguntas que esta fuente responde, entre ¿?.`;
}

/** Lo que el alumno pide libremente al cuaderno («pídele lo que quieras»). */
export function customPrompt(context: string, name: string, request: string): string {
  return `Material del cuaderno «${name}»:\n"""\n${context}\n"""\n\nPetición: ${request.trim()}\n\nHazlo usando solo el material de arriba; si algo no está, no lo inventes. Responde en español.`;
}

export type DuoLength = 'corto' | 'normal' | 'largo';
export const DUO_LENGTHS: { id: DuoLength; label: string; turns: string }[] = [
  { id: 'corto', label: 'Corto', turns: '6 intervenciones' },
  { id: 'normal', label: 'Normal', turns: '10 intervenciones' },
  { id: 'largo', label: 'Largo', turns: '16 intervenciones' },
];

/** Los presentadores posibles (como en open-notebook, de 1 a 4); cada uno puede tener una personalidad. */
export const HOSTS = ['Ana', 'Luis', 'Marta', 'Pedro'] as const;

/** Un diálogo entre presentadores de un podcast (como el «Resumen en audio» de NotebookLM y los podcasts de open-notebook). */
export function duoPrompt(context: string, name: string, length: DuoLength, focus: string, hosts: readonly string[] = HOSTS.slice(0, 2), profiles: Record<string, string> = {}): string {
  const turns = DUO_LENGTHS.find((l) => l.id === length)!.turns;
  const who = hosts.length === 1 ? `una presentadora, ${hosts[0]}, que explica` : `${hosts.length} presentadores de un podcast (${hosts.join(', ')}), que conversan y explican`;
  const people = hosts.map((h) => (profiles[h]?.trim() ? `${h}: ${profiles[h]!.trim()}.` : '')).filter(Boolean).join(' ');
  return (
    `Material del cuaderno «${name}»:\n"""\n${context}\n"""\n\n` +
    `Escribe en español ${hosts.length === 1 ? 'un monólogo de' : 'un diálogo entre'} ${who} este material de forma amena. ${turns} cortas, de una o dos frases. ` +
    `${people ? `Personalidades: ${people} ` : ''}${focus.trim() ? `Enfócate en: ${focus.trim()}. ` : ''}` +
    `Formato exacto, una intervención por línea: ${hosts.map((h) => `«${h}: …»`).join(' o ')}. Sin títulos, sin acotaciones y sin símbolos. Usa solo el material.`
  );
}

export interface Turn {
  /** Posición del presentador en la lista de nombres (0 = el primero). */
  host: number;
  text: string;
}

/** Lee «Ana: …» / «Luis: …» (con negritas o viñetas). Si el modelo no usó nombres, alterna entre los presentadores. */
export function parseDuo(raw: string, hosts: readonly string[] = HOSTS.slice(0, 2)): Turn[] {
  const out: Turn[] = [];
  const names = hosts.map((h) => h.toLowerCase());
  const pattern = new RegExp(`^(${hosts.join('|')})\\s*[:：]\\s*(.+)$`, 'i');
  for (const line of raw.replace(/<think>[\s\S]*?<\/think>/g, '').split('\n')) {
    const m = line.replace(/^[\s\-*\d.)]+/, '').replace(/\*\*/g, '').match(pattern);
    if (m) out.push({ host: Math.max(0, names.indexOf(m[1]!.toLowerCase())), text: m[2]!.trim() });
  }
  if (out.length) return out;
  return raw.split('\n').map((l) => l.trim()).filter((l) => l.length > 3).map((text, i) => ({ host: i % Math.max(1, hosts.length), text }));
}

/** El texto de una página web: sin scripts, estilos ni etiquetas, con las entidades más comunes. Puro. */
export function webText(html: string): { title: string; text: string } {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ' };
  const decode = (t: string) =>
    t
      .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
      .replace(/&([a-z]+);/gi, (m, n: string) => entities[n.toLowerCase()] ?? m);
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim());
  const text = decode(
    html
      .replace(/<(script|style|noscript|svg|head|nav|footer|form)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<\/(p|div|h[1-6]|li|tr|br|section|article)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1)
    .join('\n\n');
  return { title, text };
}

/** ¿Es una dirección web que se puede traer? Solo https (y http a 127.0.0.1 no: el cuaderno es para internet). */
export const isWebUrl = (text: string): boolean => /^https:\/\/[^\s/$.?#][^\s]*$/i.test(text.trim());

// ---- Cuestionario de opción múltiple (como el de better-vault: pista, explicación y puntaje) ----

export interface Question {
  q: string;
  options: string[];
  /** Posición de la correcta. */
  answer: number;
  hint: string;
  why: string;
}

export const QUIZ_ASK =
  'Escribe 6 preguntas de opción múltiple. Formato exacto, cada pregunta así:\n' +
  'P: la pregunta\nA) opción\nB) opción\nC) opción\nD) opción\nCorrecta: una letra (A, B, C o D)\nPista: una pista breve sin dar la respuesta\nExplicación: por qué es la correcta, en una frase.\n' +
  'Una sola opción es correcta; las otras deben ser creíbles.';

/** Lee el cuestionario; descarta preguntas incompletas (sin opciones suficientes o sin letra correcta). */
export function parseQuiz(text: string): Question[] {
  const out: Question[] = [];
  let cur: Partial<Question> & { options: string[]; letter?: number } | null = null;
  const close = () => {
    if (cur?.q && cur.options.length >= 3 && cur.letter !== undefined && cur.letter < cur.options.length) out.push({ q: cur.q, options: cur.options, answer: cur.letter, hint: cur.hint ?? '', why: cur.why ?? '' });
    cur = null;
  };
  for (const raw of text.replace(/<think>[\s\S]*?<\/think>/g, '').split('\n')) {
    const line = raw.replace(/^[\s\-*\d.]+(?=P\s*:|Pregunta)/i, '').replace(/\*\*/g, '').trim();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(?:P|Pregunta)\s*\d*\s*[:.)-]\s*(.+)$/i))) {
      close();
      cur = { q: m[1]!.trim(), options: [] };
    } else if (cur && (m = line.match(/^([A-D])\s*[).:-]\s*(.+)$/))) {
      if (m[1] === 'ABCD'[cur.options.length]) cur.options.push(m[2]!.trim());
    } else if (cur && (m = line.match(/^Correcta\s*[:.-]\s*\(?([A-D])/i))) cur.letter = 'ABCD'.indexOf(m[1]!.toUpperCase());
    else if (cur && (m = line.match(/^Pista\s*[:.-]\s*(.+)$/i))) cur.hint = m[1]!.trim();
    else if (cur && (m = line.match(/^Explicaci[oó]n\s*[:.-]\s*(.+)$/i))) cur.why = m[1]!.trim();
  }
  close();
  return out;
}

// ---- Tabla de datos (CSV) ----

export interface Table {
  headers: string[];
  rows: string[][];
}

/** La primera tabla Markdown del texto, o null. */
export function parseTable(text: string): Table | null {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('|'));
  if (lines.length < 3 || !/^\|?[\s:|-]+\|?$/.test(lines[1]!)) return null;
  const cells = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.replace(/\*\*/g, '').trim());
  const headers = cells(lines[0]!);
  return { headers, rows: lines.slice(2).map(cells).map((r) => headers.map((_, i) => r[i] ?? '')) };
}

const csvCell = (v: string) => {
  const safe = /^[=+\-@]/.test(v) && Number.isNaN(Number(v)) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const tableCsv = (t: Table): string => `\uFEFF${[t.headers, ...t.rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;

// ---- Presentación ----

export interface Slide {
  title: string;
  points: string[];
  notes: string;
}

export const SLIDES_ASK =
  'Escribe una presentación de 6 a 8 diapositivas. Cada una así:\n## Diapositiva N: título\n- punto corto\n- punto corto\n- punto corto\nNotas: lo que diría el presentador, en una o dos frases.\nTermina con una diapositiva de conclusiones.';

export function parseSlides(text: string): Slide[] {
  const slides: Slide[] = [];
  let cur: Slide | null = null;
  for (const raw of text.replace(/<think>[\s\S]*?<\/think>/g, '').split('\n')) {
    const line = raw.replace(/\*\*/g, '').trim();
    const head = line.match(/^#{1,3}\s*(?:Diapositiva\s*\d+\s*[:.-]\s*)?(.+)$/i);
    if (head) {
      cur = { title: head[1]!.trim(), points: [], notes: '' };
      slides.push(cur);
    } else if (cur && /^Notas?\s*[:.-]/i.test(line)) cur.notes = line.replace(/^Notas?\s*[:.-]\s*/i, '');
    else if (cur && /^[-*•]\s+/.test(line)) cur.points.push(line.replace(/^[-*•]\s+/, ''));
  }
  return slides.filter((s) => s.title);
}

// ---- Transformaciones por fuente (como las de open-notebook) y nivel de contexto ----

export type Level = 'completa' | 'guia' | 'apagada';
export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'completa', label: 'Completa', hint: 'El chat busca en todo el texto' },
  { id: 'guia', label: 'Solo la guía', hint: 'Usa solo su resumen (más rápido y breve)' },
  { id: 'apagada', label: 'Apagada', hint: 'No se usa' },
];

export interface Transform {
  id: string;
  label: string;
  ask: string;
}

export const TRANSFORMS: Transform[] = [
  { id: 'denso', label: 'Resumen denso', ask: 'Escribe un resumen denso y fiel de esta fuente en 6 a 8 frases, con las cifras y los nombres importantes.' },
  { id: 'ideas', label: 'Ideas clave', ask: 'Extrae las 6 ideas clave de esta fuente, una por línea, con «- ».' },
  { id: 'citas', label: 'Frases destacadas', ask: 'Copia textualmente de 4 a 6 frases importantes de esta fuente, una por línea, entre comillas.' },
  { id: 'preguntas', label: 'Preguntas que responde', ask: 'Escribe 5 preguntas que esta fuente responde, una por línea, entre ¿?.' },
  { id: 'critica', label: 'Mirada crítica', ask: 'Señala los supuestos, límites o vacíos de esta fuente en 4 puntos con «- ».' },
];

export function transformPrompt(docName: string, context: string, ask: string): string {
  return `Fuente «${docName}»:\n"""\n${context}\n"""\n\n${ask} Usa solo esa fuente, no inventes nada. Responde en español, sin introducción.`;
}

/** El texto de un modo Web como fragmentos citables (como el modo Web de better-vault y SurfSense). */
export function webPassages(results: { title: string; url: string; snippet: string }[]): Passage[] {
  return results.filter((r) => r.snippet).map((r) => ({ doc: `Web: ${r.title}`, text: `${r.snippet} (${r.url})` }));
}

// ---- Exportar el cuaderno ----

export interface ExportInput {
  name: string;
  overview?: Overview | undefined;
  notes: { title: string; text: string }[];
  results: { label: string; text: string }[];
  sources: string[];
}

export function notebookMarkdown(i: ExportInput): string {
  const parts = [`# ${i.name}`];
  if (i.overview?.summary) parts.push(`## Resumen\n\n${i.overview.summary}`, ...(i.overview.topics.length ? [`**Temas:** ${i.overview.topics.join(', ')}`] : []));
  if (i.sources.length) parts.push(`## Fuentes\n\n${i.sources.map((s) => `- ${s}`).join('\n')}`);
  for (const n of i.notes) parts.push(`## ${n.title}\n\n${n.text}`);
  for (const r of i.results) parts.push(`## ${r.label}\n\n${r.text}`);
  return `${parts.join('\n\n')}\n`;
}
