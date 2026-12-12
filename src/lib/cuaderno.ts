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
}

/** Cuánto de cada fragmento se le da al modelo: el contexto del teléfono es corto. */
export const PASSAGE_CHARS = 700;

const clip = (text: string, n = PASSAGE_CHARS) => (text.length > n ? `${text.slice(0, n).trimEnd()}…` : text);

/** La orden de una pregunta al cuaderno: fragmentos numerados, cita obligatoria y «no lo encuentro» si no está. */
export function chatPrompt(question: string, passages: Passage[], style: Style, length: Length): string {
  const body = passages.map((p, i) => `[${i + 1}] (${p.doc}) ${clip(p.text).replace(/\s+/g, ' ')}`).join('\n\n');
  return (
    `Fragmentos de las fuentes del cuaderno:\n${body}\n\n` +
    `Pregunta: ${question}\n\n` +
    'Responde en español usando SOLO los fragmentos de arriba. Después de cada dato pon el número del fragmento entre corchetes, por ejemplo [1] o [2]. ' +
    'Si los fragmentos no contienen la respuesta, di exactamente «No encuentro eso en tus fuentes.» y nada más. ' +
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

/** Un diálogo entre dos presentadores (como el «Resumen en audio» de NotebookLM). */
export function duoPrompt(context: string, name: string, length: DuoLength, focus: string): string {
  const turns = DUO_LENGTHS.find((l) => l.id === length)!.turns;
  return (
    `Material del cuaderno «${name}»:\n"""\n${context}\n"""\n\n` +
    `Escribe un diálogo en español entre dos presentadores de un podcast, Ana y Luis, que explican este material de forma amena. ${turns} cortas, de una o dos frases. ` +
    `${focus.trim() ? `Enfócate en: ${focus.trim()}. ` : ''}` +
    'Formato exacto, una intervención por línea: «Ana: …» o «Luis: …». Sin títulos, sin acotaciones y sin símbolos. Usa solo el material.'
  );
}

export interface Turn {
  /** 0 = Ana, 1 = Luis. */
  host: 0 | 1;
  text: string;
}

/** Lee «Ana: …» / «Luis: …» (con negritas o viñetas). Si el modelo no usó nombres, alterna. */
export function parseDuo(raw: string): Turn[] {
  const out: Turn[] = [];
  for (const line of raw.replace(/<think>[\s\S]*?<\/think>/g, '').split('\n')) {
    const m = line.replace(/^[\s\-*\d.)]+/, '').replace(/\*\*/g, '').match(/^(Ana|Luis)\s*[:：]\s*(.+)$/i);
    if (m) out.push({ host: m[1]!.toLowerCase() === 'ana' ? 0 : 1, text: m[2]!.trim() });
  }
  if (out.length) return out;
  return raw.split('\n').map((l) => l.trim()).filter((l) => l.length > 3).map((text, i) => ({ host: (i % 2) as 0 | 1, text }));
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
