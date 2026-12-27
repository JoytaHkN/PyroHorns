import { mathToText } from './math-text';

/** Un punto de una lista. `depth` 0 es el nivel de fuera; `marker` es lo que se dibuja a la izquierda («•», «2.», «☐»). */
export interface ListItem {
  depth: number;
  marker: string;
  ordered: boolean;
  text: string;
}

export type Block =
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'para'; text: string }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'list'; items: ListItem[] }
  | { kind: 'quote'; blocks: Block[] }
  | { kind: 'rule' };

const isTableRule = (line: string) => line.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
const tableCells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** «- », «* », «+ », «• » o «1. » / «1) » seguidos de texto. «*cursiva*» y «**negrita**» no (falta el espacio). */
const LIST_ITEM = /^([ \t]*)([-*+•]|\d{1,9}[.)])[ \t]+(\S.*)$/;
/** Raya horizontal: «---», «***», «___» o con espacios («- - -»). */
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>[ \t]?(.*)$/;
/** Viñetas según el nivel, como en un procesador de textos. */
const BULLETS = ['•', '◦', '▪'] as const;
/** Más niveles no se distinguen en un teléfono y comen ancho: se quedan en el último. */
const MAX_DEPTH = 4;

const indentOf = (s: string) => s.replace(/\t/g, '    ').length;

/** Párrafos separados por líneas en blanco; títulos, tablas, listas, citas y rayas van aparte. `math`: solo en la primera pasada. */
function parseSource(src: string, math: boolean): Block[] {
  const out: Block[] = [];
  const re = /```(\w*)\n?([\s\S]*?)(```|$)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const pushParas = (s: string) => {
    for (const chunk of (math ? mathToText(s) : s).split(/\n{2,}/)) {
      let lines: string[] = [];
      let items: ListItem[] = [];
      /** Sangrías abiertas de la lista en curso: deciden el nivel de cada punto. */
      let indents: number[] = [];
      let quote: string[] = [];
      const flushPara = () => {
        const text = lines.join('\n').trim();
        if (text) out.push({ kind: 'para', text });
        lines = [];
      };
      const flushList = () => {
        if (items.length) out.push({ kind: 'list', items });
        items = [];
        indents = [];
      };
      const flushQuote = () => {
        if (quote.length) {
          const blocks = parseSource(quote.join('\n'), false);
          if (blocks.length) out.push({ kind: 'quote', blocks });
        }
        quote = [];
      };
      const flush = () => {
        flushPara();
        flushList();
        flushQuote();
      };
      const all = chunk.split('\n');
      for (let i = 0; i < all.length; i++) {
        const line = all[i]!;
        // Tabla: fila de títulos y, debajo, la raya «|---|---|».
        if (line.includes('|') && isTableRule(all[i + 1] ?? '')) {
          flush();
          const rows = [tableCells(line)];
          for (i += 2; i < all.length && all[i]!.includes('|'); i++) rows.push(tableCells(all[i]!));
          i--;
          out.push({ kind: 'table', rows: rows.map((r) => rows[0]!.map((_, c) => r[c] ?? '')) });
          continue;
        }
        const q = line.match(QUOTE);
        if (q) {
          if (!quote.length) flush();
          quote.push(q[1] ?? '');
          continue;
        }
        flushQuote();
        if (RULE.test(line)) {
          flush();
          out.push({ kind: 'rule' });
          continue;
        }
        const h = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
        if (h) {
          flush();
          out.push({ kind: 'heading', level: h[1]!.length, text: h[2]! });
          continue;
        }
        const li = line.match(LIST_ITEM);
        if (li) {
          flushPara();
          const indent = indentOf(li[1] ?? '');
          while (indents.length && indent < indents[indents.length - 1]!) indents.pop();
          if (!indents.length || indent > indents[indents.length - 1]!) indents.push(indent);
          const depth = Math.min(indents.length - 1, MAX_DEPTH);
          const mark = li[2]!;
          const ordered = /\d/.test(mark);
          let text = li[3]!;
          let marker: string = ordered ? mark : BULLETS[Math.min(depth, BULLETS.length - 1)]!;
          const task = !ordered && text.match(/^\[([ xX])\][ \t]+(\S.*)$/);
          if (task) {
            marker = task[1] === ' ' ? '☐' : '☑';
            text = task[2]!;
          }
          items.push({ depth, marker, ordered, text });
          continue;
        }
        // Una línea con sangría justo debajo de un punto sigue ese punto; sin sangría, la lista se acaba.
        const prev = items[items.length - 1];
        if (prev && line.trim() && indentOf(line.match(/^[ \t]*/)![0]) >= 2) {
          prev.text += `\n${line.trim()}`;
          continue;
        }
        flushList();
        lines.push(line);
      }
      flush();
    }
  };
  while ((m = re.exec(src))) {
    pushParas(src.slice(last, m.index));
    out.push({ kind: 'code', lang: m[1] ?? '', text: (m[2] ?? '').replace(/\n$/, '') });
    last = re.lastIndex;
    if (m[0].length === 0) break;
  }
  pushParas(src.slice(last));
  return out;
}

export function parseBlocks(src: string): Block[] {
  return parseSource(src, true);
}

/** Largo visible de una celda: sin `**`, `` ` `` ni la dirección de los enlaces. */
const plainCell = (cell: string) => cell.replace(/!?\[([^\]]*)\]\([^)\s]*\)/g, '$1').replace(/\*\*|`|(^|\s)\*|\*(\s|$)/g, '$1$2');

/**
 * Ancho de partida de cada columna de una tabla, en dp, según su contenido y el tamaño de letra (`fontPx`, ya escalado).
 * Nunca menos de ~5 letras ni más de ~16: lo largo se parte en varias líneas dentro de la celda y, si la tabla entera no
 * cabe, se desplaza de lado (solo la tabla, no la pantalla). Las columnas crecen para llenar el ancho si sobra espacio.
 */
export function tableColumnWidths(rows: string[][], fontPx: number): number[] {
  const charW = fontPx * 0.56;
  const pad = 16 + 1;
  const min = Math.round(fontPx * 5);
  const max = Math.round(fontPx * 16);
  const cols = rows[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, c) => {
    let longest = 0;
    let word = 0;
    for (const r of rows) {
      const t = plainCell(r[c] ?? '');
      longest = Math.max(longest, t.length);
      for (const w of t.split(/\s+/)) word = Math.max(word, w.length);
    }
    const ideal = Math.ceil(longest * charW) + pad;
    // Que quepa la palabra más larga, si no es desmesurada (una dirección web se parte igual).
    const floor = Math.min(max, Math.max(min, Math.ceil(word * charW) + pad));
    return Math.max(floor, Math.min(max, ideal));
  });
}

/**
 * Elementos en línea (S10-B): negrita, código, enlaces e imágenes.
 * - Los enlaces http(s), mailto y tel se abren directamente.
 * - Las imágenes remotas (http/https) solo se cargan al tocarlas.
 * - Todo lo demás —incluido el HTML y esquemas como `javascript:`— se muestra como texto.
 */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'link'; text: string; url: string }
  | { kind: 'image'; alt: string; url: string };

const LINK_SCHEMES = /^(https?:\/\/|mailto:|tel:)/i;
/** Imágenes de internet (se cargan al tocarlas, S10-B) y las generadas en el teléfono (`file://`, P85). */
const IMAGE_SCHEMES = /^(https?|file):\/\//i;

export const isOpenableUrl = (url: string) => LINK_SCHEMES.test(url.trim());
export const isLoadableImage = (url: string) => IMAGE_SCHEMES.test(url.trim());

const TOKEN = /(!\[[^\]\n]*\]\([^)\s]+\)|\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*]+\*\*|\*[^\s*](?:[^*\n]*[^\s*])?\*|`[^`]+`|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pushText = (t: string) => {
    if (!t) return;
    const prev = out[out.length - 1];
    if (prev?.kind === 'text') prev.text += t;
    else out.push({ kind: 'text', text: t });
  };
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const tok = m[0];
    const at = m.index ?? 0;
    pushText(text.slice(last, at));
    last = at + tok.length;
    let mm: RegExpMatchArray | null;
    if ((mm = tok.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) {
      const [, alt = '', url = ''] = mm;
      if (isLoadableImage(url)) out.push({ kind: 'image', alt, url });
      else pushText(tok);
    } else if ((mm = tok.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/))) {
      const [, label = '', url = ''] = mm;
      if (isOpenableUrl(url)) out.push({ kind: 'link', text: label, url });
      else pushText(tok);
    } else if (tok.startsWith('**')) out.push({ kind: 'bold', text: tok.slice(2, -2) });
    else if (tok.startsWith('*')) {
      // `a*b*c` o `**x` no son cursiva: los asteriscos pegados a letras, números u otro asterisco se dejan como texto.
      const glued = /[A-Za-z0-9À-ÿ*]/;
      if (glued.test(text[at - 1] ?? ' ') || glued.test(text[last] ?? ' ')) pushText(tok);
      else out.push({ kind: 'italic', text: tok.slice(1, -1) });
    }
    else if (tok.startsWith('`')) out.push({ kind: 'code', text: tok.slice(1, -1) });
    else out.push({ kind: 'link', text: tok, url: tok });
  }
  pushText(text.slice(last));
  return out;
}
